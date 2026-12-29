import request from 'supertest';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { setup } from './helpers.js';

const { ctx, user } = setup();
type Person = Awaited<ReturnType<typeof user>>;
const befriend = async (a: Person, b: Person) => {
  await a.put(`/friends/${b.id}`).expect(200);
  await b.put(`/friends/${a.id}`).expect(200);
};
const hang = (...ids: string[]) => ids.map((shirt) => ({ shirt, text: '' }));

describe('salas', () => {
  it('cria, mostra na ordem, edita e desmonta sem perder as camisas', async () => {
    const ana = await user();
    const [a, b] = [await ana.shirt({ name: 'A' }), await ana.shirt({ name: 'B' })];
    const { id } = (await ana.post('/rooms').send({ name: ' Títulos ', text: 'Oi', wall: 'blue', items: [{ shirt: b.id, text: 'Final' }, { shirt: a.id }] }).expect(201)).body;
    const { room, next } = (await ana.get(`/rooms/${id}`).expect(200)).body;
    expect(room).toMatchObject({ name: 'Títulos', text: 'Oi', wall: 'blue', visibility: 'public', isMine: true });
    expect(room.items.map((i: any) => [i.shirt.name, i.text])).toEqual([['B', 'Final'], ['A', '']]);
    expect(next).toBeNull();
    await ana.put(`/rooms/${id}`).send({ name: 'Finais' }).expect(200);
    await ana.del(`/shirts/${b.id}`).expect(204);
    expect((await ana.get(`/rooms/${id}`)).body.room).toMatchObject({ name: 'Finais', items: [{ shirt: { name: 'A' } }] });
    await ana.del(`/rooms/${id}`).expect(204);
    await ana.get(`/rooms/${id}`).expect(404);
    await ana.get(`/shirts/${a.id}`).expect(200);
  });

  it('muda a ordem das salas e leva de uma pra outra', async () => {
    const ana = await user();
    const { id: shirt } = await ana.shirt();
    const make = async (name: string) => (await ana.post('/rooms').send({ name, items: hang(shirt) }).expect(201)).body.id as string;
    const [x, y] = [await make('X'), await make('Y')];
    expect((await ana.put('/rooms/order').send({ ids: [y, x] }).expect(200)).body.rooms.map((r: any) => r.name)).toEqual(['Y', 'X']);
    expect((await ana.get(`/rooms/${y}`)).body.next.name).toBe('X');
    expect((await ana.get(`/rooms/${x}`)).body.next.name).toBe('Y');
  });

  it('recusa camisa alheia ou repetida e só o dono mexe', async () => {
    const [ana, bia] = [await user(), await user()];
    const [hers, his] = [await ana.shirt(), await bia.shirt()];
    await ana.post('/rooms').send({ name: 'X', items: hang(his.id) }).expect(400);
    await ana.post('/rooms').send({ name: 'X', items: hang(hers.id, hers.id) }).expect(400);
    await ana.post('/rooms').send({ name: ' ' }).expect(400);
    const { id } = (await ana.post('/rooms').send({ name: 'X', items: hang(hers.id) })).body;
    await bia.put(`/rooms/${id}`).send({ name: 'Y' }).expect(404);
    await bia.del(`/rooms/${id}`).expect(404);
    await bia.put('/rooms/order').send({ ids: [id] }).expect(200);
    await ana.get(`/rooms/${id}`).expect(200);
  });

  it('vale sempre a regra mais fechada, também em "ver como visitante"', async () => {
    const [ana, amiga, estranha] = [await user(), await user(), await user()];
    await befriend(ana, amiga);
    const all = [await ana.shirt({ name: 'todos' }), await ana.shirt({ name: 'amigos', visibility: 'friends' }), await ana.shirt({ name: 'só eu', visibility: 'private', worth: 50 })];
    const make = async (body: object) => (await ana.post('/rooms').send(body).expect(201)).body.id as string;
    const open = await make({ name: 'Aberta', items: hang(...all.map((s) => s.id)) });
    const friends = await make({ name: 'Amigos', visibility: 'friends', items: hang(all[0].id) });
    const hidden = await make({ name: 'Escondida', items: hang(all[2].id) }); // aberta, mas só com camisa reservada
    const locked = await make({ name: 'Minha', visibility: 'private', items: hang(all[0].id) });

    const see = async (who: Person, as?: string) => {
      const get = (path: string) => (as ? who.get(path).set('X-View-As', as) : who.get(path));
      const { rooms } = (await get(`/users/${ana.id}/rooms`).expect(200)).body;
      const { room } = (await get(`/rooms/${open}`).expect(200)).body;
      const { shirts } = (await get(`/users/${ana.id}/shirts`).expect(200)).body;
      const { relationship } = (await get(`/users/${ana.id}`).expect(200)).body;
      return {
        rooms: rooms.map((r: any) => r.name), hung: room.items.map((i: any) => i.shirt.name), mine: room.isMine, shirts: shirts.length, relationship,
        codes: await Promise.all([`/rooms/${friends}`, `/rooms/${locked}`, `/shirts/${all[1].id}`, `/shirts/${all[2].id}`].map(async (p) => (await get(p)).status)),
      };
    };
    const asStranger = await see(estranha);
    expect(asStranger).toEqual({ rooms: ['Aberta'], hung: ['todos'], mine: false, shirts: 1, relationship: 'none', codes: [404, 404, 404, 404] });
    const asFriend = await see(amiga);
    expect(asFriend).toEqual({ rooms: ['Aberta', 'Amigos'], hung: ['todos', 'amigos'], mine: false, shirts: 2, relationship: 'friends', codes: [200, 404, 200, 404] });
    // a prévia do dono é exatamente o que cada um vê
    expect(await see(ana, 'public')).toEqual(asStranger);
    expect(await see(ana, 'friends')).toEqual(asFriend);
    expect((await see(ana)).rooms).toEqual(['Aberta', 'Amigos', 'Escondida', 'Minha']);
    const preview = (await ana.get(`/shirts/${all[0].id}`).set('X-View-As', 'public')).body.shirt;
    expect(preview).toMatchObject({ isMine: false, privacy: null });
    // o cabeçalho não abre nada de outra pessoa
    await estranha.get(`/shirts/${all[1].id}`).set('X-View-As', 'friends').expect(404);
    await estranha.get(`/rooms/${hidden}`).expect(200); // endereço direto: sala aberta, sem revelar a camisa
    expect((await estranha.get(`/rooms/${hidden}`)).body.room.items).toEqual([]);
  });

  it('guarda a história de cada camisa, e as fotos saem do disco com ela', async () => {
    const [ana, bia] = [await user(), await user()];
    const [a, b] = [await ana.shirt({ name: 'A' }), await ana.shirt({ name: 'B' })];
    const { id } = (await ana.post('/rooms').send({ name: 'X', items: hang(a.id, b.id) })).body;
    const [one, two] = [await ana.image(), await ana.image()];
    const link = { kind: 'link', url: 'https://youtu.be/H6_vtEE2Z-U', caption: 'A final' };
    const photo = (url: string) => ({ kind: 'photo', url, caption: '' });
    const tell = (who: Person, shirt: string, body: object) => who.put(`/rooms/${id}/items/${shirt}`).send({ text: 'Placa', story: 'Era uma vez', media: [], ...body });
    const onDisk = (url: string) => existsSync(path.join(ctx.uploads, path.basename(url)));

    await tell(ana, a.id, { media: [photo(one.url), link, photo(two.url)] }).expect(200);
    const item = async () => (await bia.get(`/rooms/${id}`)).body.room.items.find((i: any) => i.shirt.id === a.id);
    expect(await item()).toMatchObject({ text: 'Placa', story: 'Era uma vez', media: [{ url: one.url, thumb: one.thumb }, { ...link, thumb: null }, { url: two.url }] });

    await tell(bia, a.id, {}).expect(404);
    await tell(ana, '0'.repeat(24), {}).expect(404);
    for (const bad of [photo(a.front), photo((await bia.image()).url), photo('https://x.com/a.webp'), { ...link, url: 'javascript:alert(1)' }]) await tell(ana, a.id, { media: [bad] }).expect(400);
    await tell(ana, a.id, { media: [link, link] }).expect(400);

    await tell(ana, a.id, { media: [link, photo(two.url)] }).expect(200);
    expect([onDisk(one.url), onDisk(two.url)]).toEqual([false, true]);
    // editar a sala não perde a história de quem fica
    await ana.put(`/rooms/${id}`).send({ items: [{ shirt: b.id }, { shirt: a.id, text: 'Nova' }] }).expect(200);
    expect(await item()).toMatchObject({ text: 'Nova', story: 'Era uma vez', media: [link, { url: two.url }] });
    await ana.put(`/rooms/${id}`).send({ items: hang(b.id) }).expect(200);
    expect(onDisk(two.url)).toBe(false);

    const [three, four] = [await ana.image(), await ana.image()];
    await tell(ana, b.id, { media: [photo(three.url)] }).expect(200);
    await ana.del(`/shirts/${b.id}`).expect(204);
    expect(onDisk(three.url)).toBe(false);
    await ana.put(`/rooms/${id}`).send({ items: hang(a.id) }).expect(200);
    await tell(ana, a.id, { media: [photo(four.url)] }).expect(200);
    await ana.del(`/rooms/${id}`).expect(204);
    expect(onDisk(four.url)).toBe(false);
    await ana.get(`/shirts/${a.id}`).expect(200);
  });

  it('sem login, a sala pública abre só com as camisas públicas', async () => {
    const ana = await user('Ana');
    const [open, friends] = [await ana.shirt(), await ana.shirt({ visibility: 'friends' })];
    const make = async (extra: object) => (await ana.post('/rooms').send({ name: 'Sala', items: [{ shirt: open.id }, { shirt: friends.id }], ...extra }).expect(201)).body.id;
    const [first, second] = [await make({}), await make({ name: 'Outra' })];
    const closed = [await make({ visibility: 'friends', name: 'Reservada' }), await make({ visibility: 'private' })];
    const get = (url: string) => request(ctx.app).get(`/api${url}`);

    const { room, owner, next } = (await get(`/rooms/${first}`).expect(200)).body;
    expect(room.isMine).toBe(false);
    expect(room.items.map((i: any) => i.shirt.id)).toEqual([open.id]);
    expect(owner).toEqual({ id: ana.id, name: 'Ana', avatar: null });
    expect(next.id).toBe(second);
    // a última pública volta pra primeira: a porta nunca revela uma sala reservada
    expect((await get(`/rooms/${second}`).expect(200)).body.next.id).toBe(first);
    for (const id of closed) await get(`/rooms/${id}`).expect(404);
    expect((await get(`/users/${ana.id}/rooms`).expect(200)).body.rooms.map((r: any) => r.id)).toEqual([first, second]);
    await request(ctx.app).put(`/api/rooms/${first}`).send({ name: 'x' }).expect(401);
    await request(ctx.app).delete(`/api/rooms/${first}`).expect(401);
  });
});
