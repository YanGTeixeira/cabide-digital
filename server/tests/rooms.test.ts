import { describe, expect, it } from 'vitest';
import { setup } from './helpers.js';

const { user } = setup();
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
});
