import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import express from 'express';
import { protegerRotasAssincronas } from '../src/lib/async-router.js';

const falha = new Error('falha simulada');
const router = { stack: [{ route: { stack: [
  { handle: async () => { throw falha; } },
  { handle: async (_req, res) => { res.ok = true; } },
] } }] };
protegerRotasAssincronas(router);

let encaminhado = null;
await router.stack[0].route.stack[0].handle({}, {}, error => { encaminhado = error; });
assert.equal(encaminhado, falha, 'rejeição de rota assíncrona deve chegar ao middleware de erro');

const res = {};
await router.stack[0].route.stack[1].handle({}, res, error => { throw error; });
assert.equal(res.ok, true, 'rota assíncrona bem sucedida deve manter o comportamento normal');

const app = express();
const smokeRouter = express.Router();
smokeRouter.get('/boom', async () => { throw new Error('falha simulada HTTP'); });
protegerRotasAssincronas(smokeRouter);
app.use(smokeRouter);
app.use((error, _req, response, _next) => response.status(500).json({ erro: 'capturado' }));
const httpServer = app.listen(0);
try {
  const address = httpServer.address();
  const response = await fetch(`http://127.0.0.1:${address.port}/boom`);
  assert.equal(response.status, 500, 'rejeição real do Express deve chegar ao middleware');
  assert.deepEqual(await response.json(), { erro: 'capturado' });
} finally {
  await new Promise(resolve => httpServer.close(resolve));
}

// Regression guard for the production 503: updateMany must use real columns,
// while the compound selector remains valid only for unique operations.
const stateSource = fs.readFileSync(new URL('../src/routes/state.js', import.meta.url), 'utf8');
assert.match(stateSource, /updateMany\(\{where:\{usuarioId,chave,versao:atual\.versao\}/);
assert.doesNotMatch(stateSource, /updateMany\(\{where:\{\.\.\.identidade/);

const html = fs.readFileSync(new URL('../../app/disciplina-v3.html', import.meta.url), 'utf8');
const script = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(match => match[1]).find(source => source.includes('const APP_BUILD'));
assert.ok(script, 'script principal do app encontrado');
const parsed = vm.createScript(script);
assert.ok(parsed, 'script principal compila');
assert.match(html, /if\(postar\) setTimeout\(\(\)=>compartilharNoFeedSheet\(rec\|\|\{tipo:'treino'/);
assert.match(html, /await save\('treino:logs'\)/);
console.log('ASYNC_ROUTER_TEST=OK');
