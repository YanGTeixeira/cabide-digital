import { existsSync } from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';
import { setup } from './helpers.js';

const { ctx, user } = setup();
type Who = Awaited<ReturnType<typeof user>>;
const onDisk = (url: string) => existsSync(path.join(ctx.uploads, path.basename(url)));
const step = async (who: Who, id: string, path: string, body: object = {}, status = 200) => (await who.put(`/deals/${id}/${path}`).send(body).expect(status)).body;
const see = async (who: Who, id: string) => (await who.get(`/deals/${id}`).expect(200)).body.deal;
const news = async (who: Who) => (await who.get('/notices')).body.notices.filter((n: any) => n.kind === 'deal').map((n: any) => n.event);
const ids = async (who: Who) => (await who.get('/shirts')).body.shirts.map((s: any) => s.id);

it('troca do começo ao fim: conferência, envio, recebimento e as camisas mudam de coleção', async () => {
  const [ana, bia] = [await user('Ana'), await user('Bia')];
  const receipt = await ana.image();
  const a = await ana.shirt({ name: 'Avaí 1992', visibility: 'friends', paid: 90, receipts: [receipt.url], tags: 'minha' });
  const b = await bia.shirt({ name: 'Avaí 2002', status: 'troca' });
  const { id, code } = (await ana.post('/deals').send({ to: bia.id, give: [a.id], get: [b.id], note: 'Topa?' }).expect(201)).body.deal;
  expect(await see(bia, id)).toMatchObject({ status: 'open', waiting: true, offer: { mine: false, give: [{ name: 'Avaí 2002' }], get: [{ name: 'Avaí 1992' }], cash: 0, cashFrom: null, note: 'Topa?' } });
  await step(ana, id, 'accept', { round: 1 }, 409); // não aceita a própria proposta
  await step(bia, id, 'counter', { give: [b.id], get: [a.id], cash: 50, cashFrom: 'them' });
  await step(ana, id, 'accept', { round: 1 }, 409); // estava olhando a proposta antiga
  expect((await step(ana, id, 'accept', { round: 2 })).deal).toMatchObject({ status: 'accepted', offer: { cash: 50, cashFrom: 'me' } });

  // reservada: não some nem entra em outra
  await ana.del(`/shirts/${a.id}`).expect(400);
  const caio = await user('Caio');
  const c = await caio.shirt();
  await caio.post('/deals').send({ to: bia.id, give: [c.id], get: [b.id] }).expect(400);
  await caio.get(`/deals/${id}`).expect(404);

  await step(ana, id, 'address', { address: 'Rua das Palmeiras, 10' });
  expect((await see(bia, id)).them.address).toBe('Rua das Palmeiras, 10');

  // nada anda antes de as duas camisas serem conferidas
  await step(ana, id, 'paid', {}, 409);
  await step(ana, id, 'sent', {}, 409);
  const [p1, p2, p3] = [await ana.image(), await ana.image(), await bia.image()];
  await step(ana, id, 'proof', { photos: [p1.url] });
  await step(bia, id, 'review', { ok: false, note: 'Não vi o código' });
  expect(onDisk(p1.url)).toBe(false);
  expect((await see(ana, id)).me).toMatchObject({ proof: [], proofNote: 'Não vi o código' });
  await step(ana, id, 'proof', { photos: [p2.url] });
  await step(ana, id, 'review', { ok: true }, 409);
  await step(bia, id, 'review', { ok: true });
  await step(bia, id, 'proof', { photos: [p3.url] });
  await step(ana, id, 'review', { ok: true });
  await step(bia, id, 'sent', {}, 409); // falta o dinheiro
  await step(ana, id, 'paid');
  await step(ana, id, 'cancel', {}, 409);
  await step(bia, id, 'paid-ok');
  await step(ana, id, 'sent', { tracking: 'BR123' });
  await step(bia, id, 'received');
  expect((await see(ana, id)).status).toBe('accepted');
  await step(ana, id, 'problem', { text: 'Demorou' });
  await step(bia, id, 'sent', {}, 409);
  await step(bia, id, 'solved', {}, 409);
  await step(ana, id, 'solved');
  await step(bia, id, 'sent');
  const done = (await step(ana, id, 'received')).deal;
  expect(done).toMatchObject({ status: 'done', me: { address: '', proof: [] }, them: { proof: [] }, steps: { rate: true } });

  expect([await ids(ana), await ids(bia)]).toEqual([[b.id], [a.id]]);
  const moved = (await bia.get(`/shirts/${a.id}`).expect(200)).body.shirt;
  expect(moved).toMatchObject({ isMine: true, reserved: false, visibility: 'private', status: 'colecao', paid: null, receipts: [], tags: '', provenance: { from: 'Ana', how: 'Troca' } });
  expect([p2, p3, receipt].map((p) => onDisk(p.url))).toEqual([false, false, false]);
  expect(onDisk(moved.front)).toBe(true);
  await ana.get(`/shirts/${a.id}`).expect(404);
  await bia.del(`/shirts/${a.id}`).expect(204); // as fotos agora são dela
  expect(onDisk(moved.front)).toBe(false);

  await step(bia, id, 'rate', { good: true, text: 'Tudo certo' });
  await step(bia, id, 'rate', { good: false }, 409);
  expect((await caio.get(`/users/${ana.id}`)).body.reputation).toEqual({ deals: 1, ratings: 1, good: 1 });
  expect(code).toMatch(/^[A-Z2-9]{5}$/);
  expect(await news(ana)).toEqual(['sent', 'paidOk', 'proof', 'proofOk', 'proofRetry', 'counter']);
});

