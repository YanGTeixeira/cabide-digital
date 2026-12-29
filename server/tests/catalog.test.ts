import { readdir } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { purgeAbandonedImages } from '../src/models/Image.js';
import { Match } from '../src/models/Match.js';
import { setup } from './helpers.js';

const { ctx, user } = setup();
type Person = Awaited<ReturnType<typeof user>>;
const befriend = async (a: Person, b: Person) => {
  await a.put(`/friends/${b.id}`).expect(200);
  await b.put(`/friends/${a.id}`).expect(200);
};
const derby = { home: 'Avaí', away: 'Figueirense', homeScore: 4, awayScore: 0, date: '2012-05-13', competition: 'Catarinense', stadium: 'Ressacada' };

describe('ficha completa', () => {
  it('guarda tudo e devolve ao dono', async () => {
    const ana = await user();
    const [photo, certificate, receipt] = [await ana.image(), await ana.image(), await ana.image()];
    const { match } = (await ana.post('/matches').send(derby).expect(201)).body;
    const ficha = {
      edition: 'original', rarity: 'Lendária', grade: 9, maker: 'Umbro', sponsors: 'Pixbet', player: 'Guga', number: '10',
      autographs: [{ signer: 'Marquinhos Santos', date: '2012-05', place: 'Ressacada', notes: 'Depois do jogo', photo: photo.url, certificate: certificate.url }],
      provenance: { from: 'Um amigo', how: 'Presente', date: '2013', notes: '' },
      paid: 100, worth: 900.5, receipts: [receipt.url],
      privacy: { provenance: 'private', value: 'private', certificates: 'friends' },
    };
    const { id } = await ana.shirt({ ...ficha, matches: [{ match: match.id, relation: 'worn', notes: 'Gol do título' }] });
    const { shirt } = (await ana.get(`/shirts/${id}`).expect(200)).body;
    expect(shirt).toMatchObject(ficha);
    expect(shirt.matches).toEqual([{ match, relation: 'worn', notes: 'Gol do título' }]);
    const [item] = (await ana.get('/shirts')).body.shirts;
    expect(item).toMatchObject({ signers: ['Marquinhos Santos'], matchCount: 1, worth: 900.5, grade: 9 });
    expect(item).not.toHaveProperty('receipts');
    // as fotos da ficha estão em uso: a limpeza não pode levar
    await purgeAbandonedImages(-1000);
    const files = await readdir(ctx.uploads);
    for (const { url } of [photo, certificate, receipt]) expect(files).toContain(url.split('/').pop());
    // tirar a assinatura apaga as fotos dela, e só elas
    await ana.put(`/shirts/${id}`).send({ autographs: [] }).expect(200);
    const left = await readdir(ctx.uploads);
    expect(left).not.toContain(photo.url.split('/').pop());
    expect(left).toContain(receipt.url.split('/').pop());
    await ana.del(`/shirts/${id}`).expect(204);
    expect(await readdir(ctx.uploads)).not.toContain(receipt.url.split('/').pop());
  });

  it('cada parte reservada só aparece pra quem pode', async () => {
    const [ana, amiga, estranha] = [await user(), await user(), await user()];
    await befriend(ana, amiga);
    const [certificate, receipt] = [(await ana.image()).url, (await ana.image()).url];
    const { id } = await ana.shirt({
      autographs: [{ signer: 'Pelé', certificate }],
      provenance: { from: 'Fulano', how: 'Compra', date: '', notes: '' }, paid: 70321.09, worth: 80654.09, receipts: [receipt],
    });
    const seen = async (who: Person) => (await who.get(`/shirts/${id}`).expect(200)).body.shirt;
    // de fábrica, tudo é só do dono
    for (const who of [amiga, estranha]) {
      const raw = JSON.stringify(await seen(who));
      for (const secret of ['Fulano', '70321.09', '80654.09', receipt, certificate]) expect(raw, secret).not.toContain(secret);
      expect((await seen(who)).privacy).toBeNull();
      expect(JSON.stringify((await who.get(`/users/${ana.id}/shirts`)).body)).not.toContain('80654.09');
      expect(JSON.stringify((await who.get('/feed')).body)).not.toContain('80654.09');
    }
    await ana.put(`/shirts/${id}`).send({ privacy: { provenance: 'public', value: 'friends', certificates: 'friends' } }).expect(200);
    expect(await seen(amiga)).toMatchObject({ paid: 70321.09, worth: 80654.09, receipts: [receipt], provenance: { from: 'Fulano' } });
    expect((await seen(amiga)).autographs[0].certificate).toBe(certificate);
    expect(await seen(estranha)).toMatchObject({ paid: null, worth: null, receipts: [], provenance: { from: 'Fulano' } });
    expect((await seen(estranha)).autographs[0].certificate).toBeNull();
    // a camisa fechada vence qualquer parte aberta
    await ana.put(`/shirts/${id}`).send({ visibility: 'private' }).expect(200);
    await amiga.get(`/shirts/${id}`).expect(404);
  });

  it('valida datas, notas, fotos alheias e jogos inexistentes', async () => {
    const [ana, bia] = [await user(), await user()];
    const { id } = await ana.shirt();
    const save = (body: object) => ana.put(`/shirts/${id}`).send(body);
    for (const grade of [0, 11, 7.5]) await save({ grade }).expect(400);
    for (const date of ['2012-13', '2012-02-30', '12/05/2012', '99']) await save({ autographs: [{ signer: 'X', date }] }).expect(400);
    for (const date of ['', '2012', '2012-05', '2012-02-29']) await save({ autographs: [{ signer: 'X', date }] }).expect(200);
    await save({ autographs: [{ signer: ' ' }] }).expect(400);
    await save({ autographs: [{ signer: 'X', photo: (await bia.image()).url }] }).expect(400);
    await save({ receipts: [(await bia.image()).url] }).expect(400);
    await save({ matches: [{ match: 'a'.repeat(24), relation: 'worn' }] }).expect(400);
  });
});

