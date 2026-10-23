import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// Exercita a fila offline real da página com um servidor simulado: um 200
// `ignorada:true` precisa virar retry com versão acima da vencedora.
const html=fs.readFileSync(new URL("../../app/disciplina-v3.html",import.meta.url),"utf8");
const start=html.indexOf("function offQueue()"),end=html.indexOf("window.addEventListener(\'online\'");
assert.ok(start>=0&&end>start,'fila offline encontrada');
const queueSource=html.slice(start,end);
const queue=[{chave:'rotina:dias',valor:{x:[{id:'a',done:true}]},versao:1}];
const calls=[];
const context={
  authToken:'token',_flushando:false,_stateVersoes:{},_accountResetId:'reset',CLIENT_ID:'test-client',_serverClockOffset:0,
  Date,Math,JSON,Promise,Error,encodeURIComponent,structuredClone,
  localStorage:{getItem:()=>JSON.stringify(queue),setItem:(_k,value)=>{queue.splice(0,queue.length,...JSON.parse(value))}},
  userStorageKey:()=> 'queue',location:{reload(){}},
  novaVersao:key=>Date.now(),
  api:async(_path,options)=>{calls.push(options.body);return calls.length===1?{ok:true,ignorada:true,versao:Date.now()+10000}:{ok:true,valor:options.body.valor,versao:options.body.versao}},
  cameMap:()=> 'rotinaDias',S:{rotinaDias:{x:[{id:'a',done:true}]}}
};
vm.createContext(context);
vm.runInContext(`${queueSource};globalThis.runFlush=flushQueue;`,context);
assert.equal(await context.runFlush(),true);
assert.equal(calls.length,2,'versão antiga é reenviada');
assert.ok(calls[1].versao>calls[0].versao,'retry usa versão acima da vencedora');
assert.equal(queue.length,0,'fila limpa somente após retry aceito');
console.log('Fila offline: retry de conflito validado.');
