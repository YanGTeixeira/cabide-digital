import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { HttpError } from '../lib/errors.js';
import { User, type UserDoc } from '../models/User.js';

declare global {
  namespace Express {
    interface Request {
      /** Preenchido por requireAuth — só leia em rotas autenticadas. Vazio em quem entrou por allowGuest sem login. */
      userId: string;
      /** O dono olhando o próprio museu como outra pessoa veria. Só em leituras. */
      viewAs: 'public' | 'friends' | null;
      /** Quem está olhando: vazio em `viewAs`, pra nada ser tratado como do dono. */
      viewerId: string;
    }
  }
}

function secret(): string {
  const value = process.env.JWT_SECRET;
  if (!value) throw new Error('JWT_SECRET não configurado');
  return value;
}

export const signToken = (user: Pick<UserDoc, '_id' | 'session'>) => jwt.sign({ sub: user._id.toString(), s: user.session ?? 0 }, secret(), { expiresIn: '30d' });

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw new HttpError(401, 'unauthenticated', 'Faça login novamente.');
  const key = secret();
  const expired = new HttpError(401, 'unauthenticated', 'Sessão expirada. Faça login novamente.');
  let claims: { sub: string; s?: number };
  try {
    claims = jwt.verify(token, key, { algorithms: ['HS256'] }) as typeof claims;
  } catch {
    throw expired;
  }
  // conta apagada ou senha trocada: o login antigo não vale mais
  const user = await User.findById(claims.sub, 'session').lean();
  if (!user || (user.session ?? 0) !== (claims.s ?? 0)) throw expired;
  req.userId = claims.sub;
  const as = req.method === 'GET' ? req.get('X-View-As') : undefined;
  req.viewAs = as === 'public' || as === 'friends' ? as : null;
  req.viewerId = req.viewAs ? '' : req.userId;
  next();
}

/** Para o que é público: sem login, segue como visitante. Um login vencido ainda é recusado, pro site saber que acabou. */
export async function allowGuest(req: Request, res: Response, next: NextFunction) {
  if (req.headers.authorization) return requireAuth(req, res, next);
  req.userId = req.viewerId = '';
  req.viewAs = null;
  next();
}

/** Ver é de todo mundo; escrever pede conta. */
export const openToRead = (req: Request, res: Response, next: NextFunction) => (req.method === 'GET' ? allowGuest : requireAuth)(req, res, next);
