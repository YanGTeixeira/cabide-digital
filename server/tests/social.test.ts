import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { Message } from '../src/models/Message.js';
import { setup } from './helpers.js';

const { ctx, user } = setup();

describe('visibilidade', () => {
  it('pública, só amigos e privada valem em todas as rotas', async () => {
    const [ana, bia, caio] = [await user(), await user(), await user()];
    const publica = await ana.shirt({ visibility: 'public' });
    const amigos = await ana.shirt({ visibility: 'friends' });
    const privada = await ana.shirt({ visibility: 'private' });

    // pedido pendente ainda não dá acesso
    expect((await bia.put(`/friends/${ana.id}`)).body.relationship).toBe('outgoing');
    await bia.get(`/shirts/${amigos.id}`).expect(404);
    expect((await ana.put(`/friends/${bia.id}`)).body.relationship).toBe('friends');

    const sees = async (who: typeof ana) => {
      const ids = async (url: string, key: string) => (await who.get(url).expect(200)).body[key].map((s: any) => s.id);
      const feed = await ids('/feed', 'posts');
      expect((await ids(`/users/${ana.id}/shirts`, 'shirts')).sort()).toEqual([...feed].sort());
      return feed;
    };
    expect(await sees(ana)).toEqual([privada.id, amigos.id, publica.id]);
    expect(await sees(bia)).toEqual([amigos.id, publica.id]);
    expect(await sees(caio)).toEqual([publica.id]);

    await caio.get(`/shirts/${amigos.id}/comments`).expect(404);
    await caio.post(`/shirts/${amigos.id}/comments`).send({ text: 'oi' }).expect(404);
    await caio.put(`/shirts/${amigos.id}/like`).send({ liked: true }).expect(404);
    await bia.get(`/shirts/${privada.id}`).expect(404);

    await ana.del(`/friends/${bia.id}`).expect(200);
    await bia.get(`/shirts/${amigos.id}`).expect(404);
  });
});

describe('feed', () => {
  it('pagina sem repetir nem pular, mesmo com posts simultâneos', async () => {
    const ana = await user();
    const { url } = await ana.image();
    const created = await Promise.all(
      Array.from({ length: 23 }, (_, i) => ana.post('/shirts').send({ name: `C${i}`, front: url, status: 'troca' }))
    );
    const seen: string[] = [];
    let cursor: string | null = '';
    while (cursor !== null) {
      const { body }: any = await ana.get(`/feed?filter=troca${cursor && `&cursor=${cursor}`}`).expect(200);
      seen.push(...body.posts.map((p: any) => p.id));
      cursor = body.nextCursor;
    }
    expect(new Set(seen).size).toBe(seen.length);
    expect(seen.sort()).toEqual(created.map((r) => r.body.shirt.id).sort());
  });

  it('curtir duas vezes conta uma', async () => {
    const [ana, bia] = [await user(), await user()];
    const { id } = await ana.shirt();
    await Promise.all([1, 2, 3].map(() => bia.put(`/shirts/${id}/like`).send({ liked: true }).expect(200)));
    expect((await ana.get(`/shirts/${id}`)).body.shirt.likeCount).toBe(1);
  });
});

describe('comentários', () => {
  it('autor e dono da camisa apagam; terceiros não', async () => {
    const [ana, bia, caio] = [await user(), await user(), await user()];
    const { id } = await ana.shirt();
    const write = async () => (await bia.post(`/shirts/${id}/comments`).send({ text: 'linda' }).expect(201)).body.comment.id;
    const [a, b] = [await write(), await write()];
    await caio.del(`/shirts/${id}/comments/${a}`).expect(404);
    await bia.del(`/shirts/${id}/comments/${a}`).expect(204);
    await ana.del(`/shirts/${id}/comments/${b}`).expect(204);
    expect((await ana.get(`/shirts/${id}`)).body.shirt.commentCount).toBe(0);
  });
});

describe('mensagens', () => {
  it('mostra as mais novas em conversas longas e pagina pra trás', async () => {
    const [ana, bia] = [await user(), await user()];
    await Message.insertMany(Array.from({ length: 320 }, (_, i) => ({ from: ana.id, to: bia.id, text: `m${i}` })));
    expect((await bia.get('/messages/unread-count')).body.count).toBe(320);
    const { body } = await bia.get(`/messages/${ana.id}`).expect(200);
    expect(body.messages.at(-1).text).toBe('m319');
    expect(body.hasMore).toBe(true);
    const older = await bia.get(`/messages/${ana.id}?before=${body.messages[0].id}`).expect(200);
    expect(older.body.messages.at(-1).text).toBe('m269');
    expect((await bia.get('/messages/unread-count')).body.count).toBe(0);
    expect((await ana.get('/messages/conversations')).body.conversations[0]).toMatchObject({ user: { id: bia.id }, lastMessageText: 'm319' });
  });
});

describe('login', () => {
  it('não expõe o e-mail no perfil público e limita tentativas', async () => {
    const [ana, bia] = [await user('Ana Souza'), await user()];
    expect((await bia.get(`/users/${ana.id}`)).body.user).not.toHaveProperty('email');
    expect((await bia.get('/users?q=ana s')).body.users[0].name).toBe('Ana Souza');
    expect((await bia.get('/users?q=.*')).body.users).toEqual([]);
    const attempt = () => request(ctx.app).post('/api/auth/login').send({ email: 'x@teste.com', password: 'errada1' });
    for (let i = 0; i < 10; i++) await attempt().expect(401);
    await attempt().expect(429);
  });
});
