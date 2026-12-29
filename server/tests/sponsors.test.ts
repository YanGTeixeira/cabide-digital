import { existsSync } from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';
import { setup } from './helpers.js';

const { ctx, user } = setup();

it('junta as camisas pelo nome, sem mostrar o que é reservado', async () => {
  const [ana, bia] = [await user('Ana'), await user('Bia')];
  const old = await ana.shirt({ year: 2008, sponsors: 'Pauta, Unimed' });
  const recent = await ana.shirt({ year: 2019, sponsors: 'UNIMED,  unimed , Lideranca' });
  await ana.shirt({ year: 2020, sponsors: 'Segredo, Unimed', visibility: 'private' });
  await ana.put('/sponsors/futuro').send({ name: 'Futuro' }).expect(200);
  await ana.put('/sponsors/segredo').send({ name: 'Segredo', story: 'Só minha' }).expect(200);
  const list = async (who: typeof ana) => (await who.get(`/users/${ana.id}/sponsors`).expect(200)).body.sponsors;

  expect((await list(ana)).map((s: any) => s.slug)).toEqual(['pauta', 'unimed', 'lideranca', 'segredo', 'futuro']);
  expect((await list(bia)).map((s: any) => s.slug)).toEqual(['pauta', 'unimed', 'lideranca']);
  expect((await list(bia))[1]).toMatchObject({ name: 'Unimed', years: [2008, 2019], shirts: [old.id, recent.id], told: false });
  for (const key of ['segredo', 'futuro', 'nada']) await bia.get(`/users/${ana.id}/sponsors/${key}`).expect(404);
  await ana.get(`/users/${ana.id}/sponsors/segredo`).set('X-View-As', 'public').expect(404);
  const { shirts, sponsor } = (await bia.get(`/users/${ana.id}/sponsors/unimed`).expect(200)).body;
  expect(shirts.map((s: any) => s.id)).toEqual([old.id, recent.id]);
  expect(sponsor).toMatchObject({ isMine: false, saved: false, story: '' });
});

it('guarda a história e cuida das fotos', async () => {
  const [ana, bia] = [await user('Ana'), await user('Bia')];
  await ana.shirt({ sponsors: 'Óticas Diniz' });
  const [one, two] = [await ana.image(), await ana.image()];
  const photo = (url: string) => ({ kind: 'photo', url, caption: '' });
  const onDisk = (url: string) => existsSync(path.join(ctx.uploads, path.basename(url)));
  const save = (who: typeof ana, body: object) => who.put('/sponsors/oticas-diniz').send({ name: 'Óticas Diniz', ...body });

  await save(ana, { text: 'Rede de óticas', story: 'Era uma vez', media: [photo(one.url), { kind: 'link', url: 'https://youtu.be/s_-K4fMPRtA' }] }).expect(200);
  const read = async () => (await bia.get(`/users/${ana.id}/sponsors/oticas-diniz`).expect(200)).body.sponsor;
  expect(await read()).toMatchObject({ name: 'Óticas Diniz', text: 'Rede de óticas', story: 'Era uma vez', media: [{ url: one.url, thumb: one.thumb }, { kind: 'link', thumb: null }] });
  await save(ana, { name: 'Outra' }).expect(400);
  await save(ana, { media: [photo((await bia.image()).url)] }).expect(400);
  await ana.put('/sponsors/a-b').send({ name: 'A, B' }).expect(400);

  // o mesmo nome no museu da Bia é outra história
  await save(bia, { story: 'Outra versão' }).expect(200);
  expect((await read()).story).toBe('Era uma vez');
  await save(ana, { media: [photo(two.url)] }).expect(200);
  expect([onDisk(one.url), onDisk(two.url), (await read()).story]).toEqual([false, true, 'Era uma vez']);
  await ana.del('/sponsors/oticas-diniz').expect(204);
  expect(onDisk(two.url)).toBe(false);
  expect(await read()).toMatchObject({ story: '', media: [] });
  await ana.del('/sponsors/oticas-diniz').expect(404);
});
