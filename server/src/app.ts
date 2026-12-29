import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import { errorHandler, notFound } from './lib/errors.js';
import { UPLOAD_PREFIX, uploadDir } from './lib/storage.js';
import { authRouter } from './routes/auth.js';
import { commentsRouter } from './routes/comments.js';
import { feedRouter } from './routes/feed.js';
import { friendsRouter } from './routes/friends.js';
import { imagesRouter } from './routes/images.js';
import { matchesRouter } from './routes/matches.js';
import { messagesRouter } from './routes/messages.js';
import { playersRouter } from './routes/players.js';
import { profileRouter } from './routes/profile.js';
import { roomsRouter } from './routes/rooms.js';
import { shirtsRouter } from './routes/shirts.js';
import { usersRouter } from './routes/users.js';

export function createApp() {
  const app = express();
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } })); // o client carrega as fotos de outra porta
  app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }));
  app.use(compression());

  // o nome do arquivo é único e nunca muda de conteúdo: pode ficar em cache pra sempre
  app.use(UPLOAD_PREFIX, express.static(uploadDir(), { immutable: true, maxAge: '1y', index: false }));

  app.use('/api/images', imagesRouter);
  app.use(express.json({ limit: '400kb' }));
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });
  app.use('/api/auth', authRouter);
  app.use('/api/profile', profileRouter);
  app.use('/api/shirts/:shirtId/comments', commentsRouter);
  app.use('/api/rooms', roomsRouter);
  app.use('/api/shirts', shirtsRouter);
  app.use('/api/feed', feedRouter);
  app.use('/api/users', usersRouter);
  app.use('/api/friends', friendsRouter);
  app.use('/api/matches', matchesRouter);
  app.use('/api/messages', messagesRouter);
  app.use('/api/players', playersRouter);

  app.use(() => {
    throw notFound('Rota não encontrada.');
  });
  app.use(errorHandler);
  return app;
}
