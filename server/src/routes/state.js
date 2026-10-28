import { Router } from 'express';
import { prisma } from '../lib/db.js';
import { exigirAuth } from '../lib/auth.js';
import { emitToUser, emitRanking } from '../realtime.js';
import { obterExtratoXp, registrarMudancaXp } from '../lib/xp-ledger.js';
import { aplicarConclusaoRotina } from '../lib/routine-completion.js';

// Armazenamento chave-valor por usuário (dados pessoais do app).
export const stateRouter = Router();
stateRouter.use(exigirAuth);

function mergeRotinaDias(atual, recebido) {
  if (!atual || typeof atual !== 'object' || !recebido || typeof recebido !== 'object') return recebido;
  const out = { ...recebido };
  for (const [iso, listaNova] of Object.entries(recebido)) {
    if (!Array.isArray(listaNova)) continue;
    const antigos = new Map((Array.isArray(atual[iso]) ? atual[iso] : []).map(a => [a.id, a]));
    out[iso] = listaNova.map(novo => {
      const velho = antigos.get(novo.id);
      return velho && Number(velho.updatedAt || 0) > Number(novo.updatedAt || 0) ? velho : novo;
    });
  }
  return out;
}

async function concluirAtividadeRotina(usuarioId, data, atividadeId, feito, clientId) {
  const chave='rotina:dias', identidade={usuarioId_chave:{usuarioId,chave}};
  for(let tentativa=0;tentativa<5;tentativa++){
    const atual=await prisma.userState.findUnique({where:identidade});
    if(data!==hojeBrasilia())return {erro:'Só é possível concluir atividades do dia atual.',status:409};
    const valor=aplicarConclusaoRotina(atual?.valor,data,atividadeId,feito);
    if(!valor)return {erro:'Atividade não encontrada.',status:404};
    const versao=BigInt(Number(atual?.versao||0)+1);
    try{
      if(atual){
        // `usuarioId_chave` is accepted by unique lookups/upserts, not by
        // updateMany. Use the actual columns plus the version as a CAS filter.
        const gravacao=await prisma.userState.updateMany({where:{usuarioId,chave,versao:atual.versao},data:{valor,versao}});
        if(!gravacao.count)continue;
      }else{
        await prisma.userState.create({data:{usuarioId,chave,valor,versao}});
      }
    }catch(e){if(e?.code==='P2002'||e?.code==='P2034')continue;throw e;}
    if(!atual||JSON.stringify(atual.valor)!==JSON.stringify(valor))
      await prisma.stateHistory.create({data:{usuarioId,chave,valor}}).catch(()=>{});
    let xp=null;
    try { xp=await recalcularXp(usuarioId,chave,atual?.valor,valor); }
    catch (error) { console.error('Falha ao atualizar XP após check-in de rotina:', error?.code || error?.message || 'erro interno'); }
    emitToUser(usuarioId,'state:changed',{chave,valor,versao:Number(versao),src:clientId||null});
    return {ok:true,valor,versao:Number(versao),xp};
  }
  throw new Error('Não foi possível atualizar a atividade após conflitos simultâneos.');
}

const hojeBrasilia = () => new Intl.DateTimeFormat('en-CA', {
  timeZone:'America/Sao_Paulo', year:'numeric', month:'2-digit', day:'2-digit',
}).format(new Date());

