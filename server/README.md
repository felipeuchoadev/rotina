# API REDZONE

- `src/index.js` — configuração do Express, rotas e arquivos estáticos.
- `src/routes/` — endpoints por domínio: auth, perfil, estado, feed/DM, push, upload, admin e avisos.
- `src/lib/` — banco, autenticação, agenda, notificações e XP.
- `prisma/schema.prisma` — modelo de dados atual.
- `scripts/test-*.js` — verificações determinísticas de regras e fluxos.
- `.env.example` — nomes das configurações necessárias. `.env` real é local e nunca deve entrar no Git.

Execute `npm ci`, configure o `.env`, rode `npx prisma generate` e `npm start`. Scripts de regra sem banco podem ser executados com `node scripts/test-<nome>.js`; `npm run test:flush-queue` verifica a fila offline.
