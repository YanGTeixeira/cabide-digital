import { existsSync } from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { expect, it } from 'vitest';
import { setup } from './helpers.js';

const { ctx, user } = setup();
const onDisk = (url: string) => existsSync(path.join(ctx.uploads, path.basename(url)));
const makeAdmin = (id: string) => mongoose.connection.db!.collection('users').updateOne({ _id: new mongoose.Types.ObjectId(id) }, { $set: { admin: true } });
const cup = { kind: 'trophy', team: 'Avaí', name: 'Série C', year: 1998, level: 'national', source: 'Livro do clube' };

it('junta as camisas de todos que quem olha pode ver', async () => {
  const [ana, bia] = [await user('Ana'), await user('Bia')];
  await ana.shirt({ team: 'Avaí', year: 2009, maker: 'Fanatic', sponsors: 'Pauta, Intelbras' });
  await ana.shirt({ team: 'Avaí', year: 2010, visibility: 'private', maker: 'Segredo' });
  await bia.shirt({ team: 'avai', year: 1999, maker: 'fanatic' });
  const team = (await bia.get('/teams/avai').expect(200)).body;
  expect(team).toMatchObject({ name: 'Avaí', collectors: 2, shirtCount: 2, makers: [{ slug: 'fanatic', years: [1999, 2009] }] });
  expect(team.sponsors.map((s: any) => s.name)).toEqual(['Pauta', 'Intelbras']);
  expect((await ana.get('/teams/avai')).body.shirtCount).toBe(3);
  expect((await bia.get('/teams')).body.teams).toMatchObject([{ slug: 'avai', shirts: 2, collectors: 2 }]);
  await bia.get('/teams/inexistente').expect(404);
});

it('proposta só aparece depois de aprovada, e só quem administra aprova', async () => {
  const [chefe, ana, bia] = [await user('Chefe'), await user('Ana'), await user('Bia')];
  await makeAdmin(chefe.id);
  expect((await chefe.get('/auth/me')).body.user.admin).toBe(true);
  expect((await ana.get('/auth/me')).body.user.admin).toBe(false);
  await ana.put('/profile').send({ name: 'Ana', admin: true });
  expect((await ana.get('/auth/me')).body.user.admin).toBe(false);

  await ana.post('/history').send({ ...cup, source: '' }).expect(400);
  await ana.post('/history').send({ ...cup, year: null }).expect(400);
  await ana.post('/history').send({ kind: 'crest', team: 'Avaí', year: 1923, source: 'Livro' }).expect(400);
  await ana.post('/history').send({ kind: 'idol', team: 'Avaí', name: 'Zenon', year: 1975, until: 1973, source: 'Livro' }).expect(400);
  const { id } = (await ana.post('/history').send({ ...cup, team: 'Leão' }).expect(201)).body.item;
  await bia.get('/teams/leao').expect(404);
  expect((await ana.get('/history/proposals')).body).toMatchObject({ mine: [{ id, status: 'pending' }], waiting: [] });
  expect((await chefe.get('/history/proposals')).body.waiting).toMatchObject([{ id, author: { name: 'Ana' }, before: null }]);
  await ana.put(`/history/${id}/approve`).expect(403);
  await bia.put(`/history/${id}/refuse`).send({}).expect(403);
  await bia.del(`/history/${id}`).expect(404);
  await chefe.put(`/history/${id}/approve`).expect(200);
  await chefe.put(`/history/${id}/approve`).expect(404);
  expect((await bia.get('/teams/leao').expect(200)).body.trophies).toMatchObject([{ id, name: 'Série C' }]);
  await ana.del(`/history/${id}`).expect(404);
  await bia.post('/history').send({ ...cup, team: 'Leão', name: 'serie c' }).expect(400);

  const no = (await ana.post('/history').send({ ...cup, team: 'Leão', year: 1999, photo: (await ana.image()).url }).expect(201)).body.item;
  await chefe.put(`/history/${no.id}/refuse`).send({ reason: 'O título é de 1998.' }).expect(204);
  expect(onDisk(no.photo)).toBe(false);
  expect((await ana.get('/history/proposals')).body.mine).toMatchObject([{ status: 'refused', reason: 'O título é de 1998.' }]);
  await ana.del(`/history/${no.id}`).expect(204);
});

