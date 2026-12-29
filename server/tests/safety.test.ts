import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { User } from '../src/models/User.js';
import { setup } from './helpers.js';

const { ctx, user } = setup();
const recover = (body: object) => request(ctx.app).post('/api/auth/recover').send(body);

describe('senha esquecida', () => {
  it('o código troca a senha uma vez só e derruba os logins antigos', async () => {
    const reg = (await request(ctx.app).post('/api/auth/register').send({ name: 'Ana', email: 'ana@codigo.com', password: 'segredo-1' }).expect(201)).body;
    expect(reg.recoveryCode).toMatch(/^([A-Z2-9]{4}-){3}[A-Z2-9]{4}$/);
    expect(JSON.stringify(reg.user)).not.toContain('ecoveryHash');
    await recover({ email: 'ana@codigo.com', code: 'AAAA-BBBB-CCCC-DDDD', password: 'nova-senha' }).expect(401);
    await recover({ email: 'outra@codigo.com', code: reg.recoveryCode, password: 'nova-senha' }).expect(401);
    await recover({ email: 'ana@codigo.com', code: reg.recoveryCode, password: 'curta' }).expect(400);

    const back = (await recover({ email: 'Ana@codigo.com', code: reg.recoveryCode.toLowerCase().replaceAll('-', ' '), password: 'nova-senha' }).expect(200)).body;
    expect(back.recoveryCode).not.toBe(reg.recoveryCode);
    await request(ctx.app).get('/api/shirts').set('Authorization', `Bearer ${reg.token}`).expect(401);
    await request(ctx.app).get('/api/shirts').set('Authorization', `Bearer ${back.token}`).expect(200);
    await recover({ email: 'ana@codigo.com', code: reg.recoveryCode, password: 'outra-senha' }).expect(401);
    await request(ctx.app).post('/api/auth/login').send({ email: 'ana@codigo.com', password: 'nova-senha' }).expect(200);
  });

  it('conta antiga, sem código, cria um com a senha; e nunca entra com código vazio', async () => {
    const ana = await user('Ana');
    await User.updateOne({ _id: ana.id }, { $unset: { recoveryHash: 1 } });
    const { email, hasRecovery } = (await ana.get('/auth/me')).body.user;
    expect(hasRecovery).toBe(false);
    await recover({ email, code: '----', password: 'nova-senha' }).expect(401);
    await ana.post('/auth/recovery').send({ current: 'errada' }).expect(403);
    const res = (await ana.post('/auth/recovery').send({ current: 'segredo-1' }).expect(200)).body;
    expect(res.user.hasRecovery).toBe(true);
    await recover({ email, code: res.recoveryCode, password: 'nova-senha' }).expect(200);
  });
});

describe('bloquear', () => {
  it('um some para o outro em toda parte, e volta ao desbloquear', async () => {
    const [ana, bia, caio] = [await user('Ana Bloq'), await user('Bia Bloq'), await user('Caio Bloq')];
    await ana.put(`/friends/${bia.id}`).expect(200);
    await bia.put(`/friends/${ana.id}`).expect(200);
    const [mine, hers, his] = [await ana.shirt({ team: 'Avaí', status: 'troca' }), await bia.shirt({ team: 'Avaí' }), await caio.shirt()];
    const room = (await bia.post('/rooms').send({ name: 'Sala', items: [{ shirt: hers.id }] }).expect(201)).body as { id: string };
    await bia.post(`/messages/${ana.id}`).send({ text: 'Oi' }).expect(201);
    await bia.post(`/shirts/${his.id}/comments`).send({ text: 'Da Bia' }).expect(201);
    await bia.post('/wishes').send({ team: 'Avaí', type: 'Outros' }).expect(201);

    await ana.put(`/blocks/${ana.id}`).expect(400);
    await ana.put(`/blocks/${bia.id}`).expect(200);
    await ana.put(`/blocks/${bia.id}`).expect(200); // repetir não faz mal

    for (const [who, other, theirs] of [[ana, bia, hers], [bia, ana, mine]] as const) {
      await who.get(`/shirts/${theirs.id}`).expect(404);
      await who.put(`/shirts/${theirs.id}/like`).send({ liked: true }).expect(404);
      await who.post(`/shirts/${theirs.id}/comments`).send({ text: 'oi' }).expect(404);
      await who.post(`/messages/${other.id}`).send({ text: 'oi' }).expect(403);
      await who.put(`/friends/${other.id}`).expect(404);
      await who.get(`/users/${other.id}/wishes`).expect(404);
      await who.post('/deals').send({ to: other.id, give: [who === ana ? mine.id : hers.id], cash: 10, cashFrom: 'them' }).expect(404);
      expect((await who.get('/users?q=Bloq')).body.users.map((u: any) => u.id)).toEqual([caio.id]);
      expect((await who.get('/feed')).body.posts.map((p: any) => p.owner.id)).not.toContain(other.id);
      expect((await who.get('/friends')).body.friends).toEqual([]);
      expect((await who.get('/notices')).body.notices.filter((n: any) => n.from.id === other.id)).toEqual([]);
    }
    await ana.get(`/rooms/${room.id}`).expect(404);
    expect((await ana.get(`/shirts/${his.id}/comments`)).body.comments).toEqual([]);
    expect((await caio.get(`/shirts/${his.id}/comments`)).body.comments).toHaveLength(1);
    expect((await ana.get('/messages/unread-count')).body.count).toBe(0);
    expect((await ana.get('/messages/conversations')).body.conversations).toEqual([]);
    // quem bloqueou ainda abre o perfil, vazio, para desfazer; o outro lado não
    expect((await ana.get(`/users/${bia.id}`).expect(200)).body.blocked).toBe(true);
    expect((await ana.get(`/users/${bia.id}/shirts`)).body.shirts).toEqual([]);
    await bia.get(`/users/${ana.id}`).expect(404);
    expect((await ana.get('/blocks')).body.people.map((p: any) => p.id)).toEqual([bia.id]);
    expect((await bia.get('/blocks')).body.people).toEqual([]);

    await bia.del(`/blocks/${ana.id}`).expect(200); // não desfaz o bloqueio da outra
    await bia.get(`/users/${ana.id}`).expect(404);
    await ana.del(`/blocks/${bia.id}`).expect(200);
    await bia.get(`/shirts/${mine.id}`).expect(200);
    expect((await ana.get('/messages/conversations')).body.conversations).toHaveLength(1);
  });

  it('cancela a proposta sem resposta, e a troca já aceita continua', async () => {
    const [ana, bia] = [await user('Ana'), await user('Bia')];
    const [one, two] = [await ana.shirt({ status: 'venda' }), await ana.shirt({ status: 'venda' })];
    const offer = async (id: string) => (await bia.post('/deals').send({ to: ana.id, get: [id], cash: 50 }).expect(201)).body.deal;
    const [going, waiting] = [await offer(one.id), await offer(two.id)];
    await ana.put(`/deals/${going.id}/accept`).send({ round: 1 }).expect(200);
    await ana.put(`/blocks/${bia.id}`).expect(200);
    expect((await bia.get(`/deals/${waiting.id}`)).body.deal.status).toBe('cancelled');
    await ana.put(`/deals/${waiting.id}/accept`).send({ round: 1 }).expect(409);
    expect((await bia.get(`/deals/${going.id}`)).body.deal.status).toBe('accepted');
    await ana.put(`/deals/${going.id}/address`).send({ address: 'Rua A' }).expect(200);
  });
});

