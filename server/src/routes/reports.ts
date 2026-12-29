import { Router, type NextFunction, type Request, type Response } from 'express';
import type { Types } from 'mongoose';
import { z } from 'zod';
import { Comment } from '../models/Comment.js';
import { discardImages } from '../models/Image.js';
import { Message } from '../models/Message.js';
import { Post } from '../models/Post.js';
import { REPORT_KIND, REPORT_REASON, Report, type ReportDoc } from '../models/Report.js';
import { Room } from '../models/Room.js';
import { Shirt, visibleTo } from '../models/Shirt.js';
import { User, toPerson } from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';
import { HttpError, badRequest, notFound } from '../lib/errors.js';
import { byUser, limiter } from '../lib/limits.js';
import { removePosts } from '../lib/posts.js';
import { thumbUrl } from '../lib/storage.js';
import { text } from '../lib/text.js';

export const reportsRouter = Router();
reportsRouter.use(requireAuth);

type Found = { about: Types.ObjectId; excerpt: string; photo: string | null } | null;
/** O que foi denunciado, só se quem denuncia pode mesmo ver. */
async function find(kind: ReportDoc['kind'], id: string, req: Request): Promise<Found> {
  const seen = async () => ({ $and: [{ _id: id }, await visibleTo(req)] });
  switch (kind) {
    case 'person': {
      const u = await User.findById(id, 'name bio avatar').lean();
      return u && { about: u._id, excerpt: [u.name, u.bio].filter(Boolean).join('\n'), photo: u.avatar };
    }
    case 'shirt': {
      const s = await Shirt.findOne(await seen(), 'owner name details front').lean();
      return s && { about: s.owner, excerpt: [s.name, s.details].filter(Boolean).join('\n'), photo: s.front };
    }
    case 'room': {
      const r = await Room.findOne(await seen(), 'owner name text').lean();
      return r && { about: r.owner, excerpt: [r.name, r.text].filter(Boolean).join('\n'), photo: null };
    }
    case 'post': {
      const p = await Post.findOne(await seen(), 'owner text photos').lean();
      return p && { about: p.owner, excerpt: p.text, photo: p.photos[0] ?? null };
    }
    case 'comment': {
      const c = await Comment.findById(id).lean();
      if (!c) return null;
      const on = { $and: [{ _id: c.shirt ?? c.post }, await visibleTo(req)] };
      const open = c.shirt ? await Shirt.exists(on) : await Post.exists(on);
      return open && { about: c.author, excerpt: c.text, photo: null };
    }
    case 'message': {
      const m = await Message.findOne({ _id: id, to: req.userId }).lean();
      return m && { about: m.from, excerpt: m.text, photo: m.photo };
    }
  }
}

const Body = z.object({
  kind: z.enum(REPORT_KIND),
  target: z.string().regex(/^[0-9a-f]{24}$/i, 'Denúncia inválida.'),
  reason: z.enum(REPORT_REASON),
  text: text(1000).default(''),
});

reportsRouter.post('/', limiter({ minutes: 60, limit: 30, by: byUser }), async (req, res) => {
  const { kind, target, reason, text } = Body.parse(req.body);
  const found = await find(kind, target, req);
  if (!found) throw notFound();
  if (String(found.about) === req.userId) throw badRequest('Isso é seu: você mesmo pode mudar ou apagar.');
  const key = [req.userId, kind, target].join(':');
  // denunciar de novo reabre, com o que a pessoa contou agora
  await Report.updateOne({ key }, { $set: { reason, text, ...found, open: true }, $setOnInsert: { by: req.userId, kind, target } }, { upsert: true });
  res.status(201).json({ ok: true });
});

/** Daqui para baixo, só quem administra. */
reportsRouter.use(async (req: Request, _res: Response, next: NextFunction) => {
  if (!(await User.exists({ _id: req.userId, admin: true }))) throw new HttpError(403, 'forbidden', 'Só quem administra o site pode fazer isso.');
  next();
});

reportsRouter.get('/', async (_req, res) => {
  const rows = await Report.find({ open: true }).sort({ _id: 1 }).limit(200).populate('by about', 'name avatar').lean();
  res.json({
    reports: rows.map((r) => ({
      id: String(r._id), kind: r.kind, target: String(r.target), reason: r.reason, text: r.text, excerpt: r.excerpt, thumb: thumbUrl(r.photo),
      by: toPerson(r.by), about: toPerson(r.about), createdAt: r.createdAt.getTime(),
    })),
  });
});

/** Tira do ar: texto e publicação são apagados; camisa e sala só ficam privadas, porque são da coleção da pessoa. */
async function takeDown({ kind, target }: Pick<ReportDoc, 'kind' | 'target'>) {
  if (kind === 'shirt') await Shirt.updateOne({ _id: target }, { visibility: 'private' });
  if (kind === 'room') await Room.updateOne({ _id: target }, { visibility: 'private' });
  if (kind === 'post') {
    const post = await Post.findById(target, 'owner').lean();
    if (post) await removePosts({ _id: post._id, owner: String(post.owner) });
  }
  if (kind === 'comment') {
    const c = await Comment.findOneAndDelete({ _id: target });
    if (c?.shirt) await Shirt.updateOne({ _id: c.shirt }, { $inc: { commentCount: -1 } });
    if (c?.post) await Post.updateOne({ _id: c.post }, { $inc: { commentCount: -1 } });
  }
  if (kind === 'message') {
    const m = await Message.findOneAndDelete({ _id: target });
    if (m?.photo) await discardImages([m.photo]);
  }
}

reportsRouter.put('/:id', async (req, res) => {
  const { action } = z.object({ action: z.enum(['keep', 'remove']) }).parse(req.body);
  const report = await Report.findOne({ _id: req.params.id, open: true }).lean();
  if (!report) throw notFound('Essa denúncia já foi resolvida.');
  if (action === 'remove') {
    if (report.kind === 'person') throw badRequest('Uma pessoa não sai do ar por aqui.');
    await takeDown(report);
  }
  // várias pessoas podem ter denunciado a mesma coisa
  await Report.updateMany({ kind: report.kind, target: report.target }, { open: false });
  res.status(204).end();
});
