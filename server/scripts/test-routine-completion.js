import assert from 'node:assert/strict';
import { aplicarConclusaoRotina } from '../src/lib/routine-completion.js';
import fs from 'node:fs';

const dia='2026-10-06';
const atual={
  [dia]:[
    {id:'a',nome:'Rezar',done:false,updatedAt:4102444800000}, // aparelho com relógio décadas adiantado
    {id:'b',nome:'Alongar',done:false,updatedAt:10},
  ],
  '2026-10-07':[{id:'c',nome:'Futuro',done:false}],
};
const marcado=aplicarConclusaoRotina(atual,dia,'a',true,1791300000000);
assert.equal(marcado[dia][0].done,true,'a marcação atual deve vencer updatedAt local adiantado');
assert.equal(marcado[dia][0].doneAt,1791300000000,'o instante vem do servidor');
assert.equal(marcado[dia][1].done,false,'outras atividades do mesmo dia permanecem intactas');
assert.equal(marcado['2026-10-07'][0].done,false,'outros dias permanecem intactos');
assert.equal(atual[dia][0].done,false,'a operação não altera a cópia de entrada');
const desmarcado=aplicarConclusaoRotina(marcado,dia,'a',false,1791300001000);
assert.equal(desmarcado[dia][0].done,false,'desmarcação explícita funciona');
assert.equal('doneAt' in desmarcado[dia][0],false,'remove metadados de conclusão');
assert.equal(aplicarConclusaoRotina(atual,dia,'ausente',true),null,'ID desconhecido não altera o estado');
const html=fs.readFileSync(new URL('../../app/disciplina-v3.html',import.meta.url),'utf8');
assert.match(html,/const _rotinaCheckPendencias=new Map\(\)/,'toques repetidos precisam permanecer contados até todas as gravações terminarem');
assert.match(html,/b\.closest\('\.rowitem'\)\?\.classList\.toggle\('done',feito\)/,'a marcação do calendário precisa aparecer imediatamente antes da resposta da rede');
assert.match(html,/b\.closest\('\.rowitem'\)\?\.classList\.toggle\('done',feito\)/g,'a lista principal também atualiza o cartão imediatamente');
assert.match(html,/setAttribute\('aria-checked',String\(feito\)\)/,'o estado otimista mantém o controle acessível sincronizado');
assert.match(html,/enfileirarConclusaoRotina\(\{data:iso,id:String\(a\.id\),feito:!!feito,updatedAt:solicitadaEm\}\)/,'o check-in é persistido localmente antes de aguardar a rede');
assert.match(html,/localStorage\.setItem\(userStorageKey\('routine-check-queue'\)/,'check-ins pendentes sobrevivem à navegação e ao fechamento do app');
assert.match(html,/function flushRotinaCheckQueue\(\)/,'a fila é sincronizada ao reconectar');
assert.match(html,/mudou&&!_rotinaCheckPendencias\.size&&\$\('#rotinaList'\)/,'o polling de sincronização não pode redesenhar a rotina sem mudanças');
assert.match(html,/chave==='rotina:dias'&&rotinaCheckQueue\(\)\.length/,'a reconciliação periódica não pode substituir check-ins ainda não enviados');
assert.match(html,/reaplicarFilaRotinaLocal\(\);/,'check-ins pendentes são restaurados ao reabrir o app');
assert.match(html,/startClock\(\).*flushRotinaCheckQueue\(\)/,'a sincronização começa assim que a sessão abre');
const s=html.indexOf('const _rotinaCheckPendencias=new Map();');
const e=html.indexOf('async function salvarConclusaoAtividadeRotina',s);
const merge=new Function(`${html.slice(s,e)};return {pendencias:_rotinaCheckPendencias,iniciarRotinaPendente,finalizarRotinaPendente,mesclarConclusoesPendentes};`)();
const estadoServidor={[dia]:[{id:'a',done:true,doneDate:dia,doneAt:50,updatedAt:50},{id:'b',done:false,updatedAt:40}]};
const estadoLocal={[dia]:[{id:'a',done:true,doneDate:dia,doneAt:50,updatedAt:50},{id:'b',done:true,doneDate:dia,doneAt:60,updatedAt:60}]};
merge.iniciarRotinaPendente(`${dia}:b`);merge.iniciarRotinaPendente(`${dia}:b`);
assert.equal(merge.pendencias.get(`${dia}:b`),2,'toques repetidos são enfileirados sem perder o estado mais recente');
assert.equal(merge.mesclarConclusoesPendentes(estadoServidor,estadoLocal)[dia][1].done,true,'a resposta da primeira atividade não apaga outra marcação ainda pendente');
merge.finalizarRotinaPendente(`${dia}:b`);
assert.equal(merge.pendencias.get(`${dia}:b`),1,'a pendência permanece enquanto a segunda gravação aguarda');
estadoLocal[dia][1].done=false;delete estadoLocal[dia][1].doneDate;delete estadoLocal[dia][1].doneAt;
assert.equal(merge.mesclarConclusoesPendentes(estadoServidor,estadoLocal)[dia][1].done,false,'o segundo toque pode desfazer imediatamente a primeira marcação');
merge.finalizarRotinaPendente(`${dia}:b`);
console.log('ROUTINE_COMPLETION_TEST=OK');
