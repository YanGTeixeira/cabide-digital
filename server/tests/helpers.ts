import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import sharp from 'sharp';
import request from 'supertest';
import { afterAll, beforeAll } from 'vitest';

/** Sobe a API com um Mongo em memória e uma pasta de fotos temporária: nunca toca nos dados reais. */
export function setup() {
  const ctx = {} as { app: any; uploads: string };
  let mongo: MongoMemoryServer;

  beforeAll(async () => {
    ctx.uploads = await mkdtemp(path.join(tmpdir(), 'cabide-test-'));
    process.env.JWT_SECRET = 'segredo-de-teste';
    process.env.UPLOAD_DIR = ctx.uploads;
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());
    await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
    ctx.app = (await import('../src/app.js')).createApp();
    await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  });
  afterAll(async () => {
    await mongoose.disconnect();
    await mongo?.stop();
    await rm(ctx.uploads, { recursive: true, force: true });
  });

  let n = 0;
  async function user(name = 'Pessoa') {
    const res = await request(ctx.app).post('/api/auth/register').send({ name, email: `p${n++}@teste.com`, password: 'segredo-1' }).expect(201);
    const auth = { Authorization: `Bearer ${res.body.token}` };
    const id = res.body.user.id as string;
    const call = (method: 'get' | 'post' | 'put' | 'delete') => (url: string) => request(ctx.app)[method](`/api${url}`).set(auth);
    const api = { get: call('get'), post: call('post'), put: call('put'), del: call('delete') };
    async function image() {
      const png = await sharp({ create: { width: 900, height: 900, channels: 3, background: '#cc2030' } }).png().toBuffer();
      return (await api.post('/images').set('Content-Type', 'image/png').send(png).expect(201)).body as { url: string; thumb: string; color: string };
    }
    async function shirt(extra: Record<string, unknown> = {}) {
      const { url } = await image();
      return (await api.post('/shirts').send({ name: 'Camisa', front: url, ...extra }).expect(201)).body.shirt;
    }
    return { id, ...api, image, shirt };
  }
  return { ctx, user };
}
