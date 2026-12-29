import { existsSync } from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { expect, it } from 'vitest';
import { setup } from './helpers.js';

const { ctx, user } = setup();

it('mostra a lista conforme a escolha do dono, sem contar quanto ele paga', async () => {
  const [ana, bia] = [await user('Ana'), await user('Bia')];
  await ana.post('/wishes').send({ team: 'Avaí', type: 'Segunda camisa', year: 2016 }).expect(201);
  await ana.post('/wishes').send({ team: 'Avaí', type: 'Primeira camisa', year: 1992, priority: 3, maxPrice: 400 }).expect(201);
  const list = async (who: typeof ana) => (await who.get(`/users/${ana.id}/wishes`).expect(200)).body;

  const mine = await list(ana);
  expect(mine.wishes.map((w: any) => [w.year, w.maxPrice])).toEqual([[1992, 400], [2016, null]]);
  expect(mine.visibility).toBe('public');
  expect(await list(bia)).toMatchObject({ visibility: null, wishes: [{ year: 1992, maxPrice: null }, { year: 2016 }] });
  expect((await ana.get(`/users/${ana.id}/wishes`).set('X-View-As', 'public')).body.wishes[0].maxPrice).toBe(null);

  await ana.put('/wishes/visibility').send({ visibility: 'friends' }).expect(200);
  expect((await list(bia)).wishes).toEqual([]);
  expect((await ana.get(`/users/${ana.id}/wishes`).set('X-View-As', 'friends')).body.wishes).toHaveLength(2);
  expect((await ana.get(`/users/${ana.id}/wishes`).set('X-View-As', 'public')).body.wishes).toHaveLength(0);
  await ana.put('/wishes/visibility').send({ visibility: 'private' }).expect(200);
  expect((await ana.get(`/users/${ana.id}/wishes`).set('X-View-As', 'friends')).body.wishes).toHaveLength(0);
  expect((await list(ana)).wishes).toHaveLength(2);
});

it('só o dono mexe, e a foto vai embora junto', async () => {
  const [ana, bia] = [await user('Ana'), await user('Bia')];
  const onDisk = (url: string) => existsSync(path.join(ctx.uploads, path.basename(url)));
  const [one, two] = [await ana.image(), await ana.image()];
  await ana.post('/wishes').send({ type: 'Outros' }).expect(400);
  await ana.post('/wishes').send({ team: 'Avaí', type: 'Outros', photo: (await bia.image()).url }).expect(400);
  const { id } = (await ana.post('/wishes').send({ team: 'Avaí', type: 'Outros', photo: one.url }).expect(201)).body.wish;
  await bia.put(`/wishes/${id}`).send({ note: 'x' }).expect(404);
  await bia.del(`/wishes/${id}`).expect(404);
  await ana.put(`/wishes/${id}`).send({ note: 'Aceito com desgaste' }).expect(200);
  expect(onDisk(one.url)).toBe(true);
  const { wish } = (await ana.put(`/wishes/${id}`).send({ photo: two.url }).expect(200)).body;
  expect(wish).toMatchObject({ note: 'Aceito com desgaste', thumb: two.thumb });
  expect(onDisk(one.url)).toBe(false);
  await ana.del(`/wishes/${id}`).expect(204);
  expect(onDisk(two.url)).toBe(false);
});

it('abre sem login só quando é pública', async () => {
  const ana = await user('Ana');
  await ana.post('/wishes').send({ team: 'Avaí', type: 'Primeira camisa', year: 1992, maxPrice: 400 }).expect(201);
  const guest = () => request(ctx.app).get(`/api/users/${ana.id}/wishes`);
  const { body } = await guest().expect(200);
  expect(body).toMatchObject({ owner: { name: 'Ana' }, visibility: null, wishes: [{ year: 1992, maxPrice: null }] });
  for (const visibility of ['friends', 'private']) {
    await ana.put('/wishes/visibility').send({ visibility }).expect(200);
    expect(JSON.stringify((await guest().expect(404)).body)).not.toContain('Ana');
  }
  await request(ctx.app).get(`/api/users/${ana.id}`).expect(401);
});
