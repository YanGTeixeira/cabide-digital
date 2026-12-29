import { describe, expect, it } from 'vitest';
import { Image } from '../src/models/Image.js';
import { Post } from '../src/models/Post.js';
import { setup } from './helpers.js';

const { user } = setup();
const befriend = async (a: any, b: any) => {
  await a.put(`/friends/${b.id}`).expect(200);
  await b.put(`/friends/${a.id}`).expect(200);
};
const feed = async (who: any, query = '') => (await who.get(`/feed${query}`).expect(200)).body.posts as any[];

describe('publicações', () => {
  it('só amigos vale para ler, curtir, comentar e avisar', async () => {
    const [ana, bia, caio] = [await user('Ana'), await user('Bia'), await user('Caio')];
    await befriend(ana, bia);
    const { url } = await ana.image();
    const { post } = (await ana.post('/posts').send({ text: 'Achei no brechó', photos: [url], visibility: 'friends' }).expect(201)).body;
    expect(post).toMatchObject({ isMine: true, visibility: 'friends', photos: [{ url }] });

    expect((await feed(bia)).map((p) => p.id)).toContain(post.id);
    expect((await feed(caio)).map((p) => p.id)).not.toContain(post.id);
    expect((await caio.get(`/users/${ana.id}/posts`)).body.posts).toEqual([]);
    await caio.get(`/posts/${post.id}`).expect(404);
    await caio.put(`/posts/${post.id}/like`).send({ liked: true }).expect(404);
    await caio.post(`/posts/${post.id}/comments`).send({ text: 'oi' }).expect(404);

    await bia.put(`/posts/${post.id}/like`).send({ liked: true }).expect(200);
    await bia.post(`/posts/${post.id}/comments`).send({ text: 'linda' }).expect(201);
    expect((await ana.get(`/posts/${post.id}`)).body.post).toMatchObject({ likeCount: 1, commentCount: 1 });
    const { notices } = (await ana.get('/notices')).body;
    expect(notices.map((n: any) => [n.kind, n.post?.id])).toEqual(expect.arrayContaining([['like', post.id], ['comment', post.id]]));

    // só quem publicou apaga, e a foto vai junto
    await bia.del(`/posts/${post.id}`).expect(404);
    await ana.del(`/posts/${post.id}`).expect(204);
    expect(await Image.countDocuments({ url })).toBe(0);
    expect((await ana.get('/notices')).body.notices.filter((n: any) => n.post)).toEqual([]);
  });

  it('recusa vazia, foto de outra pessoa e camisa de outra pessoa', async () => {
    const [ana, bia] = [await user(), await user()];
    const { url } = await bia.image();
    const { id } = await bia.shirt();
    await ana.post('/posts').send({ text: '  ' }).expect(400);
    await ana.post('/posts').send({ photos: [url] }).expect(400);
    await ana.post('/posts').send({ text: 'oi', shirt: id }).expect(400);
    await ana.post('/posts').send({ text: 'oi', visibility: 'private' }).expect(400);
  });

  it('camisa reservada não vaza pela publicação', async () => {
    const [ana, bia] = [await user(), await user()];
    const { id } = await ana.shirt({ visibility: 'private' });
    const { post } = (await ana.post('/posts').send({ text: 'olha', shirt: id }).expect(201)).body;
    expect(post.shirt.id).toBe(id);
    expect((await bia.get(`/posts/${post.id}`)).body.post.shirt).toBeNull();
  });
});

