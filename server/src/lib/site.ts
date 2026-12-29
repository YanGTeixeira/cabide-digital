import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import express, { Router } from 'express';
import { previewRouter, withCard } from './preview.js';

/** Pasta do client já construído. Existindo, a API entrega o site no mesmo endereço. */
export const siteDir = () => path.resolve(process.env.CLIENT_DIST || path.join('..', 'client', 'dist'));
export const hasSite = () => process.env.NODE_ENV === 'production' && existsSync(path.join(siteDir(), 'index.html'));

export function siteRouter() {
  const router = Router();
  const dir = siteDir();
  // os arquivos de assets/ levam o conteúdo no nome; o index.html é que aponta pros atuais
  router.use('/assets', express.static(path.join(dir, 'assets'), { immutable: true, maxAge: '1y', index: false }));
  router.use('/assets', (_req, res) => {
    res.status(404).type('text').send('Não encontrado.');
  });
  router.use(express.static(dir, { maxAge: '1h', index: false }));
  router.use('/previa', previewRouter);
  const html = readFileSync(path.join(dir, 'index.html'), 'utf8');
  router.get(/^\/(?!api\/|uploads\/)/, async (req, res) => {
    res.set('Cache-Control', 'no-cache').type('html').send(await withCard(html, req));
  });
  return router;
}

/** Só o que o site usa: fotos próprias, capas do YouTube e os vídeos das histórias. */
export const CONTENT_POLICY = {
  useDefaults: false,
  directives: {
    defaultSrc: ["'self'"],
    scriptSrc: ["'self'"],
    styleSrc: ["'self'", "'unsafe-inline'"], // styled-components
    imgSrc: ["'self'", 'data:', 'blob:', 'https://i.ytimg.com'],
    mediaSrc: ["'self'", 'blob:', 'https:'],
    fontSrc: ["'self'", 'data:'],
    connectSrc: ["'self'", 'data:', 'blob:'],
    workerSrc: ["'self'", 'blob:'],
    frameSrc: ['https://www.youtube-nocookie.com', 'https://player.vimeo.com', 'https://www.instagram.com', 'https://www.tiktok.com'],
    objectSrc: ["'none'"],
    baseUri: ["'self'"],
    formAction: ["'self'"],
    frameAncestors: ["'none'"],
  },
};
