import { expect, it } from 'vitest';
import { setup } from './helpers.js';

const { user } = setup();
let team = 'Avaí'; // o banco é o mesmo em todos os testes: cada um usa o seu time
type Who = Awaited<ReturnType<typeof user>>;

const notices = async (who: Who) => (await who.get('/notices').expect(200)).body.notices as any[];
const kinds = async (who: Who) => (await notices(who)).map((n) => `${n.kind} ${n.from.name}`);
const unread = async (who: Who) => (await who.get('/notices/unread-count').expect(200)).body.count;
const shirt = async (who: Who, data: object) => (await who.post('/shirts').send({ name: 'Camisa', front: (await who.image()).url, team, type: 'Primeira camisa', year: 1992, ...data }).expect(201)).body.shirt;
const wish = async (who: Who, data: object = {}) => (await who.post('/wishes').send({ team: team.toLowerCase(), type: 'Primeira camisa', year: 1992, ...data }).expect(201)).body.wish;

it('avisa os dois lados quando a camisa procurada aparece', async () => {
  const [ana, bia] = [await user('Ana'), await user('Bia')];
  const w = await wish(ana);
  await shirt(bia, { year: 1993 });
  await shirt(bia, { type: 'Segunda camisa' });
  await shirt(bia, { team: 'Figueirense' });
  expect(await kinds(ana)).toEqual([]);
  const s = await shirt(bia, {});
  expect(await kinds(ana)).toEqual(['found Bia']);
  expect(await kinds(bia)).toEqual(['wanted Ana']);
  expect((await notices(ana))[0].shirt.id).toBe(s.id);
  expect((await ana.get('/wishes/matches')).body.matches[w.id]).toMatchObject({ total: 1, shirts: [{ id: s.id, owner: { name: 'Bia' } }] });

  // deixou de servir some; voltou a servir não avisa de novo
  await ana.put('/notices/read').send({ until: (await notices(ana))[0].id }).expect(204);
  await bia.put(`/shirts/${s.id}`).send({ year: 1990 }).expect(200);
  expect(await kinds(ana)).toEqual([]);
  await bia.put(`/shirts/${s.id}`).send({ year: 1992 }).expect(200);
  expect(await kinds(ana)).toEqual(['found Bia']);
  expect(await unread(ana)).toBe(0);
  await ana.del(`/wishes/${w.id}`).expect(204);
  expect(await kinds(bia)).toEqual([]);
});

it('um pedido aberto avisa uma vez por pessoa', async () => {
  team = 'Criciúma';
  const [ana, bia] = [await user('Ana'), await user('Bia')];
  for (const year of [1990, 1991, 1992]) await shirt(bia, { year });
  const w = await wish(ana, { year: null, type: 'Outros' });
  expect(await kinds(ana)).toEqual(['found Bia']);
  expect(await kinds(bia)).toEqual(['wanted Ana']);
  expect((await ana.get('/wishes/matches')).body.matches[w.id].total).toBe(3);
  await wish(ana, { year: 1992 });
  expect(await kinds(ana)).toEqual(['found Bia']);
});

it('não conta o que está fechado', async () => {
  team = 'Joinville';
  const [ana, bia] = [await user('Ana'), await user('Bia')];
  await ana.put('/wishes/visibility').send({ visibility: 'private' }).expect(200);
  const w = await wish(ana);
  const s = await shirt(bia, { visibility: 'private' });
  expect([await kinds(ana), await kinds(bia)]).toEqual([[], []]);
  expect((await ana.get('/wishes/matches')).body.matches[w.id].total).toBe(0);
  // abriu a camisa: quem procura sabe, mas a lista segue fechada
  await bia.put(`/shirts/${s.id}`).send({ visibility: 'public' }).expect(200);
  expect([await kinds(ana), await kinds(bia)]).toEqual([['found Bia'], []]);
  await bia.put(`/shirts/${s.id}`).send({ visibility: 'friends' }).expect(200);
  expect([await kinds(ana), await unread(ana)]).toEqual([[], 0]);
  await ana.put(`/friends/${bia.id}`).expect(200);
  await bia.put(`/friends/${ana.id}`).expect(200);
  expect(await kinds(ana)).toEqual(['friend Bia', 'found Bia']);
});

it('avisa curtida, comentário e resposta, nunca a própria pessoa', async () => {
  team = 'Chapecoense';
  const [ana, bia, caio] = [await user('Ana'), await user('Bia'), await user('Caio')];
  const s = await shirt(ana, {});
  for (const liked of [true, false, true]) await bia.put(`/shirts/${s.id}/like`).send({ liked }).expect(200);
  await ana.put(`/shirts/${s.id}/like`).send({ liked: true }).expect(200);
  expect(await kinds(ana)).toEqual(['like Bia']);
  await bia.put(`/shirts/${s.id}/like`).send({ liked: false }).expect(200);
  expect(await kinds(ana)).toEqual([]);

  await bia.post(`/shirts/${s.id}/comments`).send({ text: 'Que linda!' }).expect(201);
  const { comment } = (await ana.post(`/shirts/${s.id}/comments`).send({ text: 'Obrigada!' }).expect(201)).body;
  await caio.post(`/shirts/${s.id}/comments`).send({ text: 'Rara' }).expect(201);
  expect(await kinds(ana)).toEqual(['comment Caio', 'comment Bia']);
  expect(await kinds(bia)).toEqual(['reply Caio', 'reply Ana']);
  expect(await kinds(caio)).toEqual([]);
  await ana.del(`/shirts/${s.id}/comments/${comment.id}`).expect(204);
  expect(await kinds(bia)).toEqual(['reply Caio']);

  const [newest, older] = await notices(ana);
  await ana.put('/notices/read').send({ until: older.id }).expect(204);
  expect([await unread(ana), newest.text]).toEqual([1, 'Rara']);
  await ana.del(`/shirts/${s.id}`).expect(204);
  expect(await kinds(bia)).toEqual([]);
});