// Dados antigos continuam legíveis, mas uma gravação nova só pode declarar
// execução no dia corrente. Isso impede adulteração por outro cliente/API.
function protegerExecucaoPorData(chave, atual, recebido) {
  const hoje=hojeBrasilia();
  if (chave==='treino:logs'||chave==='estudo:logs') {
    const antigos=Array.isArray(atual)?atual:[];
    const permitidos=Array.isArray(recebido)?recebido:[];
    return permitidos.filter(log=>log?.dateISO===hoje||antigos.some(a=>JSON.stringify(a)===JSON.stringify(log)));
  }
  if (chave==='alim:semana' && recebido && typeof recebido==='object') {
    const out=structuredClone(recebido);
    for (const [dia, refs] of Object.entries(out)) {
      if (!Array.isArray(refs)) continue;
      const antigos=new Map((Array.isArray(atual?.[dia])?atual[dia]:[]).map(r=>[r.id,r]));
      refs.forEach(r=>{ if(r?.done&&r.done!==hoje) r.done=antigos.get(r.id)?.done||null; });
    }
    return out;
  }
  if (chave==='alim:agua' && recebido && typeof recebido==='object') {
    const out={};
    const antigo=atual&&typeof atual==='object'?atual:{};
    for (const [dia, valor] of Object.entries(recebido)) {
      if (dia===hoje) out[dia]=valor;
      else if (Object.prototype.hasOwnProperty.call(antigo,dia)) out[dia]=antigo[dia];
    }
    for (const [dia, valor] of Object.entries(antigo)) if (dia!==hoje) out[dia]=valor;
    return out;
  }
  if (chave==='alim:pesos' && Array.isArray(recebido)) {
    const antigos=Array.isArray(atual)?atual:[];
    return recebido.filter(reg=>reg?.dateISO===hoje||antigos.some(a=>JSON.stringify(a)===JSON.stringify(reg)));
  }
  if (chave==='treino:weeks' && Array.isArray(recebido)) {
    const antigos=new Map((Array.isArray(atual)?atual:[]).map(w=>[w.id,w]));
    const ordem=['seg','ter','qua','qui','sex','sab','dom'];
    return structuredClone(recebido).map(semana=>{
      const exec=semana?.exec&&typeof semana.exec==='object'?semana.exec:{};
      const execAntigo=antigos.get(semana.id)?.exec||{};
      for (const [dia, valor] of Object.entries(exec)) {
        const idx=ordem.indexOf(dia), base=new Date(`${semana.startISO}T12:00:00Z`);
        if (idx<0||Number.isNaN(base.getTime())) { delete exec[dia]; continue; }
        base.setUTCDate(base.getUTCDate()+idx);
        const iso=base.toISOString().slice(0,10);
        if (iso!==hoje) {
          if (Object.prototype.hasOwnProperty.call(execAntigo,dia)) exec[dia]=execAntigo[dia];
          else delete exec[dia];
        }
      }
      for (const [dia, valor] of Object.entries(execAntigo)) if (!Object.prototype.hasOwnProperty.call(exec,dia)) exec[dia]=valor;
      semana.exec=exec;
      return semana;
    });
  }
  if (chave==='rotina:dias' && recebido && typeof recebido==='object') {
    const out=structuredClone(recebido);
    for (const [iso, atividades] of Object.entries(out)) {
      if (!Array.isArray(atividades)) continue;
      const antigos=new Map((Array.isArray(atual?.[iso])?atual[iso]:[]).map(a=>[a.id,a]));
      atividades.forEach(a=>{
        const velho=antigos.get(a.id);
        if(!velho)return;
        // Dia fechado: a rotina concluída é imutável. Hoje: aceita a versão
        // mais recente para que dois aparelhos não revertam a marcação entre si.
        if(iso!==hoje){
          a.done=!!velho.done;
          if(velho.doneDate)a.doneDate=velho.doneDate;else delete a.doneDate;
          if(velho.doneAt)a.doneAt=velho.doneAt;else delete a.doneAt;
          a.updatedAt=velho.updatedAt||a.updatedAt;
        }else if(Number(velho.updatedAt||0)>Number(a.updatedAt||0)){
          a.done=!!velho.done;
          if(velho.doneDate)a.doneDate=velho.doneDate;else delete a.doneDate;
          if(velho.doneAt)a.doneAt=velho.doneAt;else delete a.doneAt;
          a.updatedAt=velho.updatedAt;
        }
      });
    }
    return out;
  }
  return recebido;
}

/* O XP agora é um extrato imutável; nunca mais é recalculado a partir de tarefas antigas. */
async function recalcularXp(usuarioId, chave, anterior, atual) {
  const xpFinal = await registrarMudancaXp(usuarioId, chave, anterior, atual);
  emitToUser(usuarioId, 'profile:changed', { usuario: { xp: xpFinal }, src: null });
  emitRanking();
  return xpFinal;
}

async function extratoXpDoUsuario(usuarioId) {
  return obterExtratoXp(usuarioId);
}

// Todos os blobs do usuário de uma vez → { chave: valor, ... }
stateRouter.get('/', async (req, res) => {
  const rows = await prisma.userState.findMany({ where: { usuarioId: req.userId } });
  const out = {};
  for (const r of rows) out[r.chave] = r.valor;
  res.json(out);
});

stateRouter.get('/historico/lista', async (req,res)=>{
  const chaves=String(req.query.chaves||'').split(',').map(x=>x.trim()).filter(Boolean);
  const limite=Math.min(1000,Math.max(50,Number(req.query.limite)||500));
  const rows=await prisma.stateHistory.findMany({where:{usuarioId:req.userId,...(chaves.length?{chave:{in:chaves}}:{})},orderBy:{criadoEm:'desc'},take:limite});
  res.json(rows.map(r=>({id:String(r.id),chave:r.chave,valor:r.valor,criadoEm:r.criadoEm})));
});

stateRouter.get('/xp/extrato', async (req, res) => {
  res.json(await extratoXpDoUsuario(req.userId));
});

