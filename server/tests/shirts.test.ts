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

describe('imagem para stories', () => {
  it('começa só do dono e abre para visitantes apenas em camisa pública', async () => {
    const [ana, bia] = [await user(), await user()];
    await ana.put(`/friends/${bia.id}`).expect(200);
    await bia.put(`/friends/${ana.id}`).expect(200);
    const [open, friends] = [await ana.shirt(), await ana.shirt({ visibility: 'friends' })];
    const seen = async (who: typeof ana, id: string) => (await who.get(`/shirts/${id}`).expect(200)).body.shirt.shareable;
    expect(open.shareable).toBe(false);
    expect(await seen(bia, open.id)).toBe(false);

    await ana.put(`/shirts/${open.id}`).send({ shareable: true }).expect(200);
    expect(await seen(bia, open.id)).toBe(true);
    await ana.put(`/shirts/${open.id}`).send({ name: 'Outro nome' }).expect(200);
    expect(await seen(bia, open.id)).toBe(true);
    await bia.put(`/shirts/${open.id}`).send({ shareable: false }).expect(404);

    await bia.put('/shirts/shareable').send({ shareable: false }).expect(200); // só mexe nas de quem pede
    expect(await seen(ana, open.id)).toBe(true);
    await ana.put('/shirts/shareable').send({ shareable: true }).expect(200);
    expect(await seen(ana, friends.id)).toBe(true);
    expect(await seen(bia, friends.id)).toBe(false);
    await ana.put('/shirts/shareable').send({ shareable: 'sim' }).expect(400);
  });

  it('sem login, só a página da camisa pública abre', async () => {
    const ana = await user('Ana');
    const open = await ana.shirt({ provenance: { from: 'Tio', how: 'Presente', date: '', notes: '' }, worth: 500, autographs: [{ signer: 'Fulano', certificate: (await ana.image()).url }] });
    const friends = await ana.shirt({ visibility: 'friends' });
    const hidden = await ana.shirt({ visibility: 'private' });
    const get = (url: string) => request(ctx.app).get(`/api${url}`);

    const { shirt, owner } = (await get(`/shirts/${open.id}`).expect(200)).body;
    expect(owner).toEqual({ id: ana.id, name: 'Ana', avatar: null });
    expect(shirt).toMatchObject({ isMine: false, likedByMe: false, favorite: false, privacy: null, worth: null, provenance: { from: '' }, autographs: [{ signer: 'Fulano', certificate: null }] });
    for (const { id } of [friends, hidden]) await get(`/shirts/${id}`).expect(404);
    await get(`/shirts/${friends.id}`).set('X-View-As', 'friends').expect(404);
    await get(`/shirts/${open.id}`).set('Authorization', 'Bearer vencido').expect(401);
    for (const url of ['/shirts', `/shirts/${open.id}/comments`, `/users/${ana.id}`, `/users/${ana.id}/shirts`, '/feed']) await get(url).expect(401);
    await request(ctx.app).put(`/api/shirts/${open.id}/like`).send({ liked: true }).expect(401);
    await request(ctx.app).delete(`/api/shirts/${open.id}`).expect(401);
  });
});
