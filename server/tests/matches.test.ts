import { existsSync } from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { expect, it } from 'vitest';
import { setup } from './helpers.js';

const { ctx, user } = setup();
type Person = Awaited<ReturnType<typeof user>>;
const onDisk = (url: string) => existsSync(path.join(ctx.uploads, path.basename(url)));
const chief = async () => {
  const who = await user('Chefe');
  await mongoose.connection.db!.collection('users').updateOne({ _id: new mongoose.Types.ObjectId(who.id) }, { $set: { admin: true } });
  return who;
};
const register = async (who: Person, body: object) => (await who.post('/matches').send({ homeScore: 2, awayScore: 1, date: '1973-12-17', ...body }).expect(201)).body.match;
const sheet = {
  source: 'Jornal da época',
  crowd: 5000,
  gate: 'Cr$ 43.300,00',
  home: { coach: 'Jorge', players: [{ number: '10', name: 'Zenon', captain: true }, { name: 'Balduíno', bench: true }] },
  goals: [{ side: 'home', name: 'Zenon', minute: 43, period: 'first', kind: 'penalty' }],
  cards: [{ side: 'away', name: 'Beto', color: 'yellow' }],
  subs: [{ side: 'home', out: 'Zenon', in: 'Balduíno', minute: 90, added: 2 }],
};

it('súmula só aparece depois de aprovada, e o jogo sem ela continua como era', async () => {
  const [boss, ana, bia] = [await chief(), await user('Ana'), await user('Bia')];
  const match = await register(ana, { home: 'Alfa', away: 'Beta' });
  const url = `/matches/${match.id}`;
  expect((await bia.get(url).expect(200)).body).toMatchObject({ match: { hasSheet: false, canEdit: false }, sheet: null, author: null, home: { slug: 'alfa', hasPage: false }, shirts: [] });
  await bia.get('/teams/alfa').expect(404);

  // quem cadastrou o jogo também passa pela aprovação
  await ana.post(`${url}/sheet`).send(sheet).expect(201);
  expect((await ana.get(url)).body.sheet).toBeNull();
  expect((await ana.get('/history/proposals')).body.mine).toMatchObject([{ kind: 'match', status: 'pending', sheet: { crowd: 5000 } }]);
  const [waiting] = (await boss.get('/history/proposals')).body.waiting;
  expect(waiting).toMatchObject({ kind: 'match', author: { name: 'Ana' }, played: { id: match.id, home: 'Alfa' }, sheet: { source: 'Jornal da época' }, sheetBefore: null });
  await ana.put(`/history/${waiting.id}/approve`).expect(403);
  await boss.put(`/history/${waiting.id}/approve`).expect(200);

  const seen = (await bia.get(url)).body;
  expect(seen).toMatchObject({ match: { hasSheet: true, homeScore: 2 }, author: { name: 'Ana' }, sheet: { crowd: 5000, referee: '', extraHome: null, goals: [{ name: 'Zenon', added: null }], subs: [{ added: 2 }] } });
  expect(seen.sheet.author).toBeUndefined();
  for (const team of ['alfa', 'beta']) expect((await bia.get(`/teams/${team}`).expect(200)).body.matches).toMatchObject([{ id: match.id }]);
  expect((await boss.get('/history/proposals')).body.waiting).toEqual([]);

  await ana.del(`${url}/sheet`).expect(403);
  await boss.del(`${url}/sheet`).expect(204);
  await boss.del(`${url}/sheet`).expect(404);
  expect((await bia.get(url).expect(200)).body.sheet).toBeNull();
});

it('pede a fonte e recusa o que não faz sentido, mas aceita saber só uma parte', async () => {
  const boss = await chief();
  const match = await register(boss, { home: 'Gama', away: 'Delta' });
  const send = (body: object, status: number) => boss.post(`/matches/${match.id}/sheet`).send(body).expect(status);
  await send({ ...sheet, source: '' }, 400);
  await send({ ...sheet, time: '25:00' }, 400);
  await send({ ...sheet, penHome: 4 }, 400);
  await send({ ...sheet, goals: [{ side: 'home', name: '' }] }, 400);
  await send({ ...sheet, goals: [{ side: 'meio', name: 'Zenon' }] }, 400);
  await send({ ...sheet, cards: [{ side: 'home', name: 'Zenon', color: 'blue' }] }, 400);
  await boss.post('/matches/000000000000000000000000/sheet').send(sheet).expect(404);
  // um gol de três, e nada além da fonte
  await send(sheet, 201);
  await send({ source: 'Livro' }, 201);
  expect((await boss.get(`/matches/${match.id}`)).body.sheet).toMatchObject({ source: 'Livro', goals: [], home: { coach: '', players: [] } });
  // o jogo não entra pelo caminho das outras histórias
  await boss.post('/history').send({ kind: 'match', team: 'Gama', name: 'Jogo', year: 1973, source: 'Livro' }).expect(400);
});

