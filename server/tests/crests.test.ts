import { existsSync } from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';
import { setup } from './helpers.js';

const { ctx, user } = setup();

it('guarda os escudos em ordem, e só o dono mexe', async () => {
  const [ana, bia] = [await user('Ana'), await user('Bia')];
  const onDisk = (url: string) => existsSync(path.join(ctx.uploads, path.basename(url)));
  const [one, two, three] = [await ana.image(), await ana.image(), await ana.image()];
  await ana.post('/crests').send({ team: 'Avaí', year: 1998 }).expect(400);
  await ana.post('/crests').send({ team: 'Avaí', year: 1998, photo: (await bia.image()).url }).expect(400);
  await ana.post('/crests').send({ team: 'Avaí', year: 1998, photo: one.url }).expect(201);
  const { id } = (await ana.post('/crests').send({ team: 'Avaí', year: 1960, decade: true, photo: two.url }).expect(201)).body.crest;
  const list = async () => (await bia.get(`/users/${ana.id}/crests`).expect(200)).body.crests;
  expect(await list()).toMatchObject([{ year: 1960, decade: true }, { year: 1998, decade: false }]);

  await bia.put(`/crests/${id}`).send({ team: 'X', year: 1960, photo: two.url }).expect(404);
  await bia.del(`/crests/${id}`).expect(404);
  await ana.put(`/crests/${id}`).send({ team: 'Avaí', year: 1960, text: 'Bordado', photo: two.url }).expect(200);
  expect(onDisk(two.url)).toBe(true);
  await ana.put(`/crests/${id}`).send({ team: 'Avaí', year: 1960, photo: three.url }).expect(200);
  expect([onDisk(two.url), onDisk(three.url)]).toEqual([false, true]);
  await ana.del(`/crests/${id}`).expect(204);
  expect(onDisk(three.url)).toBe(false);
  expect(await list()).toHaveLength(1);
});
