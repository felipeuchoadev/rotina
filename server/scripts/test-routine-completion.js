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
assert.match(html,/const _rotinaCheckPendencias=new Set\(\)/,'toques duplicados na mesma atividade não podem criar várias gravações simultâneas');
assert.match(html,/b\.closest\('\.rowitem'\)\?\.classList\.toggle\('done',feito\)/,'a marcação do calendário precisa aparecer imediatamente antes da resposta da rede');
assert.match(html,/b\.closest\('\.rowitem'\)\?\.classList\.toggle\('done',feito\)/g,'a lista principal também atualiza o cartão imediatamente');
assert.match(html,/setAttribute\('aria-checked',String\(feito\)\)/,'o estado otimista mantém o controle acessível sincronizado');
console.log('ROUTINE_COMPLETION_TEST=OK');
