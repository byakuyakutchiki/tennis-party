import test,{mock,after} from 'node:test';
import os from 'node:os';
import {syncBuiltinESMExports} from 'node:module';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdtemp,readdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join as joinPath,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createApp} from '../server.mjs';
import {createStrokeFeatures} from '../public/stroke-features.js';
import {createIntentTransport} from '../intent-transport.mjs';
import {swingResult} from '../engine.mjs';
// Banc repris à l'identique de tests/b1b-transport.test.mjs (ChatGPT, B1b.2) : vraies routes HTTP, horloge manuelle.
// Network discovery only is mocked; all actual HTTP/auth/game routes are used.
mock.method(os,'networkInterfaces',()=>({}));syncBuiltinESMExports();
after(()=>{mock.restoreAll();syncBuiltinESMExports();});
const rid='0123456789abcdef',bodyKey='abcdef0123456789',clock={offset:0,rtt:4};
const q=[Math.SQRT1_2,0,0,Math.SQRT1_2];
async function bench(on=true){
 let now=850;
 const dir=await mkdtemp(joinPath(tmpdir(),'tp-intent-test-'));
 const app=createApp({pin:'123456',clock:{manual:true,now:()=>now},captures:pathToFileURL(dir+sep),intentObservation:on});
 app.server.listen(0,'127.0.0.1');await once(app.server,'listening');
 const url='http://127.0.0.1:'+app.server.address().port;
 const get=async path=>(await fetch(url+path)).json();
 const post=async(path,data)=>{const r=await fetch(url+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});return {status:r.status,...await r.json()};};
 const host=await get('/api/host');assert.equal(typeof host.admin,'string',JSON.stringify(host));
 await post('/api/reset',{admin:host.admin,mode:'solo',immersive:true});
 const j=await post('/api/join',{pin:'123456',name:'test'});
 let epoch=j.intentObservation?.epoch;
 const phone=async(path,data={})=>{const r=await post(path,{token:j.token,intentEpoch:epoch,intentGrip:1,intentTimed:true,intentDetectTimed:true,...data});if(r.intentObservation)epoch=r.intentObservation.epoch;return r;};
 const arm=async(t,source='capture',extra={})=>{
  const z=-4*(t-980)/1000;
  return post('/api/body',{admin:host.admin,position:0,depth:0,hand:'right',at:now,intentEpoch:epoch,intentBodyKey:bodyKey,
   intentArm:[{t,source,uncertainty:2,wrist:[.45,1.1,z],elbow:[.45,.88,z+.12],...extra}]});
 };
 const pose=async(t,extra={})=>phone('/api/pose',{position:0,angle:0,source:'motion',at:t,intentAt:t,q,grip:1,clock,...extra});
 const time=t=>{now=t;};
 async function setup(source='capture'){
  time(860);await arm(860);assert.equal((await pose(860)).status,200);
  for(const t of [900,940,980]){time(t);assert.equal((await pose(t)).status,200);assert.equal((await arm(t,source)).status,200);}
 }
 const feature=(end=1000,peak=980)=>({start:900,peak,end,peakRotation:520,peakAccel:22,partial:false});
 const ball=(depth=120)=>{const g=app.g;g.phase='playing';g.ball={x:g.depths[0]+depth,y:270,z:50,vx:-400,vy:0,vz:0,bounces:1,hitter:1};};
 async function close(){assert.deepEqual(await readdir(dir),[]);const end=once(app.server,'close');app.close();await end;await rm(dir,{recursive:true,force:true});}
 return {app,post,phone,pose,arm,setup,time,feature,ball,close,host,epoch:()=>epoch};
}
// Échauffement avec le coach (Claude, 0174-C) : le coup DEMANDÉ sert d'étiquette dans le journal passif ; aucun effet sur le jeu.
const practice=(b,extra)=>b.post('/api/practice',{admin:b.host.admin,action:'start',kind:'forehand',ball:true,...extra});
test('Échauffement : la frappe faite pendant « ton coup droit » est rangée sous drive pour B1a, position et face ; bilan à la TV',async()=>{
 const b=await bench();
 try{
  // Le démarrage d'un exercice remet le journal à zéro (code existant) : les flux du geste arrivent après.
  assert.equal((await practice(b,{warmup:'drive'})).status,200);assert.equal(b.app.g.training.warmup,'drive');await b.setup();
  b.ball();b.time(1000);
  assert.equal((await b.phone('/api/swing',{at:1000,clock,requestId:rid,intentFeatures:b.feature(),aim:.2,power:.7})).reason,'return');
  const w=b.app.intentStats().warmup.drive;assert.equal(w.n,1);assert.equal(w.b1a.drive,1,'B1a a reconnu le coup droit');
  for(const k of ['position','face'])assert.equal(Object.values(w[k]).reduce((a,v)=>a+v,0),1,k+' compté une fois');
  const r=await b.post('/api/warmup-results',{admin:b.host.admin});assert.equal(r.status,200);assert.equal(r.enabled,true);assert.deepEqual(r.warmup,{drive:w});
  assert.ok(!JSON.stringify(r).includes(rid),'rien d’identifiant');
  assert.equal((await b.post('/api/warmup-results',{admin:'x'})).status,403,'hôte seulement');
 }finally{await b.close();}
});
test('Échauffement : étiquette sans effet sur le jeu (même réponse, même état hors étiquette) ; étiquettes invalides refusées ; journal coupé → bilan vide',async()=>{
 const a=await bench(),c=await bench(),off=await bench(false);
 try{
  assert.equal((await practice(a,{warmup:'lob'})).status,200);assert.equal((await practice(c,{})).status,200);
  for(const b of [a,c,off])await b.setup();
  for(const b of [a,c]){b.ball();b.time(1000);}
  const payload={at:1000,clock,requestId:rid,intentFeatures:a.feature(),aim:.2,power:.7};
  assert.deepEqual(await a.phone('/api/swing',payload),await c.phone('/api/swing',payload));
  const {training:ta,...ga}=a.app.g,{training:tc,...gc}=c.app.g;assert.deepEqual(ga,gc);const {warmup,...rest}=ta;assert.equal(warmup,'lob');assert.deepEqual(rest,tc);
  for(const bad of [{warmup:'volley'},{warmup:'lob',ball:false},{warmup:'lob',contact:{D:0}}])assert.equal((await practice(a,bad)).status,400,JSON.stringify(bad));
  assert.deepEqual(await off.post('/api/warmup-results',{admin:off.host.admin}),{status:200,enabled:false,warmup:null,racket:null,phone:[null,null]});
 }finally{await a.close();await c.close();await off.close();}
});
test('Échauffement : une frappe que le journal ne peut pas relier reste COMPTÉE (inconnue pour les trois méthodes), jamais oubliée',async()=>{
 const b=await bench();
 try{
  await b.setup();assert.equal((await practice(b,{warmup:'smash'})).status,200);// remise à zéro APRÈS les flux : frappe non reliable
  b.ball();b.time(1000);assert.equal((await b.phone('/api/swing',{at:1000,clock,requestId:rid,intentFeatures:b.feature(),aim:0,power:.5})).reason,'return');
  const w=b.app.intentStats().warmup.smash;assert.equal(w.n,1);for(const k of ['b1a','position','face'])assert.equal(w[k].unknown,1,k);
 }finally{await b.close();}
});
test('Échauffement (page TV) : bouton, enchaînement cuillère → coup droit → smash, étiquette envoyée au démarrage, un essai compté par verdict, « Retour » l’arrête',async()=>{
 const {readFileSync}=await import('node:fs'),src=p=>readFileSync(new URL('../public/'+p,import.meta.url),'utf8'),js=src('play.js');
 assert.ok(src('play.html').includes('id="warmupStart"'));
 assert.ok(js.includes("const WARMUP_STEPS=[{label:'lob',kind:'forehand'")&&js.includes("{label:'drive',kind:'forehand'")&&js.includes("{label:'smash',kind:'smash'")&&js.includes('WARMUP_BALLS=5'));
 assert.ok(js.includes("...(warm?{warmup:WARMUP_STEPS[warm.i].label}:{})"),'étiquette au démarrage de chaque exercice');
 assert.ok(js.includes("if(r==='verdict'){beep(s.verdict.success);warmAttempt();}"),'un essai par verdict');
 assert.ok(js.includes("training=null;warm=null;"),'Retour arrête l’échauffement');
 assert.ok(js.includes("post('/api/warmup-results',{})"),'bilan demandé au serveur à la fin');
});
