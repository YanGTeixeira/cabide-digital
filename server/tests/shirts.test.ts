import { readdir } from 'node:fs/promises';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { Comment } from '../src/models/Comment.js';
import { Image, purgeAbandonedImages } from '../src/models/Image.js';
import { setup } from './helpers.js';

const { ctx, user } = setup();

describe('erros', () => {
  it('ID inválido devolve 404 em vez de derrubar a API', async () => {
    const ana = await user();
    for (const url of ['/users/abc', '/users/abc/shirts', '/shirts/abc', '/shirts/abc/comments', '/messages/abc']) {
      expect((await ana.get(url)).status, url).toBe(404);
    }
    await ana.put('/friends/abc').expect(404);
    await request(ctx.app).get('/api/health').expect(200);
  });
  it('recusa JSON quebrado, rota inexistente e falta de login', async () => {
    await request(ctx.app).post('/api/auth/login').set('Content-Type', 'application/json').send('{').expect(400);
    await request(ctx.app).get('/api/nada').expect(404);
    await request(ctx.app).get('/api/shirts').expect(401);
  });
});

describe('camisas e fotos', () => {
  it('a lista traz só a miniatura; o detalhe traz tudo', async () => {
    const ana = await user();
    const back = await ana.image();
    const shirt = await ana.shirt({ back: back.url, year: 1994, price: 250.5, status: 'venda' });
    expect(shirt).toMatchObject({ year: 1994, price: 250.5, isMine: true });
    const [item] = (await ana.get('/shirts').expect(200)).body.shirts;
    expect(item.thumb).toMatch(/_t\.webp$/);
    expect(item).not.toHaveProperty('back');
    expect(item).not.toHaveProperty('gallery');
    expect((await ana.get(`/shirts/${shirt.id}`)).body.shirt.back).toBe(back.url);
    await request(ctx.app).get(item.thumb).expect(200).expect('Content-Type', /webp/);
  });

  it('valida os campos', async () => {
    const ana = await user();
    const { url } = await ana.image();
    await ana.post('/shirts').send({ name: '  ', front: url }).expect(400);
    await ana.post('/shirts').send({ name: 'X' }).expect(400);
    await ana.post('/shirts').send({ name: 'X', front: url, year: 12 }).expect(400);
    await ana.post('/images').set('Content-Type', 'image/png').send(Buffer.from('não é imagem')).expect(400);
  });

  it('não aceita foto externa nem de outra pessoa', async () => {
    const [ana, bia] = [await user(), await user()];
    await ana.post('/shirts').send({ name: 'X', front: 'https://site.com/a.png' }).expect(400);
    await ana.post('/shirts').send({ name: 'X', front: (await bia.image()).url }).expect(400);
  });

  it('só o dono edita, favorita e apaga', async () => {
    const [ana, bia] = [await user(), await user()];
    const { id } = await ana.shirt();
    await bia.put(`/shirts/${id}`).send({ name: 'Roubada' }).expect(404);
    await bia.put(`/shirts/${id}/favorite`).send({ favorite: true }).expect(404);
    await bia.del(`/shirts/${id}`).expect(404);
    await ana.put(`/shirts/${id}/favorite`).send({ favorite: true }).expect(200);
    expect((await bia.get(`/shirts/${id}`)).body.shirt.favorite).toBe(false);
  });

  it('trocar ou apagar limpa arquivos e comentários', async () => {
    const ana = await user();
    const shirt = await ana.shirt();
    await ana.post(`/shirts/${shirt.id}/comments`).send({ text: 'oi' }).expect(201);
    const novo = await ana.image();
    await ana.put(`/shirts/${shirt.id}`).send({ front: novo.url }).expect(200);
    const base = (url: string) => url.split('/').pop()!;
    expect(await readdir(ctx.uploads)).not.toContain(base(shirt.front));
    await ana.del(`/shirts/${shirt.id}`).expect(204);
    expect(await readdir(ctx.uploads)).not.toContain(base(novo.url));
    expect(await Comment.countDocuments({ shirt: shirt.id })).toBe(0);
  });

  it('a limpeza remove só fotos abandonadas', async () => {
    const ana = await user();
    const shirt = await ana.shirt();
    const solta = await ana.image();
    await purgeAbandonedImages(-1000);
    expect(await Image.exists({ url: solta.url })).toBeNull();
    expect(await Image.exists({ url: shirt.front })).not.toBeNull();
  });
});