it('na sala, a camisa vem com as taças do ano dela, e o dono pode tirar', async () => {
  const [chefe, bia] = [await user('Chefe'), await user('Bia')];
  await makeAdmin(chefe.id);
  for (const [name, level] of [['Citadino', 'city'], ['Série C', 'national']]) await chefe.post('/history').send({ ...cup, team: 'Raposa', name, level }).expect(201);
  const [won, other] = [await chefe.shirt({ team: 'raposa', year: 1998 }), await chefe.shirt({ team: 'Raposa', year: 1999 })];
  const items = [{ shirt: won.id }, { shirt: other.id }];
  const { id } = (await chefe.post('/rooms').send({ name: 'Taças', visibility: 'public', items }).expect(201)).body;
  const hung = async (who: typeof chefe) => (await who.get(`/rooms/${id}`).expect(200)).body.room.items;
  expect(await hung(bia)).toMatchObject([{ cup: true, cups: [{ name: 'Série C' }, { name: 'Citadino' }] }, { cups: [] }]);
  await chefe.put(`/rooms/${id}`).send({ items: [{ shirt: won.id, cup: false }] }).expect(200);
  // salvar sem falar da taça não a traz de volta
  await chefe.put(`/rooms/${id}`).send({ items: [{ shirt: won.id, text: 'Campeã' }] }).expect(200);
  expect(await hung(bia)).toMatchObject([{ cup: false, cups: [] }]);
  expect((await hung(chefe))[0]).toMatchObject({ cup: false, cups: [{ name: 'Série C' }, {}] });
});

it('correção troca a original, e a foto antiga vai embora', async () => {
  const [chefe, ana] = [await user('Chefe'), await user('Ana')];
  await makeAdmin(chefe.id);
  const [one, two] = [await chefe.image(), await ana.image()];
  const crest = { kind: 'crest', team: 'Tigre', year: 1975, source: 'Jornal' };
  const { id } = (await chefe.post('/history').send({ ...crest, photo: one.url }).expect(201)).body.item;
  const keep = (await ana.post('/history').send({ ...crest, text: 'Bordado', photo: one.url, replaces: id }).expect(201)).body.item;
  const swap = (await ana.post('/history').send({ ...crest, year: 1976, photo: two.url, replaces: id }).expect(201)).body.item;
  expect((await chefe.get('/history/proposals')).body.waiting).toMatchObject([{ before: { id, year: 1975 } }, {}]);
  const crests = async () => (await ana.get('/history/crests?times=tigre,outro')).body.crests;
  await chefe.put(`/history/${swap.id}/approve`).expect(200);
  expect(await crests()).toMatchObject([{ id, year: 1976, photo: two.url }]);
  expect([onDisk(one.url), onDisk(two.url)]).toEqual([false, true]);
  // a outra correção não ficou apontando para a foto apagada; recusar não leva a foto que está na página
  await chefe.put(`/history/${keep.id}/refuse`).send({}).expect(204);
  expect(onDisk(two.url)).toBe(true);

  // quem contou vai embora, a história fica
  await ana.post('/history').send({ ...cup, team: 'Tigre' }).expect(201);
  await ana.post('/auth/delete-account').send({ current: 'segredo-1' }).expect(204);
  expect((await chefe.get('/teams/tigre').expect(200)).body).toMatchObject({ crests: [{ photo: two.url }], trophies: [] });
  expect(onDisk(two.url)).toBe(true);
  expect((await chefe.get('/history/proposals')).body.waiting).toEqual([]);
}, 20_000);