describe('feed da comunidade', () => {
  it('mistura tudo, pagina sem perder nada e respeita a lista de procuradas', async () => {
    const [ana, bia, caio] = [await user(), await user(), await user()];
    await befriend(ana, bia);
    const shirt = await ana.shirt({ team: 'Avaí' });
    const secret = await ana.shirt({ visibility: 'private' });
    const room = (await ana.post('/rooms').send({ name: 'Sala', items: [{ shirt: shirt.id, text: '' }] }).expect(201)).body;
    const hidden = (await ana.post('/rooms').send({ name: 'Vazia para visitas', items: [{ shirt: secret.id, text: '' }] }).expect(201)).body;
    const wish = (await ana.post('/wishes').send({ team: 'Avaí', type: 'Titular', maxPrice: 300 }).expect(201)).body.wish;
    const posts = await Post.insertMany(Array.from({ length: 45 }, (_, i) => ({ owner: ana.id, text: `p${i}` })));

    const all = async (who: any) => {
      const seen: any[] = [];
      let cursor: string | null = '';
      while (cursor !== null) {
        const { body }: any = await who.get(`/feed${cursor && `?cursor=${cursor}`}`).expect(200);
        seen.push(...body.posts.filter((p: any) => p.owner.id === ana.id));
        cursor = body.nextCursor;
      }
      return seen;
    };
    const seen = await all(caio);
    expect(seen.map((p) => p.id).sort()).toEqual([shirt.id, room.id, wish.id, ...posts.map((p) => String(p._id))].sort());
    expect(seen.map((p) => p.id)).not.toContain(hidden.id);
    expect(seen.find((p) => p.kind === 'wish').maxPrice).toBeNull();

    await ana.put('/wishes/visibility').send({ visibility: 'friends' }).expect(200);
    expect((await feed(caio, '?filter=wishes')).map((p) => p.id)).not.toContain(wish.id);
    expect((await feed(bia, '?filter=wishes')).map((p) => p.id)).toEqual([wish.id]);
    expect((await feed(bia, '?filter=friends')).every((p) => p.owner.id === ana.id)).toBe(true);
  });

  it('sugere quem coleciona os mesmos times, menos quem já é amigo', async () => {
    const [ana, bia, caio, davi] = [await user(), await user('Bia'), await user('Caio'), await user('Davi')];
    await ana.shirt({ team: 'Figueirense' });
    await bia.shirt({ team: 'figueirense' });
    await caio.shirt({ team: 'Figueirense', visibility: 'private' });
    await davi.shirt({ team: 'Figueirense' });
    await ana.put(`/friends/${davi.id}`).expect(200);
    const { people } = (await ana.get('/users/suggestions').expect(200)).body;
    expect(people[0]).toMatchObject({ id: bia.id, count: 1, team: 'figueirense' });
    expect(people.map((p: any) => p.id)).not.toContain(caio.id);
    expect(people.map((p: any) => p.id)).not.toContain(davi.id);
  });
});

describe('fotos na conversa', () => {
  it('manda só a foto, mostra quando foi lida e não aceita foto alheia', async () => {
    const [ana, bia] = [await user(), await user()];
    const { url } = await ana.image();
    await bia.post(`/messages/${ana.id}`).send({ photo: url }).expect(400);
    await ana.post(`/messages/${bia.id}`).send({}).expect(400);
    await ana.post(`/messages/${bia.id}`).send({ photo: url }).expect(201);
    expect((await ana.get(`/messages/${bia.id}`)).body.messages[0]).toMatchObject({ text: '', photo: { url }, read: false });
    expect((await bia.get('/messages/conversations')).body.conversations[0]).toMatchObject({ lastMessageIsPhoto: true, unreadCount: 1 });
    await bia.get(`/messages/${ana.id}`).expect(200);
    expect((await ana.get(`/messages/${bia.id}`)).body.messages[0].read).toBe(true);
  });
});

describe('apagar a conta', () => {
  it('leva publicações, comentários e fotos das conversas', async () => {
    const [ana, bia] = [await user(), await user()];
    const [mine, sent] = [await ana.image(), await bia.image()];
    await ana.post('/posts').send({ photos: [mine.url] }).expect(201);
    await bia.post(`/messages/${ana.id}`).send({ photo: sent.url }).expect(201);
    const { post } = (await bia.post('/posts').send({ text: 'oi' }).expect(201)).body;
    await ana.post(`/posts/${post.id}/comments`).send({ text: 'opa' }).expect(201);
    await ana.put(`/posts/${post.id}/like`).send({ liked: true }).expect(200);
    await ana.post('/auth/delete-account').send({ current: 'segredo-1' }).expect(204);
    expect(await Post.countDocuments({ owner: ana.id })).toBe(0);
    expect(await Image.countDocuments({ url: { $in: [mine.url, sent.url] } })).toBe(0);
    expect((await bia.get(`/posts/${post.id}`)).body.post).toMatchObject({ likeCount: 0, commentCount: 0 });
  });
});
