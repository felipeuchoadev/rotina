import crypto from 'node:crypto';
import fs from 'node:fs';
import { prisma } from './db.js';

let cached = null;
const b64 = v => Buffer.from(v).toString('base64url');
async function accessToken() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON || (process.env.FIREBASE_SERVICE_ACCOUNT_FILE ? fs.readFileSync(process.env.FIREBASE_SERVICE_ACCOUNT_FILE,'utf8') : '');
  if (!raw) return null;
  let sa; try { sa = JSON.parse(raw); } catch { return null; }
  if (!sa.client_email || !sa.private_key || !sa.project_id) return null;
  if (cached && cached.exp > Date.now()+60000) return cached.token;
  const now = Math.floor(Date.now()/1000);
  const assertion = `${b64(JSON.stringify({alg:'RS256',typ:'JWT'}))}.${b64(JSON.stringify({iss:sa.client_email,scope:'https://www.googleapis.com/auth/firebase.messaging',aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+3600}))}`;
  const sign = crypto.createSign('RSA-SHA256'); sign.update(assertion); sign.end();
  const jwt = `${assertion}.${sign.sign(sa.private_key,'base64url')}`;
  const r = await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:jwt})});
  if (!r.ok) return null; const j=await r.json(); cached={token:j.access_token,exp:Date.now()+Number(j.expires_in||3600)*1000}; return cached.token;
}
export const fcmAtivo = !!(process.env.FIREBASE_SERVICE_ACCOUNT_JSON || process.env.FIREBASE_SERVICE_ACCOUNT_FILE);
export async function enviarFcm(usuarioId,payload) {
  const token=await accessToken(); if(!token) return {ativo:false,tentados:0,enviados:0,falhas:0,removidos:0};
  const sa=JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON || fs.readFileSync(process.env.FIREBASE_SERVICE_ACCOUNT_FILE,'utf8')); const subs=await prisma.fcmToken.findMany({where:{usuarioId}}); const out={ativo:true,tentados:subs.length,enviados:0,falhas:0,removidos:0};
  await Promise.all(subs.map(async s=>{const r=await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`,{method:'POST',headers:{authorization:`Bearer ${token}`,'content-type':'application/json'},body:JSON.stringify({message:{token:s.token,notification:{title:String(payload.title||'REDZONE'),body:String(payload.body||'')},data:Object.fromEntries(Object.entries({url:payload.url||'/rotina/',category:payload.category||'system',tag:payload.tag||''}).map(([k,v])=>[k,String(v)])),android:{priority:'HIGH',notification:{channel_id:`redzone_${payload.category||'system'}`,sound:'default'}}}})}); if(r.ok)out.enviados++; else {out.falhas++; if(r.status===404||r.status===410){await prisma.fcmToken.delete({where:{token:s.token}}).catch(()=>{});out.removidos++;}}})); return out;
}
