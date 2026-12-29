import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import request from 'supertest';
import { beforeAll, expect, it } from 'vitest';
import { setup } from './helpers.js';

const { user } = setup();
let site: any;
beforeAll(async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'cabide-site-'));
  await writeFile(path.join(dir, 'index.html'), '<html><head><meta property="og:title" content="Cabide Digital" /><title>Cabide Digital</title></head><body></body></html>');
  const env = process.env.NODE_ENV;
  Object.assign(process.env, { CLIENT_DIST: dir, NODE_ENV: 'production' });
  site = (await import('../src/app.js')).createApp();
  process.env.NODE_ENV = env;
});
const page = async (url: string) => (await request(site).get(url).set('Host', 'cabide.test').set('X-Forwarded-Proto', 'https').expect(200)).text;

it('monta o cartão do que é público, sem deixar passar HTML', async () => {
  const ana = await user('Ana');
  const shirt = await ana.shirt({ name: '"><script>x</script> $& 98', team: 'Avaí', year: 1998 });
  const html = await page(`/camisas/${shirt.id}`);
  expect(html).not.toContain('<script>');
  expect(html).toContain('$&#38; 98 | Cabide Digital</title>');
  expect(html.match(/og:title/g)).toHaveLength(1);
  expect(html).toContain('Avaí, 1998. Da coleção de Ana');
  const image = /og:image" content="https:\/\/cabide\.test([^"]+)"/.exec(html)![1];
  const res = await request(site).get(image).expect(200).expect('Content-Type', /jpeg/);
  expect(await sharp(res.body).metadata()).toMatchObject({ width: 1200, height: 630 });

  const room = (await ana.post('/rooms').send({ name: 'Títulos', items: [{ shirt: shirt.id }] }).expect(201)).body.id;
  expect(await page(`/salas/${room}`)).toContain('Museu de Ana, 1 camisa');
  await request(site).get(`/previa/salas/${room}.jpg`).expect(200);
});

it('não conta nada do que é reservado', async () => {
  const ana = await user('Ana');
  const [open, secret] = [await ana.shirt({ name: 'Aberta' }), await ana.shirt({ name: 'Segredo', visibility: 'friends' })];
  const room = (await ana.post('/rooms').send({ name: 'Mista', items: [{ shirt: open.id }, { shirt: secret.id }] }).expect(201)).body.id;
  const hidden = (await ana.post('/rooms').send({ name: 'Escondida', visibility: 'private', items: [{ shirt: open.id }] }).expect(201)).body.id;
  expect(await page(`/camisas/${secret.id}`)).not.toContain('Segredo');
  expect(await page(`/salas/${hidden}`)).not.toContain('Escondida');
  expect(await page(`/salas/${room}`)).toContain('1 camisa');
  await request(site).get(`/previa/camisas/${secret.id}.jpg`).expect(404);
  await request(site).get(`/previa/salas/${hidden}.jpg`).expect(404);
  expect(await page('/colecao')).toContain('<title>Cabide Digital</title>');
});

it('mostra a lista de procuradas só enquanto ela é pública', async () => {
  const ana = await user('Ana');
  const url = `/pessoas/${ana.id}/procuradas`;
  expect(await page(url)).toContain('<title>Cabide Digital</title>');
  await ana.post('/wishes').send({ team: 'Avaí', type: 'Primeira camisa', year: 1992, photo: (await ana.image()).url }).expect(201);
  await ana.post('/wishes').send({ team: 'Avaí', type: 'Outros' }).expect(201);
  const html = await page(url);
  expect(html).toContain('Camisas que Ana procura');
  expect(html).toContain('Avaí primeira camisa 1992');
  expect(await page(`/pessoas/${ana.id}`)).toContain('<title>Cabide Digital</title>');
  const res = await request(site).get(`/previa/pessoas/${ana.id}.jpg`).expect(200);
  expect(await sharp(res.body).metadata()).toMatchObject({ width: 1200, height: 630 });
  await ana.put('/wishes/visibility').send({ visibility: 'friends' }).expect(200);
  expect(await page(url)).not.toContain('Ana');
  await request(site).get(`/previa/pessoas/${ana.id}.jpg`).expect(404);
});
