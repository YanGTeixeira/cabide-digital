import request from 'supertest';
import { expect, it } from 'vitest';
import { Friendship, pairKey } from '../src/models/Friendship.js';
import { setup } from './helpers.js';

const { ctx, user } = setup();

it('sem login dá para ver tudo que é público, e nada além disso', async () => {
  const ana = await user('Ana');
  const bia = await user('Bia');
  await Friendship.create({ pair: pairKey(ana.id, bia.id), requester: ana.id, recipient: bia.id, accepted: true });
  await ana.put('/profile').send({ age: '41', bio: 'Coleciono' }).expect(200);
  const base = { team: 'Avaí', year: 1988, sponsors: 'Casas da Água', autographs: [{ signer: 'Fulano' }] };
  const open = await ana.shirt({ ...base, name: 'Aberta' });
  const closed = [await ana.shirt({ ...base, name: 'SEGREDO um', visibility: 'friends' }), await ana.shirt({ ...base, name: 'SEGREDO dois', visibility: 'private' })];
  const items = [open, ...closed].map((s) => ({ shirt: s.id }));
  const room = (await ana.post('/rooms').send({ name: 'Sala', items }).expect(201)).body.id;
  await ana.post('/rooms').send({ name: 'SEGREDO sala', items, visibility: 'friends' }).expect(201);
  const post = (await ana.post('/posts').send({ text: 'Oi' }).expect(201)).body.post;
  const hidden = (await ana.post('/posts').send({ text: 'SEGREDO texto', visibility: 'friends' }).expect(201)).body.post;
  await bia.post(`/shirts/${open.id}/comments`).send({ text: 'Linda' }).expect(201);
  const { match } = (await ana.post('/matches').send({ home: 'Avaí', away: 'Blumenau', date: '1988-07-17' }).expect(201)).body;
  await ana.put(`/shirts/${closed[0].id}`).send({ matches: [{ match: match.id, relation: 'worn', notes: 'SEGREDO nota' }] }).expect(200);

  const get = (url: string) => request(ctx.app).get(`/api${url}`);
  const pages = [
    '/feed', '/feed?filter=friends', '/feed?filter=wishes', '/teams', '/teams/avai', '/players/fulano', '/matches?q=avai', `/matches/${match.id}`, '/history/crests?times=avai',
    `/posts/${post.id}`, `/posts/${post.id}/comments`, `/shirts/${open.id}`, `/shirts/${open.id}/comments`, `/rooms/${room}`, '/users/suggestions',
    `/users/${ana.id}`, ...['shirts', 'rooms', 'posts', 'sponsors', 'sponsors/casas-da-agua', 'wishes'].map((p) => `/users/${ana.id}/${p}`),
  ];
  for (const url of pages) {
    const { text } = await get(url).expect(200);
    expect(text, url).not.toContain('SEGREDO');
    expect(text, url).not.toMatch(/@teste|"isMine":true|"canEdit":true|"canDelete":true|"likedByMe":true/);
  }
  expect((await get('/teams/avai')).body.shirts).toHaveLength(1);
  expect((await get(`/users/${ana.id}`)).body).toMatchObject({ user: { bio: 'Coleciono', age: '' }, relationship: 'none', blocked: false, counts: { posts: 1 } });
  expect((await bia.get(`/users/${ana.id}`)).body.user.age).toBe('41');
  await get(`/posts/${hidden.id}`).expect(404);
  await get(`/posts/${hidden.id}/comments`).expect(404);
  await get(`/shirts/${closed[0].id}/comments`).expect(404);

  // o que é da pessoa, e tudo que escreve, continua pedindo conta
  for (const url of ['/shirts', '/friends', '/messages/conversations', '/notices', '/deals', '/blocks', '/reports', '/wishes/matches', '/history/proposals', '/users?q=ana', '/auth/me']) await get(url).expect(401);
  const send = (method: 'post' | 'put' | 'delete', url: string) => request(ctx.app)[method](`/api${url}`).send({ text: 'x', liked: true });
  await send('post', '/matches').expect(401);
  await send('post', `/matches/${match.id}/sheet`).expect(401);
  await send('post', '/history').expect(401);
  await send('post', '/posts').expect(401);
  await send('put', `/posts/${post.id}/like`).expect(401);
  await send('delete', `/posts/${post.id}`).expect(401);
  await send('post', `/shirts/${open.id}/comments`).expect(401);
});
