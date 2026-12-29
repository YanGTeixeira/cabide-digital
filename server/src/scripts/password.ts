/**
 * Cria uma senha provisória pra quem esqueceu a sua, enquanto o site não manda e-mails.
 * Uso: npm run password -- email@da.conta
 * Entregue a senha só pra dona da conta, por um canal em que você tenha certeza de quem é.
 */
import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { connectDB } from '../db.js';
import { User } from '../models/User.js';

async function run() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email) throw new Error('Uso: npm run password -- email@da.conta');
  await connectDB();
  const password = randomBytes(9).toString('base64url');
  const { matchedCount } = await User.updateOne({ email }, { $set: { passwordHash: await bcrypt.hash(password, 10) }, $inc: { session: 1 } });
  if (!matchedCount) throw new Error('Não existe conta com esse e-mail.');
  console.log(`Senha provisória: ${password}\nPeça para trocar em Editar perfil.`);
}

run()
  .catch((err) => {
    console.error('[senha]', err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
