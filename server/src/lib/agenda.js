// Agenda de aniversários e datas importantes.
// Executa à 00:00 de Brasília. Cada aviso é
// deduplicado por usuário + item + data + marco para nunca repetir o aviso.
import { prisma } from './db.js';
import { enviarPush } from './push.js';
import { emitToUser } from '../realtime.js';
import { aplicarPenalidadesInatividade } from './xp-ledger.js';

function brasiliaAgora() {
  return new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }));
}
function isoDe(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function dataValida(y, m, d) {
  const x = new Date(y, m - 1, d); x.setHours(0, 0, 0, 0);
  return x.getFullYear() === y && x.getMonth() === m - 1 && x.getDate() === d ? x : null;
}
function somarDias(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
function menosUmMes(d) {
  const ultimo = new Date(d.getFullYear(), d.getMonth(), 0).getDate();
  return new Date(d.getFullYear(), d.getMonth() - 1, Math.min(d.getDate(), ultimo));
}
function repeticao(item) {
  if (['nao', 'dia', 'semana', 'mes', 'ano'].includes(item?.repete)) return item.repete;
  return item?.recorrente === false ? 'nao' : 'ano';
}

// Próxima ocorrência incluindo hoje. Exportada para testes do calendário.
export function proximaOcorrenciaAgenda(item, hoje) {
  const [y, m, d] = String(item?.data || '').split('-').map(Number);
  if (!dataValida(y, m, d)) return null;
  const rep = repeticao(item);
  if (rep === 'nao') { const x = dataValida(y, m, d); return x >= hoje ? x : null; }
  if (rep === 'dia') return new Date(hoje);
  if (rep === 'semana') {
    const alvo = dataValida(y, m, d).getDay(), x = new Date(hoje);
    x.setDate(x.getDate() + ((alvo - x.getDay() + 7) % 7)); return x;
  }
  if (rep === 'mes') {
    for (let i = 0; i < 24; i++) {
      const base = new Date(hoje.getFullYear(), hoje.getMonth() + i, 1);
      const x = dataValida(base.getFullYear(), base.getMonth() + 1, d);
      if (x && x >= hoje) return x;
    }
    return null;
  }
  for (let ano = hoje.getFullYear(); ano <= hoje.getFullYear() + 8; ano++) {
    const x = dataValida(ano, m, d); if (x && x >= hoje) return x;
  }
  return null;
}

export function marcoAgenda(item, hoje) {
  const ocorrencia = proximaOcorrenciaAgenda(item, hoje);
  if (!ocorrencia) return null;
  const atual = isoDe(hoje);
  const candidatos = [
    ['dia', ocorrencia],
    ['d', somarDias(ocorrencia, -1)],
    ['s', somarDias(ocorrencia, -7)],
    ['m', menosUmMes(ocorrencia)],
  ];
  const achado = candidatos.find(([, data]) => isoDe(data) === atual);
  if (achado && item?.avisos?.[achado[0]] !== false) return { chave: achado[0], ocorrencia };
  // Dentro das duas últimas semanas, mantém um lembrete diário curto quando o aviso
  // semanal está habilitado. Assim uma data adicionada depois do marco de 7 dias não fica muda.
  const faltam = Math.round((ocorrencia - hoje) / 86400000);
  if (faltam >= 2 && faltam <= 14 && item?.avisos?.s !== false) return { chave: `proxima-${faltam}`, ocorrencia, faltam };
  return null;
}

function textoAviso(item, chave, faltam, ocorrencia) {
  const nome = item.nome || (item.tipo === 'evento' ? 'Data importante' : 'Aniversário');
  const evento = item.tipo === 'evento';
  if (chave.startsWith('proxima-')) return `Faltam ${faltam} dias para ${nome}.`;
  if (evento) return chave === 'dia' ? `📅 Hoje é um dia importante: ${nome}.` : chave === 'd' ? `Amanhã: ${nome}.` : chave === 's' ? `Falta 1 semana: ${nome}.` : `Falta 1 mês: ${nome}.`;
  if(chave==='dia'){
    const idade=Number(item.anoBase)>0&&ocorrencia ? ocorrencia.getFullYear()-Number(item.anoBase) : null;
    return `🎂 Hoje é aniversário de ${nome}! Envie seus parabéns e celebre esse novo ciclo.${idade>0&&idade<130?` ${nome} está completando ${idade} anos hoje.`:''} Deseje um feliz aniversário!`;
  }
  return chave === 'd' ? `Amanhã é aniversário de ${nome}. Não esquece.` : chave === 's' ? `Falta 1 semana pro aniversário de ${nome}.` : `Falta 1 mês pro aniversário de ${nome}.`;
}

async function jaEnviado(chave) {
  return !!(await prisma.kv.findUnique({ where: { chave } }).catch(() => null));
}
async function marcarEnviado(chave) {
  await prisma.kv.upsert({ where: { chave }, update: { valor: true }, create: { chave, valor: true } });
}

export async function rodarAgenda() {
  const agora = brasiliaAgora();
  const hoje = new Date(agora); hoje.setHours(0, 0, 0, 0);
  const estados = await prisma.userState.findMany({ where: { chave: { in: ['datas', 'config'] }, usuario:{isAdmin:false,bloqueado:false} } }).catch(() => []);
  const porUsuario = new Map();
  for (const row of estados) {
    const atual = porUsuario.get(row.usuarioId) || {};
    atual[row.chave] = row.valor; porUsuario.set(row.usuarioId, atual);
  }
  let enviados = 0;
  for (const [usuarioId, estado] of porUsuario) {
    const datas = Array.isArray(estado.datas) ? estado.datas : [];
    for (const item of datas) {
      const marco = marcoAgenda(item, hoje); if (!marco) continue;
      const id = String(item.id || `${item.data}-${item.nome || 'data'}`).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 60);
      const dedupe = `agenda:${isoDe(hoje)}:${usuarioId}:${id}:${marco.chave}`;
      if (await jaEnviado(dedupe)) continue;
      const body = textoAviso(item, marco.chave, marco.faltam, marco.ocorrencia);
      const notificacao=await prisma.notificacao.create({ data: { usuarioId, tipo: 'aviso', texto: body } }).catch(() => null);
      if(notificacao)emitToUser(usuarioId,'notif:nova',notificacao);
      if(estado.config?.notif === true)await enviarPush(usuarioId, { title: 'REDZONE', body, tag: dedupe, url: '/rotina/#tab=inicio' });
      await marcarEnviado(dedupe); enviados++;
    }
  }
  return { enviados };
}
export async function rodarPenalidadesXp(){
  const usuarios=await prisma.usuario.findMany({where:{isAdmin:false,bloqueado:false},select:{id:true,xp:true}});
  let penalizados=0;
  for(const u of usuarios){
    const novo=await aplicarPenalidadesInatividade(u.id),perda=Math.max(0,Number(u.xp||0)-Number(novo||0));
    if(!perda)continue;penalizados++;
    const config=(await prisma.userState.findUnique({where:{usuarioId_chave:{usuarioId:u.id,chave:'config'}},select:{valor:true}}).catch(()=>null))?.valor||{};
    const body=`Fechamento severo: você perdeu ${perda} XP pelas pendências de ontem e pela redução dos ganhos do dia. Para receber 100%, conclua tudo o que estiver planejado hoje.`;
    const notificacao=await prisma.notificacao.create({data:{usuarioId:u.id,tipo:'aviso',texto:`📉 ${body}`}}).catch(()=>null);
    if(notificacao)emitToUser(u.id,'notif:nova',notificacao);
    if(config?.notif===true)await enviarPush(u.id,{title:'REDZONE — Fechamento de XP',body,tag:`xp-fechamento-${isoDe(brasiliaAgora())}-${u.id}`,url:'/rotina/#tab=inicio',requireInteraction:true});
  }
  return{usuarios:usuarios.length,penalizados};
}

const CHAVE_DIA=['dom','seg','ter','qua','qui','sex','sab'];
function emJanela(agora,hora,minuto=0,janela=5){const atual=agora.getHours()*60+agora.getMinutes(),alvo=hora*60+minuto;return atual>=alvo&&atual<=alvo+janela;}
function lista(v){return Array.isArray(v)?v:[];}
function semanaTreinoAtual(semanas,iso){return lista(semanas).find(w=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(String(w?.startISO||'')))return false;const fim=somarDias(new Date(`${w.startISO}T00:00:00`),6);return w.startISO<=iso&&iso<=isoDe(fim);});}
async function avisoCompleto(usuarioId,{title,body,tag,url,requireInteraction=false}){
  if(await jaEnviado(tag))return false;
  const notificacao=await prisma.notificacao.create({data:{usuarioId,tipo:'aviso',texto:body}}).catch(()=>null);
  if(notificacao)emitToUser(usuarioId,'notif:nova',notificacao);
  await enviarPush(usuarioId,{title,body,tag,url,requireInteraction});await marcarEnviado(tag);return true;
}

