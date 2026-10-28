import assert from 'node:assert/strict';
import { avaliarDiaPlanejado, calcularEventosXp, calcularFechamentoDia, penalidadeInatividadePorPatente } from '../src/lib/xp-ledger.js';
import { rankOf } from '../src/lib/xp.js';

const dia='2026-09-02';
const rotinaAntes={ [dia]:[{id:'r1',nome:'Ler',hora:'08:00',done:false}] };
const rotinaFeita={ [dia]:[{id:'r1',nome:'Ler',hora:'08:00',done:true,updatedAt:1_788_342_400_000}] };
const ganhoRotina=calcularEventosXp('rotina:dias',rotinaAntes,rotinaFeita);
assert.equal(ganhoRotina.length,1);
assert.equal(ganhoRotina[0].pontos,10);
assert.match(ganhoRotina[0].descricao,/Ler \(08:00\)/);
const perdaRotina=calcularEventosXp('rotina:dias',rotinaFeita,rotinaAntes);
assert.equal(perdaRotina[0].pontos,-10);

const estudo=calcularEventosXp('estudo:logs',[],[{materia:'Português, Inglês',ativoMs:120_000,conteudos:['c1','c1'],conteudoRefs:[{materiaId:'p',conteudoId:'c1',nome:'Gramática → Acentuação'}]}]);
assert.deepEqual(estudo.map(x=>x.pontos),[4,40], 'tempo e conteúdo devem gerar lançamentos separados e sem duplicar conteúdo');
assert.match(estudo[1].descricao,/Gramática → Acentuação/,'o XP de uma sessão com várias matérias mantém o nome legível do assunto');
assert.equal(calcularEventosXp('estudo:logs',[],[{materiaId:'p',ativoMs:59_999,conteudos:[]}]).length,0,'tempo abaixo de um minuto não pontua');
assert.deepEqual(calcularEventosXp('estudo:logs',[],[{materiaId:'p',ativoMs:60_000,conteudos:[]}]).map(x=>x.pontos),[2],'cada minuto completo de estudo vale 2 XP');
assert.deepEqual(calcularEventosXp('estudo:logs',[],[{materiaId:'p',ativoMs:0,conteudos:['c1','c2'],conteudoRefs:[{materiaId:'p',conteudoId:'c1',nome:'Assunto 1'},{materiaId:'p',conteudoId:'c2',nome:'Assunto 2'}]}]).map(x=>x.pontos),[40,40],'cada assunto novo selecionado gera XP uma única vez');
const treino=calcularEventosXp('treino:logs',[],[{nome:'Corrida',ativoMs:120_000}]);
assert.deepEqual(treino.map(x=>x.pontos),[2]);
assert.equal(calcularEventosXp('treino:logs',[],[{nome:'Curto',ativoMs:59_999}]).length,0);

const aguaAntes={ [dia]:2499 }, aguaMeta={ [dia]:2500 };
assert.equal(calcularEventosXp('alim:agua',aguaAntes,aguaMeta,{metaAgua:2500})[0].pontos,15);
assert.equal(calcularEventosXp('alim:agua',aguaMeta,aguaAntes,{metaAgua:2500})[0].pontos,-15);
assert.equal(calcularEventosXp('alim:agua',aguaMeta,{[dia]:3000},{metaAgua:2500}).length,0);
assert.deepEqual([0,8000,40000,150000].map(penalidadeInatividadePorPatente),[70,100,150,250]);
assert.equal(rankOf(-1).id,'bizonho');
assert.equal(rankOf(-99999).name,'BIZONHO');

const refeicao=calcularEventosXp('alim:semana',{qua:[{id:'a',nome:'Almoço',done:null}]},{qua:[{id:'a',nome:'Almoço',done:dia}]});
assert.equal(refeicao[0].pontos,10);
const semana={id:'w',startISO:'2026-08-31',template:{qua:[{id:'e1'},{id:'e2'}]},exec:{qua:{done:true,at:1_788_342_400_000}}};
assert.equal(calcularEventosXp('treino:weeks',[{...semana,exec:{}}],[semana])[0].pontos,20);

const avaliacao=avaliarDiaPlanejado({
  'rotina:dias':{[dia]:[{id:'r1',done:true},{id:'r2',done:false}]},
  'treino:weeks':[semana],
  'estudo:semana':{qua:['m1']},'estudo:logs':[{dateISO:dia,materiaId:'m1'}],
  'alim:semana':{qua:[{id:'a',done:null}]},'alim:agua':{[dia]:2500},
},{metaAgua:2500},dia);
assert.equal(avaliacao.total,7);
assert.equal(avaliacao.feitos,5);
assert.equal(avaliacao.pendentes.length,2);
assert.equal(avaliacao.penalidade,20);

const dez={total:10,feitos:9,pendentes:[{peso:10}],penalidade:10};
assert.deepEqual(calcularFechamentoDia(dez,90,160),{ganhos:90,reducaoGanhos:45,penalidadePendencias:10,perdaTotal:55,saldoDoDia:35});
assert.equal(calcularFechamentoDia({...dez,feitos:10,pendentes:[],penalidade:0},90,160).perdaTotal,0);
const treinoGlobal=calcularEventosXp('treino:weeks',[{id:'wg',exec:{}}],[{id:'wg',exec:{qua:{done:true,at:1_788_342_400_000}}}],{treinoTemplate:{qua:[{id:1},{id:2},{id:3}]}});
assert.equal(treinoGlobal[0].pontos,30);

console.log('XP_LEDGER_TEST=OK');
