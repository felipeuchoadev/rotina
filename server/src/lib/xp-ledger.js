import crypto from 'node:crypto';
import { prisma } from './db.js';
import { rankOf } from './xp.js';

const hash=v=>crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0,24);
const arr=v=>Array.isArray(v)?v:[];
const minutos=v=>{const ms=Number(v);return Number.isFinite(ms)&&ms>=60000&&ms<=86400000?Math.floor(ms/60000):0;};
const gravarUmaVez=(usuarioId,e)=>prisma.xpLancamento.upsert({where:{usuarioId_eventoId:{usuarioId,eventoId:e.eventoId}},update:{},create:{usuarioId,...e}});

export async function garantirExtratoXp(usuarioId){
  if(await prisma.xpLancamento.findFirst({where:{usuarioId},select:{id:true}}))return;
  const u=await prisma.usuario.findUnique({where:{id:usuarioId},select:{xp:true}});if(!u)return;
  await gravarUmaVez(usuarioId,{eventoId:'saldo-inicial-v1',tipo:'ajustes',descricao:'Saldo preservado antes do extrato fiel',pontos:u.xp});
}

const isoBrasilia=d=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
const diaAnterior=iso=>{const d=new Date(`${iso}T12:00:00-03:00`);d.setDate(d.getDate()-1);return isoBrasilia(d)};
const diaSeguinte=iso=>{const d=new Date(`${iso}T12:00:00-03:00`);d.setDate(d.getDate()+1);return isoBrasilia(d)};
export function penalidadeInatividadePorPatente(xp){return ({bizonho:70,recruta:70,soldado:100,cabo:150,'3sgt':250})[rankOf(Number(xp)||0).id]||70;}

const DIAS=['seg','ter','qua','qui','sex','sab','dom'];
const isoDeDia=(inicio,indice)=>{const d=new Date(`${inicio}T12:00:00Z`);d.setUTCDate(d.getUTCDate()+indice);return d.toISOString().slice(0,10)};
const feitoNaData=(item,iso)=>item?.done===true||item?.done===iso||item?.concluidoEm===iso;

// Fotografia pura das obrigações do dia. Cada item planejado conta separadamente;
// nada é inventado quando o usuário não planejou uma categoria.
export function avaliarDiaPlanejado(estados={},perfil={},iso){
  const indice=(new Date(`${iso}T12:00:00Z`).getUTCDay()+6)%7,dia=DIAS[indice],itens=[];
  const add=(tipo,id,peso,feito)=>itens.push({tipo,id:String(id),peso,feito:!!feito});
  for(const x of arr(estados['rotina:dias']?.[iso]))add('rotina',x?.id||hash(x),10,feitoNaData(x,iso));
  const semanas=arr(estados['treino:weeks']),semana=semanas.find(w=>DIAS.some((_,i)=>isoDeDia(w?.startISO,i)===iso));
  const plano={...(estados['treino:tpl']||{}),...(semana?.template||{})},exercicios=arr(plano[dia]);
  for(const x of exercicios)add('treino',x?.id||hash(x),10,!!semana?.exec?.[dia]?.done);
  const logsEstudo=arr(estados['estudo:logs']).filter(l=>l?.dateISO===iso);
  for(const id of arr(estados['estudo:semana']?.[dia]))add('estudo',id,40,logsEstudo.some(l=>String(l?.materiaId)===String(id)||String(l?.materia)===String(id)));
  for(const x of arr(estados['alim:semana']?.[dia]))add('alimentacao',x?.id||hash(x),10,x?.done===iso);
  const meta=Math.max(250,Number(perfil?.metaAgua||2500));
  if(meta)add('agua','meta',15,Number(estados['alim:agua']?.[iso]||0)>=meta);
  const concluidos=itens.filter(x=>x.feito),pendentes=itens.filter(x=>!x.feito);
  return{itens,concluidos,pendentes,total:itens.length,feitos:concluidos.length,penalidade:pendentes.reduce((s,x)=>s+x.peso,0)};
}

export function calcularFechamentoDia(avaliacao,ganhosDia,saldo=0){
  const ganhos=Math.max(0,Math.floor(Number(ganhosDia)||0));
  const meia=avaliacao?.pendentes?.length?Math.floor(ganhos/2):0;
  const perda=avaliacao?.total?Number(avaliacao.penalidade||0)+meia:(!ganhos?penalidadeInatividadePorPatente(saldo):0);
  return{ganhos,reducaoGanhos:meia,penalidadePendencias:Number(avaliacao?.penalidade||0),perdaTotal:perda,saldoDoDia:ganhos-perda};
}