// Resumos inteligentes cobrem áreas que não têm um horário próprio cadastrado.
// São poucos horários fixos, sempre deduplicados, para informar sem virar spam.
export async function rodarLembretesDiarios(){
  const agora=brasiliaAgora(),iso=isoDe(agora),dia=CHAVE_DIA[agora.getDay()];
  if(![emJanela(agora,7),emJanela(agora,13),emJanela(agora,20),emJanela(agora,21,30)].some(Boolean))return{enviados:0};
  const chaves=['config','treino:tpl','treino:weeks','treino:logs','estudo:semana','estudo:materias','estudo:logs','alim:semana','alim:agua','rotina:dias'];
  const estados=await prisma.userState.findMany({where:{chave:{in:chaves},usuario:{isAdmin:false,bloqueado:false}}}).catch(()=>[]),porUsuario=new Map();
  for(const row of estados){const x=porUsuario.get(row.usuarioId)||{};x[row.chave]=row.valor;porUsuario.set(row.usuarioId,x);}
  let enviados=0;
  for(const [usuarioId,e] of porUsuario){
    if(e.config?.notif!==true)continue;
    const semana=semanaTreinoAtual(e['treino:weeks'],iso),planoTreino=semana?.template||e['treino:tpl']||{},treinos=lista(planoTreino[dia]);
    const estudosIds=lista(e['estudo:semana']?.[dia]),materias=lista(e['estudo:materias']),estudos=estudosIds.map(id=>materias.find(m=>String(m?.id)===String(id))?.nome).filter(Boolean);
    const refeicoes=lista(e['alim:semana']?.[dia]),rotinas=lista(e['rotina:dias']?.[iso]),agua=Number(e['alim:agua']?.[iso]||0);
    const treinoFeito=!!semana?.exec?.[dia]?.done,estudoFeito=lista(e['estudo:logs']).some(x=>x?.dateISO===iso),refeicoesFeitas=refeicoes.filter(x=>x?.done===iso).length,rotinasPendentes=rotinas.filter(x=>!x?.done).length;
    if(emJanela(agora,7)){
      const partes=[];if(treinos.length)partes.push(`${treinos.length} treino(s)`);if(estudos.length)partes.push(`${estudos.length} matéria(s)`);if(refeicoes.length)partes.push(`${refeicoes.length} refeição(ões)`);if(rotinas.length)partes.push(`${rotinas.length} tarefa(s)`);
      if(partes.length&&await avisoCompleto(usuarioId,{title:'REDZONE — Seu plano de hoje',body:`Missão de hoje: ${partes.join(', ')}. Abra o app e avance.`,tag:`plano:${iso}:${usuarioId}`,url:'/rotina/#tab=inicio'}))enviados++;
    }
    if(emJanela(agora,13)&&agua<1000&&await avisoCompleto(usuarioId,{title:'REDZONE — Água',body:`Você registrou ${agua} ml hoje. Hidrate-se e atualize sua meta.`,tag:`agua-meio-dia:${iso}:${usuarioId}`,url:'/rotina/#tab=alimentacao'}))enviados++;
    if(emJanela(agora,20)){
      const pend=[];if(treinos.length&&!treinoFeito)pend.push('treino');if(estudos.length&&!estudoFeito)pend.push('estudo');if(refeicoes.length&&refeicoesFeitas<refeicoes.length)pend.push(`${refeicoes.length-refeicoesFeitas} refeição(ões)`);if(rotinasPendentes)pend.push(`${rotinasPendentes} tarefa(s)`);
      if(pend.length&&await avisoCompleto(usuarioId,{title:'REDZONE — Pendências de hoje',body:`Ainda falta: ${pend.join(', ')}. Termine o que for possível.`,tag:`pendencias:${iso}:${usuarioId}`,url:'/rotina/#tab=inicio'}))enviados++;
    }
    if(emJanela(agora,21,30)){
      const teveAtividade=treinoFeito||estudoFeito||refeicoesFeitas>0||rotinas.some(x=>x?.done)||agua>0;
      if(!teveAtividade&&await avisoCompleto(usuarioId,{title:'REDZONE — Proteja sua patente',body:'Nenhuma atividade foi registrada hoje. Ainda dá tempo de agir e evitar a perda de XP.',tag:`proteger-xp:${iso}:${usuarioId}`,url:'/rotina/#tab=inicio',requireInteraction:true}))enviados++;
    }
  }
  return{enviados};
}

