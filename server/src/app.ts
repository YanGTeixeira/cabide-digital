import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import mongoose from 'mongoose';
import { errorHandler, notFound } from './lib/errors.js';
import { limiter } from './lib/limits.js';
import { CONTENT_POLICY, hasSite, siteRouter } from './lib/site.js';
import { UPLOAD_PREFIX, serveUploads } from './lib/storage.js';
import { authRouter } from './routes/auth.js';
import { blocksRouter } from './routes/blocks.js';
import { commentsOn } from './routes/comments.js';
import { dealsRouter } from './routes/deals.js';
import { feedRouter } from './routes/feed.js';
import { friendsRouter } from './routes/friends.js';
import { imagesRouter } from './routes/images.js';
import { matchesRouter } from './routes/matches.js';
import { messagesRouter } from './routes/messages.js';
import { noticesRouter } from './routes/notices.js';
import { playersRouter } from './routes/players.js';
import { postsRouter } from './routes/posts.js';
import { profileRouter } from './routes/profile.js';
import { reportsRouter } from './routes/reports.js';
import { roomsRouter } from './routes/rooms.js';
import { shirtsRouter } from './routes/shirts.js';
import { historyRouter } from './routes/history.js';
import { sponsorsRouter } from './routes/sponsors.js';
import { teamsRouter } from './routes/teams.js';
import { usersRouter } from './routes/users.js';
import { wishesRouter } from './routes/wishes.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' }, // o client pode carregar as fotos de outra porta
      contentSecurityPolicy: CONTENT_POLICY,
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' }, // sem isso o YouTube recusa o vídeo
    })
  );
  // versão de testes: fora dos buscadores
  app.use((_req, res, next) => {
    res.set('X-Robots-Tag', 'noindex');
    next();
  });
  app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }));
  app.use(compression());

  app.use(UPLOAD_PREFIX, ...serveUploads());

  app.get('/api/health', (_req, res) => {
    const ok = mongoose.connection.readyState === 1;
    res.status(ok ? 200 : 503).json({ ok });
  });
  app.use('/api', limiter({ minutes: 1, limit: 400 }));
  app.use('/api/images', imagesRouter);
  app.use(express.json({ limit: '400kb' }));
  app.use('/api/auth', authRouter);
  app.use('/api/profile', profileRouter);
  app.use('/api/shirts/:targetId/comments', commentsOn('shirt'));
  app.use('/api/posts/:targetId/comments', commentsOn('post'));
  app.use('/api/posts', postsRouter);
  app.use('/api/rooms', roomsRouter);
  app.use('/api/shirts', shirtsRouter);
  app.use('/api/sponsors', sponsorsRouter);
  app.use('/api/history', historyRouter);
  app.use('/api/teams', teamsRouter);
  app.use('/api/wishes', wishesRouter);
  app.use('/api/deals', dealsRouter);
  app.use('/api/feed', feedRouter);
  app.use('/api/users', usersRouter);
  app.use('/api/friends', friendsRouter);
  app.use('/api/blocks', blocksRouter);
  app.use('/api/reports', reportsRouter);
  app.use('/api/matches', matchesRouter);
  app.use('/api/messages', messagesRouter);
  app.use('/api/notices', noticesRouter);
  app.use('/api/players', playersRouter);

  if (hasSite()) app.use(siteRouter());
  app.use(() => {
    throw notFound('Rota não encontrada.');
  });
  app.use(errorHandler);
  return app;
}
