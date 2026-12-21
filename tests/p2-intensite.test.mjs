// 0177-G lot 2 (Claude) — option expérimentale « intensité », coupée par défaut : une frappe forte part plus vite et plus tendue, une
// douce plus lente, plus haute et plus courte. Vraie physique (flight), vraies routes ; repli historique exact sans option.
import {solveIntensityReturn,headToPower,INTENSITY_LAW,HEAD_RANGE} from '../public/intensity-law.js';
import {GRAVITY,NET_X,NET_HEIGHT,UNITS_PER_M,flight} from '../public/ball-physics.js';
import {newGame,reset as resetGame,setPlacement,bodyPosition} from '../engine.mjs';
import {roomLine,heldBall,launchRoom} from '../public/room-rules.js';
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
// Banc repris de tests/b1b-transport.test.mjs (ChatGPT, B1b.2), avec l'option intensité en plus.
// Network discovery only is mocked; all actual HTTP/auth/game routes are used.
mock.method(os,'networkInterfaces',()=>({}));syncBuiltinESMExports();
after(()=>{mock.restoreAll();syncBuiltinESMExports();});
const rid='0123456789abcdef',bodyKey='abcdef0123456789',clock={offset:0,rtt:4};
const q=[Math.SQRT1_2,0,0,Math.SQRT1_2];
async function bench(on=true,extra={}){
 let now=850;
 const dir=await mkdtemp(joinPath(tmpdir(),'tp-intent-test-'));
 const app=createApp({pin:'123456',clock:{manual:true,now:()=>now},captures:pathToFileURL(dir+sep),intentObservation:on,...extra});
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
// Trajectoire d'un départ : sommet, hauteur au filet, premier contact au sol (x), temps de vol — loi fermée existante.
function shot(ball,v){const s={x:ball.x,y:ball.y,z:ball.z,...v},tg=(v.vz+Math.sqrt(v.vz*v.vz+2*GRAVITY*ball.z))/GRAVITY,tn=(NET_X-ball.x)/v.vx;
 return {speed:Math.abs(v.vx)/UNITS_PER_M,apex:(ball.z+Math.max(0,v.vz)**2/(2*GRAVITY))/UNITS_PER_M,net:flight(s,tn).z,land:flight(s,tg).x,time:tg};}
const start=slot=>({x:slot===0?60:900,y:270,z:50});
test('Intensité (loi) : douce 11 m/s, haute et courte ; forte 22 m/s, tendue et profonde ; toujours au-dessus du filet, dans le court, cadrée (sommet ≤ 3,6 m) ; J1/J2',()=>{
 for(const slot of [0,1]){const dir=slot===0?1:-1,b=start(slot),soft=shot(b,solveIntensityReturn(b,slot,{aim:0,power:0})),hard=shot(b,solveIntensityReturn(b,slot,{aim:0,power:1}));
  assert.ok(Math.abs(soft.speed-INTENSITY_LAW.minSpeed)<1e-9&&Math.abs(hard.speed-INTENSITY_LAW.maxSpeed)<1e-9);
  assert.ok(soft.time>hard.time*1.5,'temps de vol nettement plus long en douceur : '+soft.time.toFixed(2)+' / '+hard.time.toFixed(2)+' s');
  assert.ok(soft.apex>hard.apex+1,'douce plus haute');assert.ok(soft.apex<=3.6&&hard.apex<=3.6,'cadrée : '+soft.apex.toFixed(2));
  for(const s of [soft,hard]){assert.ok(s.net>NET_HEIGHT+4,'passe le filet : '+(s.net/40).toFixed(2)+' m');assert.ok(dir*(s.land-NET_X)>0&&dir*(s.land-NET_X)<475,'rebond dans le court adverse');}
  assert.ok(dir*(soft.land-NET_X)<dir*(hard.land-NET_X)-150,'douce plus courte');
  if(slot===0)console.log('[intensité] douce '+soft.speed+' m/s, sommet '+soft.apex.toFixed(2)+' m, vol '+soft.time.toFixed(2)+' s · forte '+hard.speed+' m/s, sommet '+hard.apex.toFixed(2)+' m, vol '+hard.time.toFixed(2)+' s');}
 for(const bad of [[start(0),2,{aim:0,power:.5}],[start(0),0,{aim:2,power:.5}],[start(0),0,{aim:0,power:1.2}],[{x:600,y:270,z:50},0,{aim:0,power:.5}],[{x:60,y:270,z:0},0,{aim:0,power:.5}]])assert.equal(solveIntensityReturn(...bad),null);
 assert.equal(headToPower(HEAD_RANGE.min),0);assert.equal(headToPower(HEAD_RANGE.max),1);assert.equal(headToPower(30),1);assert.equal(headToPower(NaN),null);
});
function game(i,exp){const g=newGame();if(exp)g.exp={intensity:true};g.mode='solo';g.players=['A','B'];g.aiSlot=1-i;setPlacement(g,'room');resetGame(g);bodyPosition(g,0,2000,{depth:1});g.phase='playing';return g;}
const incoming=(g,i)=>{const dir=i===0?1:-1;g.ball={...heldBall(g,i),x:roomLine(g,i),z:50,vx:-dir*440,vy:0,vz:0,bounces:1,hitter:1-i};};
test('Intensité (moteur) : option coupée = loi historique à l’identique ; option active = loi d’intensité pour le renvoi humain ; IA, service, entraînement inchangés ; la remise à zéro garde l’option',()=>{
 for(const i of [0,1]){
  const off=game(i,false),ref=game(i,false);incoming(off,i);incoming(ref,i);assert.equal(swingResult(off,i,2000,.2,.7).reason,'return');launchRoom(ref,i,.2,.7,'return');assert.deepEqual(off.ball,ref.ball,'historique exact');
  const on=game(i,true);incoming(on,i);const b={...on.ball};assert.equal(swingResult(on,i,2000,.2,.7).reason,'return');
  const v=solveIntensityReturn(b,i,{aim:.2,power:.7});assert.deepEqual(on.ball,{x:b.x,y:b.y,z:b.z,...v,bounces:0,hitter:i});
  const ai=game(i,true),air=game(i,false);for(const g of [ai,air]){const dir=i===0?1:-1;g.ball={...heldBall(g,1-i),x:roomLine(g,1-i),z:50,vx:dir*440,vy:0,vz:0,bounces:1,hitter:i};swingResult(g,1-i,2000,.1,.36);}
  const {exp,...aiState}=ai;assert.deepEqual(aiState,air,'IA inchangée');
  const sv=game(i,true),svr=game(i,false);for(const g of [sv,svr]){g.phase='ready';g.serve=i;swingResult(g,i,2000,0,.5);}const {exp:e2,...svState}=sv;assert.deepEqual(svState,svr,'service inchangé');
  const tr=game(i,true),trr=game(i,false);for(const g of [tr,trr]){g.training={kind:'forehand',ball:true};incoming(g,i);swingResult(g,i,2000,.2,.7);}const {exp:e3,...trState}=tr;assert.deepEqual(trState,trr,'entraînement inchangé');
  const r=game(i,true);resetGame(r);assert.deepEqual(r.exp,{intensity:true});}
});
// Rapport CONFIRMÉ avant sa réception (0179-G §1) : pic 1010, confirmé 1025, reçu 1030 — et avant le départ de la balle.
const report=(requestId,peakAt,headSpeed,extra={})=>({requestId,seq:1,reason:'peak',armedAt:peakAt-150,peakAt,confirmedAt:peakAt+15,rotDeg:900,yawDeg:400,vUp:0,vH:headSpeed,headSpeed,screen:1,timed:true,...extra});
async function heldWith(headSpeed,extra,{kind='peak',training=false,passage=false}={}){const b=await bench(true,extra);
 try{if(training)assert.equal((await b.post('/api/practice',{admin:b.host.admin,action:'start',kind:'forehand',ball:true})).status,200);
  await b.setup();b.ball(190);b.time(1000);
  assert.equal((await b.phone('/api/swing',{requestId:rid,at:1000,clock,aim:0,power:.5,intentFeatures:null})).reason,'held');
  if(passage)b.app.g.strokeSeq++;// un autre coup est passé depuis : la frappe gardée n'est plus celle du passage en cours
  if(headSpeed!==null){b.time(1030);assert.equal((await b.phone('/api/racket-peak',{requestId:rid,report:report(rid,1010,headSpeed,{reason:kind}),clock})).reason,'admis');assert.ok(b.app.g.held[0],'reçu AVANT le départ');}
  for(let n=1;n<=12&&!b.app.g.strokes[0];n++){b.time(1030+n*25);await b.arm(1030+n*25);b.app.tick();}
  if(passage)return b.app.g.held[0]===null?'oubliée':'?';assert.equal(b.app.g.strokes[0]?.kind,'return');return Math.abs(b.app.g.ball.vx)/UNITS_PER_M;}finally{await b.close();}}
test('Intensité (vraies routes) : même frappe gardée, raquette douce → balle lente, raquette forte → balle rapide ; sans option ou sans rapport → loi historique',async()=>{
 const soft=await heldWith(2,{expIntensity:true}),hard=await heldWith(11,{expIntensity:true});
 assert.ok(Math.abs(soft-INTENSITY_LAW.minSpeed)<1e-9&&Math.abs(hard-INTENSITY_LAW.maxSpeed)<1e-9,soft+' / '+hard);
 const off=await heldWith(11,{}),noReport=await heldWith(null,{expIntensity:true});
 assert.ok(Math.abs(off-(425+.5*145)/UNITS_PER_M)<1e-9,'option coupée : historique');assert.equal(noReport,INTENSITY_LAW.minSpeed+.5*(INTENSITY_LAW.maxSpeed-INTENSITY_LAW.minSpeed),'sans rapport : puissance G1 (0,5) exactement');
 const timeout=await heldWith(11,{expIntensity:true},{kind:'timeout'});assert.equal(timeout,noReport,'un rapport « timeout » ne change pas la puissance');
 const training=await heldWith(11,{expIntensity:true},{training:true});assert.equal(training,(425+.5*145)/UNITS_PER_M,'entraînement : loi et puissance historiques');
 console.log('[intensité] frappe gardée : raquette douce → '+soft+' m/s · forte → '+hard+' m/s · option coupée → '+off.toFixed(2)+' m/s');
});
test('0179-G §2 cadrage : sur TOUTES les positions de frappe possibles, le sommet reste ≤ 3,6 m et la cible est dans le court ; vraies fautes au filet conservées',()=>{
 let n=0,capped=0,net=0;
 for(const slot of [0,1])for(let x=-230;x<=300;x+=10)for(const z of [2,8,30,50,80,126])for(const aim of [-1,0,1])for(const power of [0,.25,.5,.75,1]){
  const dir=slot===0?1:-1,b={x:slot===0?x:960-x,y:270,z},v=solveIntensityReturn(b,slot,{aim,power});if(!v)continue;n++;
  const s=shot(b,v);assert.ok(s.apex<=INTENSITY_LAW.apexMax+1e-9,JSON.stringify({slot,x,z,power,apex:s.apex}));
  if(s.speed>INTENSITY_LAW.minSpeed+power*(INTENSITY_LAW.maxSpeed-INTENSITY_LAW.minSpeed)+1e-9)capped++;if(s.net<NET_HEIGHT)net++;}
 const v=solveIntensityReturn({x:300,y:270,z:8},0,{aim:0,power:1}),f=shot({x:300,y:270,z:8},v);assert.ok(f.net<NET_HEIGHT,'balle basse frappée fort près du filet : vraie faute, non corrigée ('+(f.net/40).toFixed(2)+' m)');
 const back=solveIntensityReturn({x:-100,y:270,z:50},0,{aim:0,power:0}),bs=shot({x:-100,y:270,z:50},back);assert.ok(Math.abs(bs.apex-3.6)<1e-9&&bs.speed>11,'fond du court, douce : 3,6 m, un peu plus vite ('+bs.speed.toFixed(1)+' m/s)');
 console.log('[cadrage] '+n+' départs · sommet ≤ 3,6 m partout · '+capped+' douces relevées pour rester cadrées · '+net+' vraies fautes au filet (balles basses)');
});