// Lembretes da rotina são calculados no servidor: continuam chegando quando a
// página/PWA está fechada. O KV torna cada disparo idempotente por tarefa e slot.
export async function rodarLembretesRotina() {
  const agora=brasiliaAgora(), iso=isoDe(agora);
  const minutoAgora=agora.getHours()*60+agora.getMinutes();
  const estados=await prisma.userState.findMany({where:{chave:{in:['rotina:dias','config']},usuario:{isAdmin:false,bloqueado:false}}}).catch(()=>[]);
  const porUsuario=new Map();
  for(const row of estados){const x=porUsuario.get(row.usuarioId)||{};x[row.chave]=row.valor;porUsuario.set(row.usuarioId,x);}
  let enviados=0;
  for(const [usuarioId,estado] of porUsuario){
    const config=estado.config||{};if(config.notif!==true)continue;
    const tarefas=Array.isArray(estado['rotina:dias']?.[iso])?estado['rotina:dias'][iso]:[];
    for(const tarefa of tarefas){
      if(tarefa?.done||!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(String(tarefa?.hora||'')))continue;
      const [h,m]=tarefa.hora.split(':').map(Number), devido=h*60+m, atraso=minutoAgora-devido;
      if(atraso<0)continue;
      const tryHard=config.tryHard===true;
      const intervalo=Math.max(1,Math.ceil(Number(config.tryOpts?.intervaloS||60)/60));
      if(!tryHard&&atraso>5)continue;
      const slot=tryHard?Math.floor(atraso/intervalo):0;
      if(tryHard&&atraso%intervalo>1)continue;
      const id=String(tarefa.id||`${tarefa.hora}-${tarefa.nome||'atividade'}`).replace(/[^a-zA-Z0-9_-]/g,'').slice(0,60);
      const dedupe=`rotina-push:${iso}:${usuarioId}:${id}:${slot}`;
      if(await jaEnviado(dedupe))continue;
      const nome=String(tarefa.nome||'atividade').slice(0,160);
      const entrega=await enviarPush(usuarioId,{title:tryHard?'🔥 MODO TRY HARD':'REDZONE',body:tryHard?`PASSOU DO HORÁRIO: ${nome}. CUMPRA AGORA!`:`Hora de ${nome}.`,tag:`rotina-${usuarioId}-${id}`,url:'/rotina/#tab=rotina',requireInteraction:tryHard});
      if(entrega.enviados>0){await marcarEnviado(dedupe);enviados++;}
    }
  }
  return {enviados};
}