// Check-ins de rotina são operações por atividade, não substituições de blob.
// Isso evita que um segundo aparelho com relógio diferente reverta a marcação.
stateRouter.post('/rotina/conclusao', async (req,res)=>{
  const data=String(req.body?.data||''), id=String(req.body?.id||'');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(data)||!id||id.length>160||typeof req.body?.feito!=='boolean')
    return res.status(400).json({erro:'Data, atividade ou conclusão inválida.'});
  const resultado=await concluirAtividadeRotina(req.userId,data,id,req.body.feito,req.body.clientId);
  if(resultado.status)return res.status(resultado.status).json({erro:resultado.erro});
  res.json(resultado);
});

// Um blob específico
stateRouter.get('/:chave', async (req, res) => {
  const r = await prisma.userState.findUnique({
    where: { usuarioId_chave: { usuarioId: req.userId, chave: req.params.chave } },
  });
  res.json(r ? r.valor : null);
});

// Grava (upsert) um blob
stateRouter.put('/:chave', async (req, res) => {
  if(req.params.chave==='xp:bonus') return res.status(403).json({erro:'Ajuste de XP é reservado ao sistema.'});
  // Depois de uma limpeza administrativa, somente clientes que já receberam o
  // marcador novo podem gravar. Impede abas/aparelhos antigos de restaurarem
  // silenciosamente dados que acabaram de ser apagados.
  if(req.params.chave!=='system:reset'){
    const reset=await prisma.userState.findUnique({where:{usuarioId_chave:{usuarioId:req.userId,chave:'system:reset'}}});
    const resetId=reset?.valor?.id;
    if(resetId && String(req.body?.resetId||'')!==String(resetId)){
      return res.status(409).json({erro:'A conta foi reiniciada. Atualizando os dados deste aparelho.',reset:true,resetId:String(resetId)});
    }
  }
  let valor = req.body?.valor;
  const versaoInformada=Number(req.body?.versao);
  const versaoRecebida = BigInt(Math.max(0, Math.trunc(Number.isFinite(versaoInformada)?versaoInformada:Date.now())));
  const atual = await prisma.userState.findUnique({ where: { usuarioId_chave: { usuarioId: req.userId, chave: req.params.chave } } });
  if (atual && atual.versao > versaoRecebida) return res.json({ ok: true, valor: atual.valor, versao: Number(atual.versao), ignorada: true });
  if (req.params.chave === 'rotina:dias') {
    valor = mergeRotinaDias(atual?.valor, valor);
  }
  valor = protegerExecucaoPorData(req.params.chave, atual?.valor, valor);
  await prisma.userState.upsert({
    where: { usuarioId_chave: { usuarioId: req.userId, chave: req.params.chave } },
    update: { valor, versao: versaoRecebida },
    create: { usuarioId: req.userId, chave: req.params.chave, valor, versao: versaoRecebida },
  });
  if(!atual||JSON.stringify(atual.valor)!==JSON.stringify(valor)){
    await prisma.stateHistory.create({data:{usuarioId:req.userId,chave:req.params.chave,valor}}).catch(()=>{});
  }
  const xpAtual=['treino:logs','treino:weeks','estudo:logs','alim:agua','alim:semana','rotina:dias'].includes(req.params.chave) ? await recalcularXp(req.userId,req.params.chave,atual?.valor,valor) : null;
  // sync ao vivo: avisa os OUTROS aparelhos do mesmo usuário (src = quem escreveu, pra não ecoar nele)
  emitToUser(req.userId, 'state:changed', { chave: req.params.chave, valor, versao:Number(versaoRecebida), src: req.body?.clientId || null });
  res.json({ ok: true, valor, versao:Number(versaoRecebida), ...(xpAtual!==null?{xp:xpAtual}:{}) });
});

stateRouter.delete('/:chave', async (req, res) => {
  if (req.params.chave === 'xp:bonus') return res.status(403).json({ erro: 'Ajuste de XP é reservado ao sistema.' });
  const anterior=await prisma.userState.findUnique({where:{usuarioId_chave:{usuarioId:req.userId,chave:req.params.chave}}});
  await prisma.userState.deleteMany({ where: { usuarioId: req.userId, chave: req.params.chave } });
  if(anterior)await prisma.stateHistory.create({data:{usuarioId:req.userId,chave:req.params.chave,valor:null}}).catch(()=>{});
  if (['treino:logs','treino:weeks','estudo:logs','alim:agua','alim:semana','rotina:dias'].includes(req.params.chave)) await recalcularXp(req.userId,req.params.chave,anterior?.valor,null);
  emitToUser(req.userId, 'state:changed', { chave: req.params.chave, valor: null, src: req.query.src || null });
  res.status(204).end();
});

export default stateRouter;