it('compra: quem vende confirma o dinheiro antes de mandar', async () => {
  const [ana, bia] = [await user('Ana'), await user('Bia')];
  const s = await bia.shirt({ status: 'venda', price: 200 });
  const { id } = (await ana.post('/deals').send({ to: bia.id, get: [s.id], cash: 180.504 }).expect(201)).body.deal;
  expect((await bia.get('/deals/waiting-count')).body.count).toBe(1);
  await step(bia, id, 'accept', { round: 1 });
  await step(bia, id, 'proof', { photos: [(await bia.image()).url] });
  await step(ana, id, 'review', { ok: true });
  await step(ana, id, 'paid');
  await step(ana, id, 'paid-ok', {}, 409); // quem paga não confirma por quem recebe
  await step(bia, id, 'paid-ok');
  await step(bia, id, 'sent');
  await step(ana, id, 'received');
  expect((await ana.get(`/shirts/${s.id}`)).body.shirt).toMatchObject({ paid: 180.5, price: null, provenance: { from: 'Bia', how: 'Compra' } });
});

it('só entra na mesa o que pode, e cancelar solta as camisas', async () => {
  const [ana, bia] = [await user('Ana'), await user('Bia')];
  const [mine, kept, hidden, sale] = [await ana.shirt(), await bia.shirt(), await bia.shirt({ status: 'troca', visibility: 'private' }), await bia.shirt({ status: 'troca' })];
  const offer = (body: object, status = 400) => ana.post('/deals').send({ to: bia.id, give: [mine.id], ...body }).expect(status);
  await offer({ get: [kept.id] }); // não está para troca
  await offer({ get: [hidden.id] }); // ela não mostra
  await offer({ get: [mine.id] });
  await offer({}); // não pede nada
  await offer({ to: ana.id, get: [sale.id] });
  await offer({ give: [], get: [sale.id], cash: 0 });
  const one = (await offer({ get: [sale.id] }, 201)).body.deal;
  const two = (await offer({ get: [sale.id] }, 201)).body.deal;
  // na contraproposta, a dona pode pôr uma que não estava à vista
  await step(bia, one.id, 'counter', { give: [sale.id, kept.id], get: [mine.id] });
  await step(ana, one.id, 'accept', { round: 2 });
  await step(bia, two.id, 'accept', { round: 1 }, 400); // já reservada
  expect((await ana.get(`/shirts/${mine.id}`)).body.shirt.reserved).toBe(true);
  await step(bia, one.id, 'cancel');
  await step(bia, two.id, 'accept', { round: 1 });
  // conta apagada: a outra pessoa fica com o histórico e a camisa solta
  await bia.post('/auth/delete-account').send({ current: 'segredo-1' }).expect(204);
  expect(await see(ana, two.id)).toMatchObject({ status: 'cancelled', with: { name: 'Conta removida' } });
  expect((await ana.get(`/shirts/${mine.id}`)).body.shirt.reserved).toBe(false);
});

it('dois aceites ao mesmo tempo valem um só', async () => {
  const [ana, bia] = [await user('Ana'), await user('Bia')];
  const s = await bia.shirt({ status: 'venda' });
  const { id } = (await ana.post('/deals').send({ to: bia.id, get: [s.id], cash: 10 }).expect(201)).body.deal;
  const codes = (await Promise.all([1, 2, 3].map(() => bia.put(`/deals/${id}/accept`).send({ round: 1 })))).map((r) => r.status);
  expect(codes.filter((c) => c === 200)).toHaveLength(1);
  expect((await bia.get(`/shirts/${s.id}`)).body.shirt.reserved).toBe(true);
});
