import { Router } from 'express';
import { z } from 'zod';
import { Crest, type CrestDoc } from '../models/Crest.js';
import { assertFreshImages, attachImages, discardImages } from '../models/Image.js';
import { User } from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';
import { badRequest, notFound } from '../lib/errors.js';
import { thumbUrl } from '../lib/storage.js';
import { text } from '../lib/text.js';

const MAX = 200;
const toCrest = (c: CrestDoc) => ({
  id: c._id.toString(),
  team: c.team,
  year: c.year,
  decade: c.decade,
  text: c.text,
  source: c.source,
  photo: c.photo,
  thumb: thumbUrl(c.photo),
});

/** Do mais antigo pro mais novo. É história do time, não da coleção: quem entra no museu vê. */
export async function crestsOf(owner: string) {
  if (!(await User.exists({ _id: owner }))) throw notFound('Usuário não encontrado.');
  return (await Crest.find({ owner }).sort({ year: 1, _id: 1 }).lean()).map(toCrest);
}

export const crestsRouter = Router();
crestsRouter.use(requireAuth);

const Body = z.object({
  team: text(80).min(1, 'Informe o time.'),
  year: z.number().int().min(1860, 'Ano inválido.').max(2100, 'Ano inválido.'),
  decade: z.boolean().default(false),
  text: text(600).default(''),
  source: text(200).default(''),
  photo: z.string().min(1, 'Coloque a imagem do escudo.').max(200),
});

crestsRouter.post('/', async (req, res) => {
  const data = Body.parse(req.body);
  if ((await Crest.countDocuments({ owner: req.userId })) >= MAX) throw badRequest(`São no máximo ${MAX} escudos.`);
  await assertFreshImages(req.userId, [data.photo]);
  const crest = await Crest.create({ ...data, owner: req.userId });
  await attachImages([data.photo]);
  res.status(201).json({ crest: toCrest(crest) });
});

crestsRouter.put('/:id', async (req, res) => {
  const data = Body.parse(req.body);
  const crest = await Crest.findOne({ _id: req.params.id, owner: req.userId });
  if (!crest) throw notFound('Escudo não encontrado.');
  const before = crest.photo;
  const added = data.photo !== before ? [data.photo] : [];
  await assertFreshImages(req.userId, added);
  await crest.set(data).save();
  await attachImages(added);
  if (added.length) await discardImages([before]);
  res.json({ crest: toCrest(crest) });
});

crestsRouter.delete('/:id', async (req, res) => {
  const crest = await Crest.findOneAndDelete({ _id: req.params.id, owner: req.userId });
  if (!crest) throw notFound('Escudo não encontrado.');
  await discardImages([crest.photo]);
  res.status(204).end();
});