describe('pontos na camisa', () => {
  it('guarda pontos e o traço da assinatura, e solta o traço quando a foto muda', async () => {
    const [ana, bia] = [await user(), await user()];
    const { url: photo } = await ana.image();
    const spot = { side: 'front', x: 12.5, y: 80 };
    const ink = { strokes: [[[1, 2, 0], [3, 4, 16]]], width: 2 };
    const point = { kind: 'patch', title: 'Patch do centenário', text: 'Costurado depois', photo, spot: { side: 'back', x: 0, y: 40 } };
    const { id } = await ana.shirt({ autographs: [{ signer: 'Pelé', spot, ink }, { signer: 'Zico' }], points: [point] });
    const seen = (await bia.get(`/shirts/${id}`).expect(200)).body.shirt;
    expect(seen.points).toEqual([point]);
    expect(seen.autographs[0]).toMatchObject({ spot, ink });
    expect(seen.autographs[1]).toMatchObject({ spot: null, ink: null });
    // traço não pesa nas listas
    expect(JSON.stringify((await ana.get('/shirts')).body)).not.toContain('strokes');
    await bia.put(`/shirts/${id}`).send({ points: [] }).expect(404);
    const swapped = (await ana.put(`/shirts/${id}`).send({ front: (await ana.image()).url }).expect(200)).body.shirt;
    expect(swapped.autographs[0]).toMatchObject({ spot, ink: null });
    for (const bad of [{ ...point, title: '' }, { ...point, spot: null }, { ...point, kind: 'x' }]) await ana.put(`/shirts/${id}`).send({ points: [bad] }).expect(400);
    await ana.put(`/shirts/${id}`).send({ points: [] }).expect(200);
    expect(await readdir(ctx.uploads)).not.toContain(photo.split('/').pop());
  });
});

describe('jogos e jogadores', () => {
  it('o mesmo jogo existe uma vez só, e só quem criou corrige', async () => {
    const [ana, bia] = [await user(), await user()];
    const first = (await ana.post('/matches').send({ ...derby, date: '2010-01-02' }).expect(201)).body.match;
    const second = (await bia.post('/matches').send({ ...derby, home: 'AVAI', date: '2010-01-02' }).expect(200)).body.match;
    expect(second.id).toBe(first.id);
    expect(second.canEdit).toBe(false);
    await bia.put(`/matches/${first.id}`).send({ ...derby, homeScore: 9 }).expect(404);
    await ana.put(`/matches/${first.id}`).send({ ...derby, date: '2010-01-02', homeScore: 2 }).expect(200);
    const other = (await ana.post('/matches').send({ ...derby, date: '2010-01-03' }).expect(201)).body.match;
    await ana.put(`/matches/${other.id}`).send({ ...derby, date: '2010-01-02' }).expect(409);
    // dois pedidos ao mesmo tempo
    const same = { ...derby, date: '2009' };
    const both = await Promise.all([ana.post('/matches').send(same), bia.post('/matches').send(same)]);
    expect(both.map((r) => r.status).every((s) => s < 300)).toBe(true);
    expect(await Match.countDocuments({ date: '2009' })).toBe(1);
  });

  it('valida e busca sem ligar pra acento', async () => {
    const ana = await user();
    for (const bad of [{ away: 'avai' }, { home: '' }, { awayScore: null }, { date: '' }, { homeScore: -1 }])
      await ana.post('/matches').send({ ...derby, ...bad }).expect(400);
    await ana.post('/matches').send({ home: 'Grêmio', away: 'Avaí', date: '2015-08' }).expect(201);
    const search = async (q: string) => (await ana.get(`/matches?q=${encodeURIComponent(q)}`).expect(200)).body.matches.length;
    expect(await search('gremio x avai')).toBe(1);
    expect(await search('Grêmio 2015')).toBe(1);
    expect(await search('gremio 1999')).toBe(0);
    expect(await search('.*')).toBe(0);
  });

  it('as páginas de jogo e jogador respeitam a visibilidade', async () => {
    const [ana, bia] = [await user(), await user()];
    const { match } = (await ana.post('/matches').send({ ...derby, date: '2001' }).expect(201)).body;
    const link = { matches: [{ match: match.id, relation: 'attended' }] };
    const open = await ana.shirt({ ...link, player: 'Evando' });
    await ana.shirt({ ...link, visibility: 'private', autographs: [{ signer: 'evando' }] });
    await ana.shirt({ visibility: 'private', player: 'Segredo' });
    expect((await ana.get(`/matches/${match.id}`)).body.shirts).toHaveLength(2);
    expect((await bia.get(`/matches/${match.id}`)).body.shirts.map((s: any) => s.id)).toEqual([open.id]);
    const mine = (await ana.get('/players/evando').expect(200)).body;
    expect([mine.worn.length, mine.signed.length]).toEqual([1, 1]);
    expect((await bia.get('/players/evando')).body).toMatchObject({ name: 'Evando', signed: [] });
    await bia.get('/players/segredo').expect(404);
    await bia.get('/matches/abc').expect(404);
  });
});