it('ficha, estádio, técnico e momento seguem o mesmo caminho', async () => {
  const [chefe, ana] = [await user('Chefe'), await user('Ana')];
  await makeAdmin(chefe.id);
  const about = { team: 'Galo', source: 'Livro' };
  const add = (who: typeof chefe, body: object, status = 201) => who.post('/history').send({ ...about, ...body }).expect(status);
  await add(ana, { kind: 'fact', name: 'Leão' }, 400);
  await add(ana, { kind: 'fact', topic: 'founded', name: '1º de setembro' }, 400);
  await add(ana, { kind: 'moment', name: 'Primeiro jogo' }, 400);
  await add(chefe, { kind: 'fact', topic: 'founded', name: '1º de setembro de 1923', year: 1923 });
  // da fundação só há uma; de apelido pode haver vários
  await add(ana, { kind: 'fact', topic: 'founded', name: 'Outro dia', year: 1924 }, 400);
  for (const name of ['Leão', 'Time da Raça']) await add(chefe, { kind: 'fact', topic: 'nickname', name, year: 1950, level: 'state' });
  await add(ana, { kind: 'fact', topic: 'nickname', name: 'leao' }, 400);
  await add(chefe, { kind: 'stadium', name: 'Ressacada', year: 1983, topic: 'city' });
  await add(chefe, { kind: 'coach', name: 'Silas', year: 2008, until: 2016 });
  for (const year of [2008, 2014]) await add(chefe, { kind: 'moment', name: 'Acesso', year, until: 2020 });
  await add(ana, { kind: 'moment', name: 'Acesso', year: 2014 }, 400);

  const team = (await ana.get('/teams/galo').expect(200)).body;
  expect(team.facts).toMatchObject([{ topic: 'founded', year: 1923 }, { topic: 'nickname', name: 'Leão', year: null, level: null }, { name: 'Time da Raça' }]);
  expect(team).toMatchObject({ stadiums: [{ name: 'Ressacada', topic: null, until: null }], coaches: [{ until: 2016 }], moments: [{ year: 2008, until: null }, { year: 2014 }], trophies: [] });

  const { id } = team.facts[1];
  const fix = (await add(ana, { kind: 'fact', topic: 'mascot', name: 'Leão', replaces: id })).body.item;
  await chefe.put(`/history/${fix.id}/approve`).expect(200);
  expect((await ana.get('/teams/galo')).body.facts.find((f: any) => f.id === id)).toMatchObject({ topic: 'mascot', name: 'Leão' });
});

it('estádio guarda as obras em ordem, e a correção leva junto', async () => {
  const chefe = await user('Chefe');
  await makeAdmin(chefe.id);
  const works = [{ year: 1986, title: 'Refletores', text: 'Contra o Fluminense', source: 'Jornal' }, { year: 1983, title: 'Inauguração' }];
  const base = { team: 'Raposa', source: 'Livro', kind: 'stadium', name: 'Ressacada', year: 1983 };
  await chefe.post('/history').send({ ...base, works: [{ year: 1983, title: ' ' }] }).expect(400);
  await chefe.post('/history').send({ ...base, works: [{ title: 'Sem ano' }] }).expect(400);
  const { item } = (await chefe.post('/history').send({ ...base, works }).expect(201)).body;
  expect(item.works).toEqual([{ year: 1983, title: 'Inauguração', text: '', source: '' }, works[0]]);
  await chefe.post('/history').send({ ...base, works: works.slice(0, 1), replaces: item.id }).expect(201);
  expect((await chefe.get('/teams/raposa')).body.stadiums).toMatchObject([{ id: item.id, works: [{ year: 1986 }] }]);
  // só estádio tem obras
  expect((await chefe.post('/history').send({ ...base, kind: 'coach', name: 'Silas', works }).expect(201)).body.item.works).toEqual([]);
});

