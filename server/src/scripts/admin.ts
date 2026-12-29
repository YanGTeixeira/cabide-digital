/**
 * Diz quem administra o site: aprova o que as pessoas propõem para a história dos times.
 * Uso: npm run admin -- email@da.conta [tirar]
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from '../db.js';
import { User } from '../models/User.js';

async function run() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email) throw new Error('Uso: npm run admin -- email@da.conta [tirar]');
  await connectDB();
  const admin = process.argv[3] !== 'tirar';
  const { matchedCount } = await User.updateOne({ email }, { $set: { admin } });
  if (!matchedCount) throw new Error('Não existe conta com esse e-mail.');
  console.log(admin ? 'Essa conta agora administra o site.' : 'Essa conta não administra mais o site.');
}

run()
  .catch((err) => {
    console.error('[admin]', err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
