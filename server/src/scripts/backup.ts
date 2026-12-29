/**
 * Guarda tudo num arquivo só: banco, fotos, modelos 3D e as marcações das golas.
 *
 *   npm run backup                     grava em server/backups/
 *   npm run backup -- /pasta/destino   grava em outro lugar (HD externo, pasta do Drive)
 *   npm run restore -- arquivo.tar.gz  devolve tudo num sistema vazio
 *
 * O arquivo tem dados pessoais (e-mails, senhas embaralhadas e mensagens): guarde em lugar privado.
 * O .env fica de fora de propósito.
 */
import 'dotenv/config';
import { execFile } from 'node:child_process';
import { createReadStream, createWriteStream, existsSync } from 'node:fs';
import { chmod, cp, mkdir, mkdtemp, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { once } from 'node:events';
import { promisify } from 'node:util';
import mongoose from 'mongoose';
import { connectDB } from '../db.js';
import { toolsDir } from '../lib/model3d.js';
import { uploadDir } from '../lib/storage.js';

const run = promisify(execFile);
const { EJSON } = mongoose.mongo.BSON;
const FORMAT = 1;
const folders = () => ({ fotos: uploadDir(), golas: path.join(toolsDir(), 'trabalho') });

interface Summary {
  format: number;
  createdAt: string;
  documents: Record<string, number>;
  files: Record<string, number>;
}

async function countFiles(dir: string) {
  if (!existsSync(dir)) return 0;
  return (await readdir(dir, { recursive: true, withFileTypes: true })).filter((f) => f.isFile()).length;
}

async function backup(target: string) {
  await connectDB();
  await mkdir(target, { recursive: true });
  const stage = await mkdtemp(path.join(tmpdir(), 'cabide-backup-'));
  try {
    const db = mongoose.connection.db!;
    const summary: Summary = { format: FORMAT, createdAt: new Date().toISOString(), documents: {}, files: {} };
    await mkdir(path.join(stage, 'banco'));
    for (const { name } of await db.listCollections({}, { nameOnly: true }).toArray()) {
      if (name.startsWith('system.')) continue;
      const out = createWriteStream(path.join(stage, 'banco', `${name}.jsonl`), { mode: 0o600 });
      let count = 0;
      for await (const doc of db.collection(name).find()) {
        // relaxed: false preserva os tipos exatos (datas, ids, inteiros)
        if (!out.write(EJSON.stringify(doc, { relaxed: false }) + '\n')) await once(out, 'drain');
        count++;
      }
      out.end();
      await once(out, 'finish');
      summary.documents[name] = count;
    }
    // depois do banco: uma foto a mais não atrapalha, uma a menos sim
    for (const [name, dir] of Object.entries(folders())) {
      if (existsSync(dir)) await cp(dir, path.join(stage, name), { recursive: true });
      summary.files[name] = await countFiles(path.join(stage, name));
    }
    await writeFile(path.join(stage, 'resumo.json'), JSON.stringify(summary, null, 2));

    const file = path.join(target, `cabide-${summary.createdAt.slice(0, 19).replace(/[:T]/g, '-')}.tar.gz`);
    // só ganha o nome final quando está inteiro
    await run('tar', ['-czf', `${file}.parcial`, '-C', stage, '.']);
    await run('tar', ['-tzf', `${file}.parcial`], { maxBuffer: 1 << 28 });
    await chmod(`${file}.parcial`, 0o600).catch(() => {}); // discos do Windows não têm permissões
    await rename(`${file}.parcial`, file);
    console.log(`[backup] ${file} (${((await stat(file)).size / 1e6).toFixed(0)} MB)`);
    console.log('[backup] Documentos:', summary.documents, 'Arquivos:', summary.files);
  } finally {
    await rm(stage, { recursive: true, force: true });
  }
}

async function restore(file: string) {
  await connectDB();
  const db = mongoose.connection.db!;
  // nunca por cima do que existe: quem quer voltar atrás esvazia ou aponta pra outro banco
  for (const { name } of await db.listCollections({}, { nameOnly: true }).toArray())
    if (await db.collection(name).findOne()) throw new Error(`O banco de destino já tem dados (${name}). Use um banco vazio em MONGODB_URI.`);
  for (const dir of Object.values(folders()))
    if (await countFiles(dir)) throw new Error(`A pasta ${dir} já tem arquivos. Mova-a antes de restaurar.`);

  const stage = await mkdtemp(path.join(tmpdir(), 'cabide-restore-'));
  try {
    await run('tar', ['-xzf', path.resolve(file), '-C', stage]);
    const summary: Summary = JSON.parse(await readFile(path.join(stage, 'resumo.json'), 'utf8'));
    if (summary.format !== FORMAT) throw new Error(`Formato de backup desconhecido: ${summary.format}.`);
    for (const [name, dir] of Object.entries(folders()))
      if (existsSync(path.join(stage, name))) await cp(path.join(stage, name), dir, { recursive: true });
    for (const [name, expected] of Object.entries(summary.documents)) {
      let batch: any[] = [];
      const flush = async () => {
        if (batch.length) await db.collection(name).insertMany(batch);
        batch = [];
      };
      for await (const line of createInterface({ input: createReadStream(path.join(stage, 'banco', `${name}.jsonl`)), crlfDelay: Infinity })) {
        if (line) batch.push(EJSON.parse(line, { relaxed: false }));
        if (batch.length >= 500) await flush();
      }
      await flush();
      const got = await db.collection(name).countDocuments();
      if (got !== expected) throw new Error(`${name}: esperava ${expected} documentos, vieram ${got}.`);
    }
    for (const [name, dir] of Object.entries(folders()))
      if ((await countFiles(dir)) !== summary.files[name]) throw new Error(`Faltaram arquivos em ${dir}.`);
    console.log(`[restore] Backup de ${summary.createdAt} restaurado.`, summary.documents, summary.files);
  } finally {
    await rm(stage, { recursive: true, force: true });
  }
}

const [command, argument] = process.argv.slice(2);
(command === 'restore' ? (argument ? restore(argument) : Promise.reject(new Error('Diga qual arquivo: npm run restore -- arquivo.tar.gz'))) : backup(path.resolve(argument ?? 'backups')))
  .catch((err) => {
    console.error(`[${command}] Falhou:`, err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
