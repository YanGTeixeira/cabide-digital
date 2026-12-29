import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { ZodError } from 'zod';

/** Erro esperado, com status e um código que o cliente usa pra traduzir a mensagem. */
export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string
  ) {
    super(message);
  }
}

export const notFound = (message = 'Não encontrado.') => new HttpError(404, 'not_found', message);
export const badRequest = (message: string, code = 'invalid') => new HttpError(400, code, message);

/**
 * Último middleware da aplicação. O Express 5 encaminha pra cá também as
 * promises rejeitadas, então nenhuma rota precisa de try/catch próprio.
 */
export function errorHandler(err: any, _req: Request, res: Response, next: NextFunction) {
  if (res.headersSent) return next(err);

  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message, code: err.code });
    return;
  }
  if (err instanceof ZodError) {
    res.status(400).json({ error: err.issues[0]?.message || 'Dados inválidos.', code: 'invalid' });
    return;
  }
  // ID malformado na URL: pro cliente é o mesmo que não existir.
  if (err instanceof mongoose.Error.CastError) {
    res.status(404).json({ error: 'Não encontrado.', code: 'not_found' });
    return;
  }
  if (err instanceof mongoose.Error.ValidationError) {
    res.status(400).json({ error: 'Dados inválidos.', code: 'invalid' });
    return;
  }
  if (err?.type === 'entity.too.large') {
    res.status(413).json({ error: 'Arquivo grande demais.', code: 'too_large' });
    return;
  }
  if (err?.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'Requisição inválida.', code: 'invalid' });
    return;
  }
  console.error(err);
  res.status(500).json({ error: 'Erro interno. Tente novamente.', code: 'internal' });
}
