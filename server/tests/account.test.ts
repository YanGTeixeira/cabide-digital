import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterEach, expect, it } from 'vitest';
import { hasModel3d, publishModel, refreshModels } from '../src/lib/storage.js';
import { setup } from './helpers.js';

const { ctx, user } = setup();
afterEach(() => {
  delete process.env.STORAGE;
  delete process.env.MAX_PHOTOS;
});
const login = (email: string, password: string) => request(ctx.app).post('/api/auth/login').send({ email, password });

it('trocar a senha exige a atual e derruba os outros logins', async () => {
  const ana = await user('Ana');
  const { email } = (await ana.get('/auth/me').expect(200)).body.user;
  await ana.put('/auth/password').send({ current: 'errada', password: 'nova-senha' }).expect(403);
  await ana.put('/auth/password').send({ current: 'segredo-1', password: 'curta' }).expect(400);
  const { token } = (await ana.put('/auth/password').send({ current: 'segredo-1', password: 'nova-senha' }).expect(200)).body;
  await ana.get('/shirts').expect(401);
  await request(ctx.app).get('/api/shirts').set('Authorization', `Bearer ${token}`).expect(200);
  await login(email, 'segredo-1').expect(401);
  await login(email, 'nova-senha').expect(200);
});

it('apagar a conta leva tudo dela e não mexe no dos outros', async () => {
  const [ana, bia] = [await user('Ana'), await user('Bia')];
  const mine = await ana.shirt();
  const hers = await bia.shirt();
  await ana.post(`/shirts/${hers.id}/comments`).send({ text: 'Linda' }).expect(201);
  await bia.post(`/shirts/${hers.id}/comments`).send({ text: 'Obrigada' }).expect(201);
  await ana.put(`/shirts/${hers.id}/like`).send({ liked: true }).expect(200);
  await ana.post(`/messages/${bia.id}`).send({ text: 'Oi' }).expect(201);
  await ana.post('/rooms').send({ name: 'Sala', items: [{ shirt: mine.id }] }).expect(201);
  await ana.post('/wishes').send({ team: 'Avaí', type: 'Outros' }).expect(201);
  await ana.post('/history').send({ kind: 'crest', team: 'Avaí', year: 1923, source: 'Livro', photo: (await ana.image()).url }).expect(201);
  await ana.put('/sponsors/marca').send({ name: 'Marca', story: 'História' }).expect(200);
  await ana.post('/auth/delete-account').send({ current: 'errada' }).expect(403);
  await ana.post('/auth/delete-account').send({ current: 'segredo-1' }).expect(204);

  await ana.get('/shirts').expect(401);
  await bia.get(`/users/${ana.id}`).expect(404);
  await bia.get(`/shirts/${mine.id}`).expect(404);
  await request(ctx.app).get(mine.front).expect(404);
  await request(ctx.app).get(hers.front).expect(200);
  const { shirt } = (await bia.get(`/shirts/${hers.id}`).expect(200)).body;
  expect([shirt.commentCount, shirt.likeCount]).toEqual([1, 0]);
  expect((await bia.get('/messages/unread-count')).body.count).toBe(0);
  expect(await mongoose.connection.db!.collection('rooms').countDocuments()).toBe(0);
  expect(await mongoose.connection.db!.collection('sponsors').countDocuments()).toBe(0);
  expect(await mongoose.connection.db!.collection('wishes').countDocuments()).toBe(0);
  expect(await mongoose.connection.db!.collection('histories').countDocuments()).toBe(0);
});

it('recusa SVG disfarçado de foto e respeita o limite de fotos', async () => {
  const ana = await user('Ana');
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="50" height="50"><rect width="50" height="50"/></svg>';
  await ana.post('/images').set('Content-Type', 'image/png').send(Buffer.from(svg)).expect(400);
  process.env.MAX_PHOTOS = '1';
  await ana.image();
  const res = await ana.post('/images').set('Content-Type', 'image/png').send(Buffer.from('x')).expect(400);
  expect(res.body.code).toBe('photo_limit');
});

it('com as fotos no banco, sobrevive ao disco apagado', async () => {
  process.env.STORAGE = 'mongo';
  const ana = await user('Ana');
  const shirt = await ana.shirt();
  const model = path.join(ctx.uploads, '3d', shirt.id);
  await mkdir(model, { recursive: true });
  await writeFile(path.join(model, 'front.webp'), 'a');
  await writeFile(path.join(model, 'shape.json'), '{}');
  await publishModel(shirt.id);
  await rm(ctx.uploads, { recursive: true, force: true });
  await mkdir(ctx.uploads);

  await refreshModels();
  expect(hasModel3d(shirt.id)).toBe(true);
  await request(ctx.app).get(shirt.front).expect(200);
  await request(ctx.app).get(shirt.thumb).expect(200);
  await request(ctx.app).get(`/uploads/3d/${shirt.id}/shape.json`).expect(200);
  await request(ctx.app).get('/uploads/nada.webp').expect(404);
  await request(ctx.app).get('/uploads/..%2f..%2fpackage.json').expect(404);

  await ana.del(`/shirts/${shirt.id}`).expect(204);
  await request(ctx.app).get(shirt.front).expect(404);
  expect(hasModel3d(shirt.id)).toBe(false);
  expect(await mongoose.connection.db!.collection('arquivos.files').countDocuments()).toBe(0);
  expect(await mongoose.connection.db!.collection('arquivos.chunks').countDocuments()).toBe(0);
});

it('segura quem tenta adivinhar a senha', async () => {
  for (let i = 0; i < 10; i++) await login('alvo@teste.com', `tentativa-${i}`).expect(401);
  await login('ALVO@teste.com', 'mais-uma').expect(429);
});
