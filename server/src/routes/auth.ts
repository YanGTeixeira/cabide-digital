import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { User, toOwnUser } from '../models/User.js';
import { requireAuth, signToken } from '../middleware/auth.js';
import { HttpError, notFound } from '../lib/errors.js';

export const authRouter = Router();

const limiter = (limit: number, skipSuccessfulRequests: boolean) =>
  rateLimit({
    windowMs: 15 * 60_000,
    limit,
    skipSuccessfulRequests,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Muitas tentativas. Aguarde 15 minutos.', code: 'rate_limited' },
  });

// bcrypt ignora tudo depois de 72 bytes; melhor recusar do que truncar em silêncio
const password = z
  .string('Informe a senha.')
  .min(6, 'A senha precisa ter pelo menos 6 caracteres.')
  .refine((v) => Buffer.byteLength(v) <= 72, 'A senha é longa demais.');
const email = z.string('Informe o e-mail.').trim().toLowerCase().pipe(z.email('E-mail inválido.'));

const RegisterBody = z.object({
  name: z.string('Informe seu nome.').trim().min(1, 'Informe seu nome.').max(80, 'Nome longo demais.'),
  email,
  password,
});
const LoginBody = z.object({ email, password: z.string('Informe a senha.').min(1, 'Informe a senha.') });

authRouter.post('/register', limiter(20, false), async (req, res) => {
  const body = RegisterBody.parse(req.body);
  const taken = new HttpError(409, 'email_taken', 'Já existe uma conta com esse e-mail.');
  if (await User.exists({ email: body.email })) throw taken;
  const passwordHash = await bcrypt.hash(body.password, 10);
  const user = await User.create({ name: body.name, email: body.email, passwordHash }).catch((err) => {
    throw err?.code === 11000 ? taken : err; // dois cadastros simultâneos
  });
  res.status(201).json({ token: signToken(user._id.toString()), user: toOwnUser(user) });
});

authRouter.post('/login', limiter(10, true), async (req, res) => {
  const body = LoginBody.parse(req.body);
  const user = await User.findOne({ email: body.email });
  if (!user || !(await bcrypt.compare(body.password, user.passwordHash))) {
    throw new HttpError(401, 'bad_credentials', 'E-mail ou senha incorretos.');
  }
  res.json({ token: signToken(user._id.toString()), user: toOwnUser(user) });
});

authRouter.get('/me', requireAuth, async (req, res) => {
  const user = await User.findById(req.userId);
  if (!user) throw notFound('Usuário não encontrado.');
  res.json({ user: toOwnUser(user) });
});
