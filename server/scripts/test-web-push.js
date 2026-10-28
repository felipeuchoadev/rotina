import assert from 'node:assert/strict';
import fs from 'node:fs';

const ler = p => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
const rota = ler('../src/routes/push.js');
const dm = ler('../src/routes/dm.js');
const sw = ler('../../app/service-worker.js');
const html = ler('../../app/disciplina-v3.html');
const android = ler('../../android-app/android/app/src/main/java/net/redsystems/redzone/NativeNotifications.kt');

assert.match(rota, /const entrega=await enviarPush\(req\.userId/);
assert.match(rota, /res\.status\(502\)\.json\(\{erro:.*entrega/s);
assert.match(rota, /res\.status\(200\)\.json\(\{ok:true,entrega\}\)/);
assert.doesNotMatch(rota, /setTimeout|emSegundos/,'teste de push não pode esconder atraso artificial');
assert.equal((dm.match(/tipo:'dm'/g)||[]).length, 2, 'envio novo e encaminhamento identificam notificação de mensagem para todos os dispositivos');
assert.doesNotMatch(dm, /isViewingChat/,'um dispositivo vendo a conversa não silencia outro dispositivo');
assert.match(sw, /action: 'reply', title: 'Responder'/);
assert.match(sw, /e\.action === 'reply'/);
assert.match(sw, /&reply=1/);
assert.match(html, /if\(parts\.reply==='1'\)setTimeout\(\(\)=>\$\('#chatTxt'\)\?\.focus\(\),250\)/);
assert.match(android, /builder\.addAction\(R\.mipmap\.ic_launcher,"Responder",replyIntent\)/);

console.log('WEB_PUSH_TEST=OK');
