/**
 * Cria contas e camisas de demonstração. Uso: npm run seed
 * As senhas são públicas, então o script se recusa a rodar em produção.
 */
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import sharp from 'sharp';
import { connectDB } from '../db.js';
import { storeImage } from '../lib/storage.js';
import { Comment } from '../models/Comment.js';
import { Friendship, pairKey } from '../models/Friendship.js';
import { Image } from '../models/Image.js';
import { Shirt } from '../models/Shirt.js';
import { User } from '../models/User.js';

type Pattern = 'plain' | 'stripes' | 'hoops' | 'sash';
interface Kit {
  name: string;
  team: string;
  year: number;
  base: string;
  detail: string;
  pattern: Pattern;
  number: number;
  details: string;
  status?: 'venda' | 'troca';
  price?: number;
  type?: string;
}

const SHAPE = 'M330 130 L250 160 L90 300 L170 430 L250 370 L250 880 L750 880 L750 370 L830 430 L910 300 L750 160 L670 130 Q500 240 330 130 Z';

function jersey(kit: Kit, side: 'front' | 'back') {
  const fill = {
    plain: '',
    stripes: [290, 410, 530, 650].map((x) => `<rect x="${x}" y="100" width="60" height="800" fill="${kit.detail}"/>`).join(''),
    hoops: [300, 440, 580, 720].map((y) => `<rect x="0" y="${y}" width="1000" height="70" fill="${kit.detail}"/>`).join(''),
    sash: `<path d="M250 200 L330 130 L750 760 L750 880 L690 880 Z" fill="${kit.detail}"/>`,
  }[kit.pattern];
  const number = `<text x="500" y="640" font-family="sans-serif" font-weight="800" font-size="300" text-anchor="middle" fill="#fff" stroke="#222" stroke-width="8">${kit.number}</text>`;
  const crest = `<circle cx="620" cy="350" r="34" fill="#fff" stroke="#222" stroke-width="5"/>`;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000">
    <defs><clipPath id="c"><path d="${SHAPE}"/></clipPath>
    <linearGradient id="g"><stop offset="0" stop-opacity=".3"/><stop offset=".3" stop-opacity="0"/><stop offset=".7" stop-opacity="0"/><stop offset="1" stop-opacity=".3"/></linearGradient></defs>
    <rect width="1000" height="1000" fill="#e4e6e8"/>
    <g clip-path="url(#c)"><rect width="1000" height="1000" fill="${kit.base}"/>${fill}<rect width="1000" height="1000" fill="url(#g)"/></g>
    <path d="M330 130 Q500 240 670 130" fill="none" stroke="${kit.detail}" stroke-width="24"/>
    ${side === 'back' ? number : crest}</svg>`);
}

const COLLECTORS: { name: string; email: string; location: string; bio: string; teams: string; kits: Kit[] }[] = [
  {
    name: 'Marina Costa', email: 'marina@example.com', location: 'Florianópolis, SC', teams: 'Avaí, Seleção Brasileira',
    bio: 'Coleciono desde 2009. Foco em camisas dos anos 90.',
    kits: [
      { name: 'Avaí titular', team: 'Avaí', year: 1998, base: '#1463b5', detail: '#ffffff', pattern: 'stripes', number: 10, details: 'Comprada de um sócio antigo, com o patrocínio intacto.' },
      { name: 'Brasil titular', team: 'Seleção Brasileira', year: 1994, base: '#f4cf2a', detail: '#1b7a43', pattern: 'plain', number: 11, details: 'A do tetra. Usada em todas as Copas desde então.' },
      { name: 'Brasil reserva', team: 'Seleção Brasileira', year: 1988, base: '#2352a8', detail: '#ffffff', pattern: 'plain', number: 7, details: 'Tecido bem fino, sem etiqueta interna.', type: 'Segunda camisa' },
    ],
  },
  {
    name: 'Pedro Almeida', email: 'pedro@example.com', location: 'Rio de Janeiro, RJ', teams: 'Flamengo, Vasco',
    bio: 'Compro, vendo e troco. Aceito propostas por mensagem.',
    kits: [
      { name: 'Flamengo titular', team: 'Flamengo', year: 2009, base: '#b3121d', detail: '#151515', pattern: 'hoops', number: 9, details: 'Ano do hexa. Tamanho G, sem furos.', status: 'venda', price: 480 },
      { name: 'Vasco reserva', team: 'Vasco', year: 2000, base: '#f3f3f0', detail: '#161616', pattern: 'sash', number: 11, details: 'Troco por camisas de times do Sul.', status: 'troca', type: 'Segunda camisa' },
    ],
  },
  {
    name: 'Júlia Ferreira', email: 'julia@example.com', location: 'Porto Alegre, RS', teams: 'Grêmio',
    bio: 'Goleiras e goleiros merecem mais espaço no armário.',
    kits: [
      { name: 'Grêmio titular', team: 'Grêmio', year: 1995, base: '#3f8fd0', detail: '#141414', pattern: 'stripes', number: 16, details: 'Libertadores de 95.' },
      { name: 'Palmeiras titular', team: 'Palmeiras', year: 1999, base: '#0e6b43', detail: '#ffffff', pattern: 'plain', number: 1, details: 'Presente do meu avô.' },
    ],
  },
];

async function upload(owner: mongoose.Types.ObjectId, svg: Buffer) {
  const stored = await storeImage(await sharp(svg).png().toBuffer());
  await Image.create({ url: stored.url, owner, attached: true });
  return stored;
}

async function seed() {
  if (process.env.NODE_ENV === 'production') throw new Error('O seed não roda em produção.');
  await connectDB();
  if (await User.exists({ email: { $in: COLLECTORS.map((c) => c.email) } })) {
    console.log('[seed] As contas de demonstração já existem. Nada foi alterado.');
    return;
  }
  const passwordHash = await bcrypt.hash('cabide123', 10);
  const ids: mongoose.Types.ObjectId[] = [];
  let firstShirt: mongoose.Types.ObjectId | undefined;
  for (const { kits, ...profile } of COLLECTORS) {
    const user = await User.create({ ...profile, passwordHash });
    ids.push(user._id);
    for (const { base, detail, pattern, number, ...fields } of kits) {
      const kit = { base, detail, pattern, number, ...fields };
      const front = await upload(user._id, jersey(kit, 'front'));
      const back = await upload(user._id, jersey(kit, 'back'));
      const shirt = await Shirt.create({ ...fields, size: 'G', condition: 'Usada, bem conservada', owner: user._id, front: front.url, back: back.url, color: base });
      firstShirt ??= shirt._id;
    }
  }
  const [marina, pedro, julia] = ids;
  await Friendship.create({ pair: pairKey(String(marina), String(pedro)), requester: pedro, recipient: marina, accepted: true });
  await Friendship.create({ pair: pairKey(String(marina), String(julia)), requester: julia, recipient: marina });
  await Comment.create({ shirt: firstShirt, author: pedro, text: 'Essa eu procuro há anos. Se um dia for vender, me avisa!' });
  await Shirt.updateOne({ _id: firstShirt }, { commentCount: 1, likedBy: [pedro, julia] });
  console.log(`[seed] Contas criadas (senha cabide123): ${COLLECTORS.map((c) => c.email).join(', ')}`);
}

seed()
  .catch((err) => {
    console.error('[seed] Falhou:', err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
