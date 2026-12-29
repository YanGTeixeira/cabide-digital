import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { HttpError } from '../lib/errors.js';

declare global {
  namespace Express {
    interface Request {
      /** Preenchido por requireAuth — só leia em rotas autenticadas. */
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

export const signToken = (userId: string) => jwt.sign({ sub: userId }, secret(), { expiresIn: '30d' });

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw new HttpError(401, 'unauthenticated', 'Faça login novamente.');
  const key = secret();
  try {
    req.userId = (jwt.verify(token, key) as { sub: string }).sub;
  } catch {
    throw new HttpError(401, 'unauthenticated', 'Sessão expirada. Faça login novamente.');
  }
  const as = req.method === 'GET' ? req.get('X-View-As') : undefined;
  req.viewAs = as === 'public' || as === 'friends' ? as : null;
  req.viewerId = req.viewAs ? '' : req.userId;
  next();
}
