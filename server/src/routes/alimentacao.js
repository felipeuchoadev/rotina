import { Router } from 'express';
import { exigirAuth } from '../lib/auth.js';

export const alimentacaoRouter = Router();
alimentacaoRouter.use(exigirAuth);

// Análise opcional com Gemini. A chave fica somente no servidor (nunca no APK).
alimentacaoRouter.post('/analise-ia', async (req, res) => {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(503).json({ erro: 'IA alimentar ainda não configurada no servidor.' });
  const refeicoes = Array.isArray(req.body?.refeicoes) ? req.body.refeicoes.slice(0, 100) : [];
  const objetivo = String(req.body?.objetivo || '').slice(0, 300);
  if (!refeicoes.length) return res.status(400).json({ erro: 'Registre pelo menos uma refeição.' });
  const prompt = `Você é o conselheiro alimentar do REDZONE. Avalie os registros reais abaixo em português do Brasil. Seja objetivo, não invente nutrientes, não faça diagnóstico médico e não altere configurações automaticamente. Você pode recomendar mudanças (inclusive hidratação), mas diga que a decisão final é do usuário. Destaque padrões, pontos positivos, riscos e 3 ações práticas. Objetivo informado: ${objetivo || 'não informado'}. Responda em até 180 palavras. Registros: ${JSON.stringify(refeicoes)}`;
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(key)}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0.25, maxOutputTokens: 500 } }) });
  if (!r.ok) return res.status(502).json({ erro: 'Gemini não respondeu agora.' });
  const j = await r.json();
  const texto = j?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('').trim();
  if (!texto) return res.status(502).json({ erro: 'Resposta vazia da IA.' });
  res.json({ texto, modelo: 'gemini-2.0-flash' });
});
