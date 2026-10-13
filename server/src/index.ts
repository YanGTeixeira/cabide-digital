import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { connectDB } from './db.js';
import { authRouter } from './routes/auth.js';
import { profileRouter } from './routes/profile.js';
import { shirtsRouter } from './routes/shirts.js';
import { feedRouter, seedIfEmpty } from './routes/feed.js';
import { usersRouter } from './routes/users.js';
import { commentsRouter } from './routes/comments.js';
import { messagesRouter } from './routes/messages.js';

const app = express();

app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }));
app.use(express.json({ limit: '15mb' })); // fotos vêm como base64 no corpo da requisição

app.get('/api/health', (_req, res) => res.json({ ok: true }));
app.use('/api/auth', authRouter);
app.use('/api/profile', profileRouter);
app.use('/api/shirts', shirtsRouter);
app.use('/api/feed', feedRouter);
app.use('/api/users', usersRouter);
app.use('/api/shirts/:shirtId/comments', commentsRouter);
app.use('/api/messages', messagesRouter);

app.use((_req, res) => res.status(404).json({ error: 'Rota não encontrada.' }));

const PORT = Number(process.env.PORT) || 4000;

connectDB()
  .then(() => seedIfEmpty())
  .then(() => {
    app.listen(PORT, () => console.log(`[server] Cabide API rodando em http://localhost:${PORT}`));
  })
  .catch((err) => {
    console.error('[server] Falha ao iniciar:', err.message);
    process.exit(1);
  });