export async function rodarLembretesFinanceiros(){
  const agora=brasiliaAgora(),hoje=new Date(agora);hoje.setHours(0,0,0,0);const iso=isoDe(hoje),mes=iso.slice(0,7);
  const estados=await prisma.userState.findMany({where:{chave:{in:['financas:dados','config']},usuario:{isAdmin:false,bloqueado:false}}}).catch(()=>[]),porUsuario=new Map();
  for(const row of estados){const x=porUsuario.get(row.usuarioId)||{};x[row.chave]=row.valor;porUsuario.set(row.usuarioId,x)}
  let enviados=0;for(const [usuarioId,estado] of porUsuario){const contas=Array.isArray(estado['financas:dados']?.contas)?estado['financas:dados'].contas:[];for(const conta of contas){if(conta?.pago||conta?.mes!==mes)continue;const ultimo=new Date(agora.getFullYear(),agora.getMonth()+1,0).getDate(),vencimento=new Date(agora.getFullYear(),agora.getMonth(),Math.min(ultimo,Math.max(1,Number(conta.vencimento)||1)));vencimento.setHours(0,0,0,0);const faltam=Math.round((vencimento-hoje)/86400000),antecedencia=Math.max(0,Number(conta.lembrete)||0);if(faltam<0||faltam>antecedencia)continue;const id=String(conta.id||conta.nome||'conta').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,60),dedupe=`financas:${iso}:${usuarioId}:${id}`;if(await jaEnviado(dedupe))continue;const nome=String(conta.nome||'Conta').slice(0,120),body=faltam===0?`${nome} vence hoje. Marque como paga quando concluir.`:`${nome} vence em ${faltam} dia(s).`;const notificacao=await prisma.notificacao.create({data:{usuarioId,tipo:'aviso',texto:`💳 ${body}`}}).catch(()=>null);if(notificacao)emitToUser(usuarioId,'notif:nova',notificacao);if(estado.config?.notif===true)await enviarPush(usuarioId,{title:'REDZONE Finanças',body,tag:dedupe,url:'/rotina/#tab=financas',requireInteraction:faltam===0});await marcarEnviado(dedupe);enviados++}}
  return{enviados};
}