// Materializa cada dia sem ganho real em uma única linha imutável. A data de
// início evita cobrar períodos anteriores à entrada pública desta regra.
export async function aplicarPenalidadesInatividade(usuarioId,agora=new Date()){
  await garantirExtratoXp(usuarioId);
  const usuario=await prisma.usuario.findUnique({where:{id:usuarioId},select:{xp:true,criadoEm:true,isAdmin:true,bloqueado:true,metaAgua:true}});
  if(!usuario||usuario.isAdmin||usuario.bloqueado)return Number(usuario?.xp||0);
  const hoje=isoBrasilia(agora),ontem=diaAnterior(hoje),inicioRegra=new Date('2026-09-10T00:00:00-03:00');
  let dia=isoBrasilia(usuario.criadoEm>inicioRegra?usuario.criadoEm:inicioRegra);
  const [rows,stateRows]=await Promise.all([prisma.xpLancamento.findMany({where:{usuarioId,ocorridoEm:{gte:new Date(`${dia}T00:00:00-03:00`)}},select:{eventoId:true,pontos:true,ocorridoEm:true},orderBy:{ocorridoEm:'asc'}}),prisma.userState.findMany({where:{usuarioId},select:{chave:true,valor:true}})]);
  const estados=Object.fromEntries(stateRows.map(r=>[r.chave,r.valor]));
  const cobrados=new Set(rows.filter(r=>r.eventoId.startsWith('fechamento:')||r.eventoId.startsWith('inatividade:')).map(r=>r.eventoId.startsWith('fechamento:')?r.eventoId.split(':').slice(0,2).join(':'):`fechamento:${r.eventoId.slice(11)}`));
  let saldo=Number((await prisma.xpLancamento.aggregate({where:{usuarioId},_sum:{pontos:true}}))._sum.pontos||0);
  while(dia<=ontem){
    const chave=`fechamento:${dia}`;
    if(!cobrados.has(chave)){
      const avaliacao=avaliarDiaPlanejado(estados,usuario,dia),ganhosDia=rows.filter(r=>r.pontos>0&&r.eventoId!=='saldo-inicial-v1'&&isoBrasilia(r.ocorridoEm)===dia).reduce((s,r)=>s+r.pontos,0),{perdaTotal:perda}=calcularFechamentoDia(avaliacao,ganhosDia,saldo);
      if(perda>0){await gravarUmaVez(usuarioId,{eventoId:chave,tipo:'perdas',descricao:avaliacao.total?`Fechamento ${dia.split('-').reverse().join('/')}: ${avaliacao.pendentes.length}/${avaliacao.total} pendência(s); ganhos do dia reduzidos pela metade`:`Dia sem planejamento nem atividade (${dia.split('-').reverse().join('/')})`,pontos:-perda,ocorridoEm:new Date(`${dia}T23:59:59-03:00`)});saldo-=perda;}
    }
    dia=diaSeguinte(dia);
  }
  saldo=Number((await prisma.xpLancamento.aggregate({where:{usuarioId},_sum:{pontos:true}}))._sum.pontos||0);if(saldo!==usuario.xp)await prisma.usuario.update({where:{id:usuarioId},data:{xp:saldo}});return saldo;
}

