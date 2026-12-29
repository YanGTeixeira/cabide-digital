import type { Request } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';

/**
 * De onde vem o pedido. Atrás de um proxy, o endereço real chega num cabeçalho: CLIENT_IP_HEADER diz
 * qual (na Cloudflare e no Render, cf-connecting-ip). Só defina se o proxy sempre o reescrever.
 */
export function clientIp(req: Request) {
  const header = process.env.CLIENT_IP_HEADER;
  return ipKeyGenerator((header && req.get(header)) || req.ip || '');
}

interface Options {
  minutes: number;
  limit: number;
  /** Padrão: por endereço. Depois de `requireAuth`, melhor por conta. */
  by?: (req: Request) => string;
  onlyFailures?: boolean;
}
export const limiter = ({ minutes, limit, by = clientIp, onlyFailures = false }: Options) =>
  rateLimit({
    windowMs: minutes * 60_000,
    limit,
    skipSuccessfulRequests: onlyFailures,
    keyGenerator: by,
    validate: { trustProxy: false, xForwardedForHeader: false },
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Muitas tentativas. Aguarde um pouco.', code: 'rate_limited' },
  });

export const byUser = (req: Request) => req.userId;
