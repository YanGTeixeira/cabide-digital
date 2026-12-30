import mongoose from 'mongoose';
import { expect, it } from 'vitest';
import { setup } from './helpers.js';

const { user } = setup();
const makeAdmin = (id: string) => mongoose.connection.db!.collection('users').updateOne({ _id: new mongoose.Types.ObjectId(id) }, { $set: { admin: true } });
const cup = { kind: 'trophy', name: 'Série C', year: 1998, source: 'Livro do clube' };

it('times citados: o nome leva à página certa, e a página lembra na próxima vez', async () => {
  const [chefe, ana] = [await user('Chefe'), await user('Ana')];
  await makeAdmin(chefe.id);
  const about = { kind: 'moment', team: 'Coruja', source: 'Livro' };
  const add = async (who: typeof chefe, body: object) => (await who.post('/history').send({ ...about, ...body }).expect(201)).body.item;
  const first = await add(chefe, { name: 'Final', year: 1945, text: 'Vitória sobre o Caxias.' });
  expect(first.mentions).toEqual([]);
  const set = (id: string, mentions: object[]) => mongoose.connection.db!.collection('histories').updateOne({ _id: new mongoose.Types.ObjectId(id) }, { $set: { mentions } });
  await set(first.id, [{ text: 'Caxias', slug: 'caxias-joinville' }]);
  // o que a página já sabe vale para o texto novo; pedaço de palavra não conta
  expect((await add(chefe, { name: 'Volta do Caxias', year: 1946 })).mentions).toEqual([{ text: 'Caxias', slug: 'caxias-joinville' }]);
  expect((await add(chefe, { name: 'Os caxienses', year: 1947, text: 'Caxiasense não é time.' })).mentions).toEqual([]);
  // a correção não perde o link, nem quando o mesmo nome já leva a dois times
  await set((await add(chefe, { name: 'Outro', year: 1950, text: 'Agora o Caxias do sul.' })).id, [{ text: 'Caxias', slug: 'caxias-rs' }]);
  const fix = await add(ana, { name: 'A final', year: 1945, text: 'O Caxias perdeu.', replaces: first.id });
  await chefe.put(`/history/${fix.id}/approve`).expect(200);
  expect((await ana.get('/teams/coruja')).body.moments[0]).toMatchObject({ name: 'A final', mentions: [{ slug: 'caxias-joinville' }] });
  expect((await add(chefe, { name: 'Dúvida', year: 1951, text: 'Contra o Caxias.' })).mentions).toEqual([]);
});

it('resumo é um só, e a lista de times traz a cidade', async () => {
  const chefe = await user('Chefe');
  await makeAdmin(chefe.id);
  const fact = { kind: 'fact', team: 'Gralha', source: 'Livro' };
  await chefe.post('/history').send({ ...fact, topic: 'summary', name: 'Resumo' }).expect(400);
  await chefe.post('/history').send({ ...fact, topic: 'summary', name: 'Resumo', text: 'Um clube.' }).expect(201);
  await chefe.post('/history').send({ ...fact, topic: 'summary', name: 'Outro', text: 'Dois clubes.' }).expect(400);
  await chefe.post('/history').send({ ...fact, topic: 'city', name: 'Lages, Santa Catarina' }).expect(201);
  await chefe.post('/history').send({ ...cup, team: 'Gralha', name: 'Mundial', level: 'international' }).expect(201);
  expect((await chefe.get('/teams')).body.teams.find((t: any) => t.slug === 'gralha')).toMatchObject({ city: 'Lages, Santa Catarina', trophies: 1 });
});