function eventos(chave,anterior,atual,perfil){
  const out=[],agora=new Date();
  if(chave==='rotina:dias'){
    const a=anterior&&typeof anterior==='object'?anterior:{},n=atual&&typeof atual==='object'?atual:{};
    for(const [dia,atividades] of Object.entries(n)){const velhas=new Map(arr(a[dia]).map(x=>[String(x?.id),x]));for(const x of arr(atividades)){const v=velhas.get(String(x?.id));if(!v||!!v.done===!!x.done)continue;const at=Number(x.updatedAt)||Date.now();out.push({eventoId:`rotina:${dia}:${x.id}:${x.done?'feito':'desfeito'}:${at}`,tipo:'rotina',descricao:`Rotina ${x.done?'cumprida':'desmarcada'}: ${x.nome||'atividade'}${x.hora?` (${x.hora})`:''}`,pontos:x.done?10:-10,ocorridoEm:new Date(at)});}}
  }
  if(chave==='treino:logs'||chave==='estudo:logs'){
    const antigos=new Set(arr(anterior).map(hash));for(const log of arr(atual)){const h=hash(log);if(antigos.has(h))continue;const m=minutos(log?.ativoMs),at=Number(log?.updatedAt)?new Date(Number(log.updatedAt)):agora,tipo=chave.startsWith('treino')?'treino':'estudo';if(m)out.push({eventoId:`${chave}:${h}:tempo`,tipo,descricao:tipo==='treino'?`Treino: ${log.nome||'sessão'} · ${m} min ativo(s)`:`Estudo: ${log.materia||'matéria'} · ${m} min × 2 XP`,pontos:tipo==='treino'?m:m*2,ocorridoEm:at});if(tipo==='estudo'){const nomes=new Map(arr(log?.conteudoRefs).map(ref=>[String(ref.conteudoId),ref.nome]));for(const c of new Set(arr(log?.conteudos).map(String)))out.push({eventoId:`${chave}:${h}:conteudo:${c}`,tipo,descricao:`Conteúdo concluído: ${nomes.get(c)||c}`,pontos:40,ocorridoEm:at});}}
  }
  if(chave==='alim:agua'){
    const meta=Math.max(250,Number(perfil?.metaAgua||2500)),a=anterior&&typeof anterior==='object'?anterior:{},n=atual&&typeof atual==='object'?atual:{};for(const [dia,v] of Object.entries(n)){const antes=Number(a[dia])>=meta,depois=Number(v)>=meta;if(antes===depois)continue;out.push({eventoId:`agua:${dia}:${depois?'atingiu':'desfez'}:${Date.now()}`,tipo:'agua',descricao:`Meta de água ${depois?'atingida':'desfeita'}: ${Number(v).toLocaleString('pt-BR')} de ${meta.toLocaleString('pt-BR')} ml`,pontos:depois?15:-15,ocorridoEm:agora});}
  }
  if(chave==='alim:semana'){
    const a=anterior&&typeof anterior==='object'?anterior:{},n=atual&&typeof atual==='object'?atual:{};
    for(const dia of DIAS){const velhas=new Map(arr(a[dia]).map(x=>[String(x?.id),x]));for(const x of arr(n[dia])){const v=velhas.get(String(x?.id)),antes=!!v?.done,depois=!!x?.done;if(antes===depois)continue;out.push({eventoId:`refeicao:${x.id}:${depois?'feita':'desfeita'}:${Date.now()}`,tipo:'alimentacao',descricao:`Refeição ${depois?'cumprida':'desmarcada'}: ${x.nome||'refeição'}`,pontos:depois?10:-10,ocorridoEm:agora});}}
  }
  if(chave==='treino:weeks'){
    const velhas=new Map(arr(anterior).map(w=>[String(w?.id),w]));for(const w of arr(atual)){const v=velhas.get(String(w?.id));for(const dia of DIAS){const antes=!!v?.exec?.[dia]?.done,depois=!!w?.exec?.[dia]?.done;if(antes===depois)continue;const plano={...(perfil?.treinoTemplate||{}),...(w?.template||{})},qtd=Math.max(1,arr(plano[dia]).length),at=Number(w?.exec?.[dia]?.at)||Date.now();out.push({eventoId:`treino-concluido:${w.id}:${dia}:${depois?'feito':'desfeito'}:${at}`,tipo:'treino',descricao:`Treino ${depois?'concluído':'desmarcado'} (${qtd} exercício(s))`,pontos:(depois?1:-1)*qtd*10,ocorridoEm:new Date(at)});}}
  }
  return out;
}

// Exportação pura para manter as regras de pontuação testáveis sem tocar no banco.
export function calcularEventosXp(chave,anterior,atual,perfil={}){
  return eventos(chave,anterior,atual,perfil);
}

export async function registrarMudancaXp(usuarioId,chave,anterior,atual){
  await garantirExtratoXp(usuarioId);const [perfilUsuario,planoTreino]=await Promise.all([prisma.usuario.findUnique({where:{id:usuarioId},select:{metaAgua:true}}),chave==='treino:weeks'?prisma.userState.findUnique({where:{usuarioId_chave:{usuarioId,chave:'treino:tpl'}},select:{valor:true}}):null]),perfil={...perfilUsuario,treinoTemplate:planoTreino?.valor||{}};
  for(const e of eventos(chave,anterior,atual,perfil))await gravarUmaVez(usuarioId,e);
  const s=await prisma.xpLancamento.aggregate({where:{usuarioId},_sum:{pontos:true}}),total=Number(s._sum.pontos||0);await prisma.usuario.update({where:{id:usuarioId},data:{xp:total}});return total;
}

export async function obterExtratoXp(usuarioId){
  await aplicarPenalidadesInatividade(usuarioId);const [u,rows]=await Promise.all([prisma.usuario.findUnique({where:{id:usuarioId},select:{xp:true}}),prisma.xpLancamento.findMany({where:{usuarioId},orderBy:[{ocorridoEm:'desc'},{id:'desc'}],take:1000})]);
  const itens=rows.map(r=>({id:String(r.id),tipo:r.tipo,dateISO:r.ocorridoEm.toISOString().slice(0,10),at:r.ocorridoEm.getTime(),criadoEm:r.criadoEm.getTime(),xp:r.pontos,txt:r.descricao})),ganhos=itens.filter(i=>i.xp>0).reduce((s,i)=>s+i.xp,0),perdas=itens.filter(i=>i.xp<0).reduce((s,i)=>s+i.xp,0);return{total:Number(u?.xp||0),ganhos,perdas,itens};
}