// Alarmes persistentes: o servidor envia o chamado mesmo sem uma aba aberta.
// Ao abrir o REDZONE, o toque contínuo assume até a pessoa pressionar DESLIGAR.
export async function rodarAlarmes() {
  const agora=brasiliaAgora(), iso=isoDe(agora), minutoAgora=agora.getHours()*60+agora.getMinutes();
  const estados=await prisma.userState.findMany({where:{chave:'rotina:alarmes',usuario:{isAdmin:false,bloqueado:false}}}).catch(()=>[]);
  let enviados=0;
  for(const row of estados){
    const alarmes=Array.isArray(row.valor)?row.valor:[];
    for(const alarme of alarmes){
      if(alarme?.ativo===false||!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(String(alarme?.hora||'')))continue;
      const dias=Array.isArray(alarme.dias)?alarme.dias:[];
      if(dias.length&&!dias.includes(agora.getDay()))continue;
      const [h,m]=alarme.hora.split(':').map(Number), atraso=minutoAgora-(h*60+m);
      if(atraso<0||atraso>5)continue;
      const id=String(alarme.id||alarme.hora).replace(/[^a-zA-Z0-9_-]/g,'').slice(0,60);
      const dedupe=`alarme:${iso}:${row.usuarioId}:${id}`;
      if(await jaEnviado(dedupe))continue;
      const nome=String(alarme.nome||'Alarme').slice(0,120);
      const entrega=await enviarPush(row.usuarioId,{title:`⏰ ${nome}`,body:'Abra o REDZONE e toque em DESLIGAR ALARME.',tag:`alarme-${row.usuarioId}-${id}`,url:`/rotina/#tab=rotina&alarm=${encodeURIComponent(id)}`,requireInteraction:true});
      if(entrega.enviados>0){await marcarEnviado(dedupe);enviados++;}
    }
  }
  return {enviados};
}

export function iniciarAgenda() {
  const agendarMeiaNoite=()=>{
    const agora=brasiliaAgora(),proxima=new Date(agora);proxima.setDate(proxima.getDate()+1);proxima.setHours(0,0,0,0);
    setTimeout(async()=>{await Promise.all([rodarAgenda().catch((e)=>console.error('agenda:',e)),rodarPenalidadesXp().catch((e)=>console.error('xp diário:',e))]);agendarMeiaNoite();},Math.max(1000,proxima-agora));
  };
  agendarMeiaNoite();
  // Acorda no servidor; não depende da aba aberta nem do aparelho desbloqueado.
  const tick=()=>Promise.all([
    rodarLembretesRotina().catch(e=>console.error('lembretes rotina:',e)),
    rodarLembretesFinanceiros().catch(e=>console.error('lembretes financeiros:',e)),
    rodarLembretesDiarios().catch(e=>console.error('lembretes diários:',e)),
    rodarAlarmes().catch(e=>console.error('alarmes:',e)),
  ]);
  setTimeout(tick,3000);setInterval(tick,30000);
}
