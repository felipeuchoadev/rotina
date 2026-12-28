import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { authRouter } from './routes/auth.js';
import { perfilRouter } from './routes/perfil.js';
import { stateRouter } from './routes/state.js';
import { batalhaRouter } from './routes/batalha.js';
import { dmRouter } from './routes/dm.js';
import { pushRouter } from './routes/push.js';
import { uploadRouter } from './routes/upload.js';
import { adminRouter } from './routes/admin.js';
import { avisosRouter } from './routes/avisos.js';
import { alimentacaoRouter } from './routes/alimentacao.js';
import { initRealtime, watchDeploys } from './realtime.js';
import { iniciarAgenda } from './lib/agenda.js';
import { protegerRotasAssincronas } from './lib/async-router.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 8090;
const CORS_ORIGINS = (process.env.CORS_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
const UPLOAD_DIR = process.env.UPLOAD_DIR || './uploads';
const APP_DIR = process.env.APP_DIR || path.resolve(__dirname, '../../app');

for (const router of [authRouter, perfilRouter, stateRouter, batalhaRouter, dmRouter, pushRouter, uploadRouter, adminRouter, avisosRouter, alimentacaoRouter]) {
  protegerRotasAssincronas(router);
}

app.set('trust proxy', 1); // atrás do Caddy/Nginx
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
// Sem configuração, produção só aceita requisições same-origin; não reflita
// automaticamente qualquer Origin recebido com credenciais habilitadas.
app.use(cors({ origin: CORS_ORIGINS.length ? CORS_ORIGINS : process.env.NODE_ENV === 'production' ? false : true, credentials: true }));
app.use(express.json({ limit: '2mb' }));

// Rate limit básico no login/cadastro (anti brute force)
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 40, standardHeaders: true, legacyHeaders: false });

// Mídia servida como estático (em produção o Caddy pode servir direto do disco)
app.use('/uploads', express.static(path.resolve(UPLOAD_DIR)));

app.get('/api/saude', (req, res) => res.json({ ok: true, hora: new Date().toISOString() }));

app.use('/api/auth', authLimiter, authRouter);
app.use('/api/perfil', perfilRouter);
app.use('/api/state', stateRouter);
app.use('/api/batalha', batalhaRouter);
app.use('/api/dm', dmRouter);
app.use('/api/push', pushRouter);
app.use('/api/upload', uploadRouter);
app.use('/api/admin', adminRouter);
app.use('/api/avisos', avisosRouter);
app.use('/api/alimentacao', alimentacaoRouter);

// 404 e handler de erro
app.use('/api', (req, res) => res.status(404).json({ erro: 'Rota não encontrada.' }));
app.use((err, req, res, _next) => {
  if (res.headersSent) return _next(err);
  // Do not log request bodies, tokens, or full Prisma arguments (which may
  // contain a user's complete routine/state blob).
  console.error('Erro na API', { method: req.method, path: req.path, code: err?.code || null });
  const status = Number.isInteger(err?.status) && err.status >= 400 && err.status < 500 ? err.status : 500;
  res.status(status).json({ erro: status === 500 ? 'Erro interno. Tente novamente.' : (err.message || 'Requisição inválida.') });
});

const server = http.createServer(app);
initRealtime(server, CORS_ORIGINS.length ? CORS_ORIGINS : true);

// Começa a observar antes de aceitar conexões para não perder o deploy durante reinícios.
watchDeploys(APP_DIR);

server.listen(PORT, () => {
  console.log(`DISCIPLINA API no ar em http://localhost:${PORT} (CORS: ${CORS_ORIGINS.join(', ') || '*'})`);
  iniciarAgenda(); // avisos programados de aniversários/datas
});