describe('denunciar', () => {
  it('só quem administra lê e resolve; o que sai do ar some', async () => {
    const [ana, bia, chefe] = [await user('Ana'), await user('Bia'), await user('Chefe')];
    await User.updateOne({ _id: chefe.id }, { admin: true });
    const shirt = await ana.shirt();
    const { comment } = (await bia.post(`/shirts/${shirt.id}/comments`).send({ text: 'ofensa' }).expect(201)).body;
    const report = { kind: 'comment', target: comment.id, reason: 'offensive', text: 'Me xingou' };
    await bia.post('/reports').send(report).expect(400); // o próprio
    await ana.post('/reports').send(report).expect(201);
    await ana.post('/reports').send(report).expect(201);
    await ana.post('/reports').send({ ...report, reason: 'nada' }).expect(400);
    await bia.get('/reports').expect(403);
    const { reports } = (await chefe.get('/reports').expect(200)).body;
    expect(reports).toHaveLength(1);
    expect(reports[0]).toMatchObject({ kind: 'comment', excerpt: 'ofensa', text: 'Me xingou', by: { id: ana.id }, about: { id: bia.id } });
    await bia.put(`/reports/${reports[0].id}`).send({ action: 'remove' }).expect(403);
    await chefe.put(`/reports/${reports[0].id}`).send({ action: 'remove' }).expect(204);
    await chefe.put(`/reports/${reports[0].id}`).send({ action: 'keep' }).expect(404);
    expect((await chefe.get('/reports')).body.reports).toEqual([]);
    expect((await ana.get(`/shirts/${shirt.id}`)).body.shirt.commentCount).toBe(0);
  });

  it('camisa vira privada em vez de apagada, e ninguém denuncia o que não pode ver', async () => {
    const [ana, bia, chefe] = [await user('Ana'), await user('Bia'), await user('Chefe')];
    await User.updateOne({ _id: chefe.id }, { admin: true });
    const [open, closed] = [await ana.shirt(), await ana.shirt({ visibility: 'private' })];
    await bia.post('/reports').send({ kind: 'shirt', target: closed.id, reason: 'scam' }).expect(404);
    await bia.post('/reports').send({ kind: 'shirt', target: open.id, reason: 'scam' }).expect(201);
    const { reports } = (await chefe.get('/reports')).body;
    await chefe.put(`/reports/${reports[0].id}`).send({ action: 'remove' }).expect(204);
    await bia.get(`/shirts/${open.id}`).expect(404);
    expect((await ana.get(`/shirts/${open.id}`)).body.shirt.visibility).toBe('private');

    // mensagem: só quem recebeu
    const { message } = (await ana.post(`/messages/${bia.id}`).send({ text: 'golpe' }).expect(201)).body;
    await chefe.post('/reports').send({ kind: 'message', target: message.id, reason: 'scam' }).expect(404);
    await bia.post('/reports').send({ kind: 'message', target: message.id, reason: 'scam' }).expect(201);
  });
});
