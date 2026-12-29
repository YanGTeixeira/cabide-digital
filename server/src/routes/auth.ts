import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { User, toOwnUser } from '../models/User.js';
import { deleteAccount } from '../lib/account.js';
import { byUser, clientIp, limiter } from '../lib/limits.js';
import { newRecovery, recoveryHash } from '../lib/recovery.js';
import { requireAuth, signToken } from '../middleware/auth.js';
import { HttpError, notFound } from '../lib/errors.js';

export const authRouter = Router();

/** Compara mesmo sem conta: o tempo da resposta não pode contar quais e-mails existem. */
const NOBODY = bcrypt.hashSync('ninguém', 10);

// bcrypt ignora tudo depois de 72 bytes; melhor recusar do que truncar em silêncio
const password = z
  .string('Informe a senha.')
  .min(8, 'A senha precisa ter pelo menos 8 caracteres.')
  .refine((v) => Buffer.byteLength(v) <= 72, 'A senha é longa demais.');
const email = z.string('Informe o e-mail.').trim().toLowerCase().pipe(z.email('E-mail inválido.'));

const RegisterBody = z.object({
  name: z.string('Informe seu nome.').trim().min(1, 'Informe seu nome.').max(80, 'Nome longo demais.'),
  email,
  password,
});
const LoginBody = z.object({ email, password: z.string('Informe a senha.').min(1, 'Informe a senha.') });

authRouter.post('/register', limiter({ minutes: 60, limit: 20 }), async (req, res) => {
  const body = RegisterBody.parse(req.body);
  const taken = new HttpError(409, 'email_taken', 'Já existe uma conta com esse e-mail.');
  if (await User.exists({ email: body.email })) throw taken;
  const passwordHash = await bcrypt.hash(body.password, 10);
  const recovery = newRecovery();
  const user = await User.create({ name: body.name, email: body.email, passwordHash, recoveryHash: recovery.hash }).catch((err) => {
    throw err?.code === 11000 ? taken : err; // dois cadastros simultâneos
  });
  res.status(201).json({ token: signToken(user), user: toOwnUser(user), recoveryCode: recovery.code });
});

// por endereço e também por conta: trocar de rede não dá mais tentativas na mesma senha
const loginLimits = [
  limiter({ minutes: 15, limit: 20, onlyFailures: true }),
  limiter({ minutes: 15, limit: 10, onlyFailures: true, by: (req) => `${String(req.body?.email).trim().toLowerCase()} ${clientIp(req)}` }),
  limiter({ minutes: 15, limit: 50, onlyFailures: true, by: (req) => String(req.body?.email).trim().toLowerCase() }),
];
authRouter.post('/login', ...loginLimits, async (req, res) => {
  const body = LoginBody.parse(req.body);
  const user = await User.findOne({ email: body.email });
  const matches = await bcrypt.compare(body.password, user?.passwordHash ?? NOBODY);
  if (!user || !matches) {
    throw new HttpError(401, 'bad_credentials', 'E-mail ou senha incorretos.');
  }
  res.json({ token: signToken(user), user: toOwnUser(user) });
});

// só as erradas contam, por endereço e por conta
const recoverLimits = [
  limiter({ minutes: 60, limit: 20, onlyFailures: true }),
  limiter({ minutes: 60, limit: 10, onlyFailures: true, by: (req) => String(req.body?.email).trim().toLowerCase() }),
];
/** Senha nova com o código guardado. Ele vale uma vez: a resposta já traz o próximo. */
authRouter.post('/recover', ...recoverLimits, async (req, res) => {
  const body = z.object({ email, code: z.string('Informe o código.').trim().min(1, 'Informe o código.').max(60), password }).parse(req.body);
  const wrong = new HttpError(401, 'bad_recovery', 'E-mail ou código incorretos.');
  const filter = { email: body.email, recoveryHash: recoveryHash(body.code) };
  if (!(await User.exists(filter))) throw wrong;
  const recovery = newRecovery();
  const user = await User.findOneAndUpdate(
    filter,
    { $set: { passwordHash: await bcrypt.hash(body.password, 10), recoveryHash: recovery.hash }, $inc: { session: 1 } },
    { returnDocument: 'after' }
  );
  if (!user) throw wrong; // usado ao mesmo tempo em outro lugar
  res.json({ token: signToken(user), user: toOwnUser(user), recoveryCode: recovery.code });
});

authRouter.get('/me', requireAuth, async (req, res) => {
  const user = await User.findById(req.userId);
  if (!user) throw notFound('Usuário não encontrado.');
  res.json({ user: toOwnUser(user) });
});

const confirmLimit = limiter({ minutes: 15, limit: 10, onlyFailures: true, by: byUser });
/** Um celular esquecido aberto não basta pra mexer na conta. */
async function confirmed(userId: string, current: string) {
  const user = await User.findById(userId);
  if (!user) throw notFound('Usuário não encontrado.');
  if (!(await bcrypt.compare(current, user.passwordHash))) throw new HttpError(403, 'wrong_password', 'A senha atual não confere.');
  return user;
}
const current = z.string('Informe a senha atual.').min(1, 'Informe a senha atual.');

/** Troca a senha e desconecta os outros aparelhos. */
authRouter.put('/password', requireAuth, confirmLimit, async (req, res) => {
  const body = z.object({ current, password }).parse(req.body);
  const user = await confirmed(req.userId, body.current);
  user.passwordHash = await bcrypt.hash(body.password, 10);
  user.session = (user.session ?? 0) + 1;
  await user.save();
  res.json({ token: signToken(user), user: toOwnUser(user) });
});

/** Um código novo; o anterior para de valer. */
authRouter.post('/recovery', requireAuth, confirmLimit, async (req, res) => {
  const body = z.object({ current }).parse(req.body);
  const user = await confirmed(req.userId, body.current);
  const recovery = newRecovery();
  user.recoveryHash = recovery.hash;
  await user.save();
  res.json({ user: toOwnUser(user), recoveryCode: recovery.code });
});

authRouter.post('/delete-account', requireAuth, confirmLimit, async (req, res) => {
  const body = z.object({ current }).parse(req.body);
  await confirmed(req.userId, body.current);
  await deleteAccount(req.userId);
  res.status(204).end();
});
