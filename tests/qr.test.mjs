import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {joinLink,pinFromHash} from '../public/join.js';
import {createApp} from '../server.mjs';
const qrcode=createRequire(import.meta.url)('../public/qrcode.cjs');

test('Q1 : lien du QR et lecture du code côté manette',()=>{
  const link=joinLink('https://192.168.1.242:8080/controller','335445');
  assert.equal(link,'https://192.168.1.242:8080/controller#pin=335445');
  assert.equal(pinFromHash(new URL(link).hash),'335445');
  for(const bad of ['','#pin=12345','#pin=1234567','#pin=12a456','#x=335445',undefined])assert.equal(pinFromHash(bad),null);
});

test('Q1 : la bibliothèque produit un QR lisible en taille (version ≤ 4 pour une adresse LAN)',()=>{
  const q=qrcode(0,'M');q.addData(joinLink('https://192.168.1.242:8080/controller','335445'));q.make();
  const n=q.getModuleCount();assert.ok(n>=21&&n<=33,'taille '+n);
  const patterns=[[0,0],[0,n-7],[n-7,0]];for(const [r,c] of patterns)assert.equal(q.isDark(r,c),true,'motif de repérage');
});

test('Q1 : le serveur sert la bibliothèque et le module de connexion en JavaScript',async t=>{
  const app=createApp();await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(()=>app.close());
  const base='http://127.0.0.1:'+app.server.address().port;
  for(const p of ['/qrcode.js','/join.js']){const r=await fetch(base+p);assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/text\/javascript/);}
  assert.match(await (await fetch(base+'/qrcode.js')).text(),/Kazuhiko Arase/);
});

test('Q2 : le QR n\'est affiché que pendant l\'attente des joueurs (aucun chevauchement en jeu)',()=>{
  const src=readFileSync(new URL('../public/screen.js',import.meta.url),'utf8');
  assert.match(src,/classList\.toggle\('cache',state\.phase!=='waiting'\)/);
});
