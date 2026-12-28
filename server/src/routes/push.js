import { Router } from 'express';
import { prisma } from '../lib/db.js';
import { exigirAuth } from '../lib/auth.js';
import { vapidPublic, pushAtivo, enviarPush } from '../lib/push.js';

export const pushRouter = Router();

// Chave pública VAPID (o cliente precisa antes de se inscrever)
pushRouter.get('/vapid', (req, res) => res.json({ key: pushAtivo ? vapidPublic : null }));

pushRouter.use(exigirAuth);

pushRouter.get('/status', async (req,res)=>{
  const dispositivos=await prisma.pushSub.count({where:{usuarioId:req.userId}});
  res.set('Cache-Control','no-store').json({ativo:pushAtivo,dispositivos,pronto:pushAtivo&&dispositivos>0,ambiente:'web'});
});

// Registrar/atualizar a inscrição de push deste dispositivo
pushRouter.post('/subscribe', async (req, res) => {
  const s = req.body || {};
  if (!s.endpoint || !s.keys || !s.keys.p256dh || !s.keys.auth) return res.status(400).json({ erro: 'Inscrição inválida.' });
  await prisma.pushSub.upsert({
    where: { endpoint: s.endpoint },
    update: { usuarioId: req.userId, p256dh: s.keys.p256dh, auth: s.keys.auth },
    create: { usuarioId: req.userId, endpoint: s.endpoint, p256dh: s.keys.p256dh, auth: s.keys.auth },
  });
  res.json({ ok: true });
});

// Token FCM do APK (entrega nativa quando o app está fechado)
pushRouter.post('/fcm-token', async (req, res) => {
  const token = String(req.body?.token || '').trim();
  if (token.length < 20 || token.length > 4096) return res.status(400).json({ erro: 'Token FCM inválido.' });
  await prisma.fcmToken.upsert({ where: { token }, update: { usuarioId: req.userId, plataforma: String(req.body?.plataforma || 'android').slice(0,30) }, create: { token, usuarioId: req.userId, plataforma: String(req.body?.plataforma || 'android').slice(0,30) } });
  res.json({ ok: true });
});

// Remove o vínculo deste navegador ao sair do modo suporte/entrar no ADM.
pushRouter.delete('/subscribe', async (req,res)=>{
  const endpoint=String(req.body?.endpoint||'');
  if(!endpoint)return res.status(400).json({erro:'Inscrição inválida.'});
  await prisma.pushSub.deleteMany({where:{endpoint}});
  res.json({ok:true});
});

// Cobrança do Try Hard para o próprio usuário, inclusive com o app em segundo plano.
pushRouter.post('/try-hard', async (req,res)=>{
  const tarefa=String(req.body?.tarefa||'').trim().slice(0,160);
  if(!tarefa) return res.status(400).json({erro:'Informe a tarefa.'});
  const entrega=await enviarPush(req.userId,{title:'🔥 MODO TRY HARD',body:`PASSOU DO HORÁRIO: ${tarefa}. CUMPRA AGORA!`,tag:'try-hard-'+Date.now(),url:'/rotina/#tab=rotina',requireInteraction:true});
  res.json({ok:entrega.enviados>0,entrega});
});

pushRouter.post('/test', async (req,res)=>{
  const dispositivos=await prisma.pushSub.count({where:{usuarioId:req.userId}});
  if(!pushAtivo||!dispositivos)return res.status(409).json({erro:'Este aparelho ainda não está preparado para notificações com o aplicativo fechado.'});
  const entrega=await enviarPush(req.userId,{title:'✅ Teste REDZONE',body:'Notificações do REDZONE estão chegando neste dispositivo.',tag:`teste-push-${Date.now()}`,url:'/rotina/#tab=rotina',requireInteraction:false});
  if(!entrega.enviados)return res.status(502).json({erro:'O servidor tentou enviar, mas nenhum dispositivo aceitou a notificação. Reative as notificações neste aparelho.',entrega});
  res.status(200).json({ok:true,entrega});
});

export default pushRouter;