it('correção troca a súmula, e a foto antiga vai embora', async () => {
  const [boss, ana] = [await chief(), await user('Ana')];
  const match = await register(boss, { home: 'Epsilon', away: 'Zeta' });
  const url = `/matches/${match.id}`;
  const [one, two] = [await boss.image(), await ana.image()];
  await boss.post(`${url}/sheet`).send({ ...sheet, photo: one.url }).expect(201);
  await ana.post(`${url}/sheet`).send({ ...sheet, crowd: 1, photo: one.url }).expect(201);
  let [item] = (await boss.get('/history/proposals')).body.waiting;
  expect(item).toMatchObject({ sheet: { crowd: 1 }, sheetBefore: { crowd: 5000 } });
  // recusar não leva a foto que está na página
  await boss.put(`/history/${item.id}/refuse`).send({ reason: 'Não' }).expect(204);
  expect(onDisk(one.url)).toBe(true);
  await ana.post(`${url}/sheet`).send({ ...sheet, crowd: 6000, photo: two.url }).expect(201);
  [item] = (await boss.get('/history/proposals')).body.waiting;
  await boss.put(`/history/${item.id}/approve`).expect(200);
  expect((await ana.get(url)).body.sheet).toMatchObject({ crowd: 6000, photo: two.url });
  expect([onDisk(one.url), onDisk(two.url)]).toEqual([false, true]);

  // quem contou vai embora, a súmula fica
  await ana.post('/auth/delete-account').send({ current: 'segredo-1' }).expect(204);
  expect((await boss.get(url)).body).toMatchObject({ author: null, sheet: { crowd: 6000, photo: two.url } });
  expect(onDisk(two.url)).toBe(true);
  await boss.del(`${url}/sheet`).expect(204);
  expect(onDisk(two.url)).toBe(false);
}, 20_000);

it('trocar o mando leva junto a súmula e a que espera resposta', async () => {
  const [boss, ana] = [await chief(), await user('Ana')];
  const match = await register(boss, { home: 'Eta', away: 'Teta' });
  await boss.post(`/matches/${match.id}/sheet`).send({ ...sheet, penHome: 4, penAway: 2 }).expect(201);
  await ana.post(`/matches/${match.id}/sheet`).send(sheet).expect(201);
  await ana.put(`/matches/${match.id}`).send({ ...match, home: 'Teta', away: 'Eta' }).expect(404);
  await boss.put(`/matches/${match.id}`).send({ home: 'Teta', away: 'Eta', homeScore: 1, awayScore: 2, date: match.date }).expect(200);
  const flipped = { goals: [{ side: 'away' }], cards: [{ side: 'home' }], away: { coach: 'Jorge' } };
  expect((await ana.get(`/matches/${match.id}`)).body.sheet).toMatchObject({ ...flipped, penHome: 2, penAway: 4 });
  expect((await ana.get('/history/proposals')).body.mine).toMatchObject([{ sheet: flipped }]);
});

it('taça e momento apontam para o jogo, e a escalação para quem tem página', async () => {
  const [boss, ana] = [await chief(), await user('Ana')];
  const match = await register(boss, { home: 'Iota', away: 'Capa' });
  await boss.post(`/matches/${match.id}/sheet`).send(sheet).expect(201);
  const tell = (who: Person, body: object, status = 201) => who.post('/history').send({ team: 'Iota', source: 'Livro', year: 1973, ...body }).expect(status);
  await tell(boss, { kind: 'moment', name: 'A final', match: '000000000000000000000000' }, 404);
  const { id } = (await tell(boss, { kind: 'moment', name: 'A final', match: match.id })).body.item;
  const team = async () => (await ana.get('/teams/iota').expect(200)).body;
  expect((await team()).moments).toMatchObject([{ match: match.id }]);
  // a correção aprovada leva a ligação
  await tell(boss, { kind: 'moment', name: 'A grande final', match: null, replaces: id });
  expect((await team()).moments).toMatchObject([{ name: 'A grande final', match: null }]);

  const players = async () => (await ana.get(`/matches/${match.id}`)).body.home.players;
  expect(await players()).toEqual([]);
  await ana.get('/players/zenon').expect(404);
  await tell(boss, { kind: 'idol', name: 'Zenon', until: 1975 });
  expect(await players()).toEqual(['zenon']);
  expect((await ana.get('/players/zenon').expect(200)).body).toMatchObject({ name: 'Zenon', idols: [{ team: 'Iota' }], worn: [], signed: [] });
  // de outra época pode ser outra pessoa com o mesmo nome
  const later = await register(boss, { home: 'Iota', away: 'Capa', date: '1999' });
  await boss.post(`/matches/${later.id}/sheet`).send(sheet).expect(201);
  expect((await ana.get(`/matches/${later.id}`)).body.home.players).toEqual([]);
});