it('acervo: recorte, foto ou documento, ligado ao jogo de que fala', async () => {
  const [chefe, ana, bia] = [await user('Chefe'), await user('Ana'), await user('Bia')];
  await makeAdmin(chefe.id);
  const match = (await ana.post('/matches').send({ home: 'Avaí', away: 'Figueirense', homeScore: 4, awayScore: 3, date: '1924-04-13' }).expect(201)).body.match;
  const photo = (await ana.image()).url;
  const piece = { kind: 'archive', team: 'Avaí', name: 'Foot-ball', medium: 'newspaper', date: '1924-04-14', outlet: 'O Estado, página 2', text: 'x'.repeat(1500), source: 'Hemeroteca', photo, match: match.id, year: 1950 };
  await ana.post('/history').send({ ...piece, medium: null }).expect(400);
  await ana.post('/history').send({ ...piece, date: '' }).expect(400);
  await ana.post('/history').send({ ...piece, date: '1924-02-31' }).expect(400);
  await ana.post('/history').send({ ...piece, photo: null, text: '' }).expect(400);
  await ana.post('/history').send({ ...cup, text: 'x'.repeat(1500) }).expect(400);
  const { id } = (await ana.post('/history').send(piece).expect(201)).body.item;
  expect((await bia.get(`/matches/${match.id}`)).body.archive).toEqual([]);
  expect((await chefe.get('/history/proposals')).body.waiting).toMatchObject([{ id, medium: 'newspaper', played: { id: match.id }, sheet: null }]);
  await chefe.put(`/history/${id}/approve`).expect(200);

  // o ano vem da data, e o jogo mostra a peça
  expect((await bia.get('/teams/avai')).body.archive).toMatchObject([{ id, year: 1924, date: '1924-04-14', played: { id: match.id } }]);
  expect((await bia.get(`/matches/${match.id}`)).body.archive).toMatchObject([{ id, outlet: 'O Estado, página 2', author: { name: 'Ana' } }]);
  await bia.post('/history').send({ ...piece, photo: null }).expect(400);
  await bia.post('/history').send({ ...piece, photo: null, date: '1924-04-15' }).expect(201);

  // a correção leva a data nova e mantém a foto
  const fix = (await bia.post('/history').send({ ...piece, date: '1924-04', outlet: 'A Pátria', replaces: id }).expect(201)).body.item;
  await chefe.put(`/history/${fix.id}/approve`).expect(200);
  expect((await bia.get('/teams/avai')).body.archive).toMatchObject([{ id, date: '1924-04', outlet: 'A Pátria', photo }]);
  expect(onDisk(photo)).toBe(true);

  // tirada da página, a imagem vai junto
  await chefe.del(`/history/${id}`).expect(204);
  expect(onDisk(photo)).toBe(false);
});

it('acervo: capa comemorativa, feita da súmula de um jogo', async () => {
  const [chefe, ana] = [await user('Chefe'), await user('Ana')];
  await makeAdmin(chefe.id);
  const match = (await ana.post('/matches').send({ home: 'Avaí', away: 'Vasco', homeScore: 1, awayScore: 6, date: '1983-11-15' }).expect(201)).body.match;
  const cover = { kind: 'archive', team: 'Avaí', name: 'Casa nova', medium: 'edition', date: '1983-11-16', deck: 'A Ressacada abriu', aside: 'Giro\nPiquet é bi.', text: 'Foi assim.', source: 'Site do clube', match: match.id };
  await ana.post('/history').send({ ...cover, match: null }).expect(400);
  await ana.post('/history').send({ ...cover, text: '' }).expect(400);
  const { id } = (await ana.post('/history').send(cover).expect(201)).body.item;
  await chefe.put(`/history/${id}/approve`).expect(200);
  expect((await ana.get('/teams/avai')).body.archive).toMatchObject([{ id, medium: 'edition', deck: 'A Ressacada abriu', aside: 'Giro\nPiquet é bi.', played: { id: match.id }, sheet: null }]);

  const fix = (await ana.post('/history').send({ ...cover, deck: 'Festa e goleada', replaces: id }).expect(201)).body.item;
  await chefe.put(`/history/${fix.id}/approve`).expect(200);
  expect((await ana.get(`/matches/${match.id}`)).body.archive).toMatchObject([{ id, deck: 'Festa e goleada' }]);

  // linha de apoio e notas são só da capa
  const clipping = (await ana.post('/history').send({ ...cover, medium: 'newspaper', date: '1983-11-17' }).expect(201)).body.item;
  expect(clipping).toMatchObject({ deck: '', aside: '' });
});

it('história em capítulos, em ordem, com texto longo', async () => {
  const [chefe, ana] = [await user('Chefe'), await user('Ana')];
  await makeAdmin(chefe.id);
  const chapter = { kind: 'chapter', team: 'Avaí', name: 'A casa nova', year: 1983, until: 1997, text: 'x'.repeat(3000), source: 'Site do clube' };
  await ana.post('/history').send({ ...chapter, year: null, until: null }).expect(400);
  await ana.post('/history').send({ ...chapter, text: '' }).expect(400);
  const { id } = (await ana.post('/history').send(chapter).expect(201)).body.item;
  await chefe.put(`/history/${id}/approve`).expect(200);
  await chefe.post('/history').send({ ...chapter, name: 'O começo', year: 1923, until: 1930 }).expect(201);
  await ana.post('/history').send(chapter).expect(400);
  expect((await ana.get('/teams/avai')).body.chapters).toMatchObject([{ name: 'O começo', until: 1930 }, { name: 'A casa nova', until: 1997 }]);
});
