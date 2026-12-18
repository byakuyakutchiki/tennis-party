// P1.4a — SYNTHETIC regression tests (no webcam, no phone, mock GL): clocks, phone racket
// frame, contact estimate and server diagnostics. They do not prove the real experience.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readdirSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHistory,toServer,contactEstimate,contactText} from '../public/sync-diag.js';
import {orientationQuaternion,headingInverse,racketDelta,racketAxes} from '../public/pose.js';
import {racketGeometry} from '../public/athlete3d.js';
import {createCourtRenderer} from '../public/court3d.js';
import {createPosePipeline} from '../public/pose-pipeline.js';
import {newGame,reset,setPlacement,bodyPosition,swingResult} from '../engine.mjs';
import {createApp} from '../server.mjs';
const close=(a,b,e=1e-6)=>assert.ok(Math.abs(a-b)<=e,a+' ≉ '+b);
test('history: bounded, ordered, interpolated, and refuses stale gaps',()=>{
 const h=createHistory({span:1000});
 assert.ok(h.push(0,[0,0,0]));assert.ok(h.push(100,[10,0,0]));assert.equal(h.push(100,[1,1,1]),false);
 close(h.at(25).value[0],2.5);close(h.at(25).gap,25);assert.equal(h.at(400,{maxGap:80}),null);
 assert.equal(h.at(150,{maxGap:80}).value[0],10);h.push(2000,[0,0,0]);assert.equal(h.size(),1);
 assert.deepEqual(toServer(10,{offset:5000,rtt:8}),{t:5010,uncertainty:4});assert.equal(toServer(10,null),null);
});
test('racket frame: grip calibrated at centring; yaw, raised head and face opening signed; slot side mirrored',()=>{
 for(const [alpha,gamma] of [[0,0],[73,0],[200,0],[30,60]]){
  // gamma 60: phone held tilted on its side at centring; that hold is still the neutral racket.
  const q0=orientationQuaternion({alpha,beta:0,gamma}),inv=headingInverse(q0),at=(da,db=0,dg=0)=>racketAxes(racketDelta(inv,q0,orientationQuaternion({alpha:alpha+da,beta:db,gamma:gamma+dg})),1);
  const a=at(0);
  // Neutral: shaft toward the net (−z for slot 0), face vertical (normal toward the player's right).
  close(a.shaft[0],0);close(a.shaft[1],0);close(a.shaft[2],-1);close(a.normal[0],1);close(a.normal[1],0);
  const left=at(30);assert.ok(left.shaft[0]<-.45,'turning the phone to the left points the racket to the player\'s left');
  if(gamma===0){assert.ok(at(0,40).shaft[1]>.6,'raising the phone top raises the racket head');assert.ok(Math.abs(at(0,0,35).normal[1])>.5,'rolling the phone opens the racket face');}
  const far=racketAxes(racketDelta(inv,q0,orientationQuaternion({alpha:alpha+30,beta:0,gamma})),-1);
  close(far.shaft[0],-left.shaft[0]);close(far.shaft[2],-left.shaft[2]);
 }
 assert.equal(headingInverse(orientationQuaternion({alpha:0,beta:90,gamma:0})),null,'phone pointing at the ceiling: no heading');
 assert.equal(racketAxes([0,0,0,0]),null);
});
test('racket geometry: phone frame drives the shaft; forearm fallback kept when absent',()=>{
 const wrist=[0,1,0],elbow=[0,1,.3],orient={shaft:[1,0,0],normal:[0,0,-1]};
 const g=racketGeometry(wrist,elbow,1,0,orient);close(g.head[0]-g.hand[0],.43);close(g.head[1],g.hand[1]);
 const f=racketGeometry(wrist,elbow,1,0,null);assert.ok(f.axis[2]<0,'forearm racket points forward like before');
});
test('contact estimate: lateral and height from the same racket head; depth not claimed in compact mode',()=>{
 const hand=createHistory(),ball=createHistory();hand.push(1000,[0,1,0]);hand.push(1040,[.4,1,0]);ball.push(990,[.5,1.3,0]);ball.push(1050,[.5,1.3,0]);
 const c=contactEstimate({t:1020,uncertainty:4,hand,ball,compact:true});
 assert.equal(c.status,'estimated');close(c.lateral,.3);close(c.height,.3);close(c.depth,0);assert.equal(c.depthMeasured,false);
 assert.match(contactText(c,1),/balle 30 cm à droite, 30 cm plus haut, au niveau de la raquette · profondeur du joueur fixe/);
 assert.match(contactText(c,-1),/30 cm à gauche/);
 const far=createHistory();far.push(990,[.5,1.3,-3]);far.push(1050,[.5,1.3,-3]);
 assert.match(contactText(contactEstimate({t:1020,hand,ball:far}),1),/Geste hors contact : balle encore à 3\.0 m devant \(profondeur fixe\)/);
 const lost=contactEstimate({t:1500,hand,ball});assert.equal(lost.status,'unobservable');assert.match(contactText(lost),/non observable/);
 assert.match(contactEstimate({t:1020,uncertainty:40,hand,ball}).reasons.join(),/horloge incertaine ±40/);
});
test('court renders the human racket from the phone frame (mock GL, not a physical webcam)',()=>{
 let draws=0;const gl=new Proxy({}, {get(o,k){if(k==='getShaderParameter'||k==='getProgramParameter')return ()=>true;if(k==='isContextLost')return ()=>false;if(k==='drawElements')return ()=>draws++;if(k==='uniformMatrix4fv'||k==='uniformMatrix3fv')return (l,t,a)=>assert.ok(a.every(Number.isFinite));if(k==='bufferData')return (l,a)=>assert.ok(a.every(Number.isFinite));return typeof k==='string'&&k===k.toUpperCase()?1:()=>({});}});
 globalThis.devicePixelRatio=1;try{
  const r=createCourtRenderer({getContext:()=>gl,clientWidth:960,clientHeight:540}),g=newGame();g.mode='solo';g.players=['Ludo','IA'];g.aiSlot=1;setPlacement(g,'room');reset(g);bodyPosition(g,0,1000,{depth:0});
  const pose={11:{x:-.43,y:0,z:0},12:{x:.43,y:0,z:0},14:{x:.6,y:-.4,z:.1},16:{x:.7,y:-.7,z:.3}};
  r.render(g,{tracking:true,pose,compact:true,now:1000});const forearm=draws;draws=0;
  const j=r.render(g,{tracking:true,pose,compact:true,racket:racketAxes([1,0,0,0],1),now:1033});
  assert.equal(draws,forearm,'same racket parts, other orientation');assert.ok(j[16]);
 }finally{delete globalThis.devicePixelRatio;}
});
test('pose pipeline returns the frame capture time with its result',async()=>{
 const results=[];const p=createPosePipeline({onResult:d=>results.push(d),workerFactory:()=>{throw Error('no worker');},fallbackFactory:async()=>({detectForVideo:()=>({landmarks:[],worldLandmarks:[]}),close(){}})});
 await p.start();assert.ok(p.request({readyState:2,currentTime:1},100,{capture:70}));assert.equal(results[0].extra.capture,70);p.stop();
});
async function server(t){
 const dir=mkdtempSync(join(tmpdir(),'tp14-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const app=createApp({pin:'123456',captures:pathToFileURL(dir+sep)});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(()=>app.close());
 const base='http://127.0.0.1:'+app.server.address().port,post=async(p,b)=>{const r=await fetch(base+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)});return {status:r.status,body:await r.json()};};
 const {admin}=await (await fetch(base+'/api/host')).json();
 const snap=async()=>{const c=new AbortController(),r=await fetch(base+'/api/events',{signal:c.signal}),reader=r.body.getReader();let s='';while(!s.includes('\n\n')){const {value}=await reader.read();s+=new TextDecoder().decode(value);}c.abort();return JSON.parse(s.slice(6,s.indexOf('\n\n')));};
 return {app,dir,post,admin,snap};
}
test('server: timed swing keeps the engine decision; detection time and uncertainty are traced',async t=>{
 const {app,dir,post,admin,snap}=await server(t);
 assert.equal((await post('/api/reset',{admin,mode:'solo',immersive:true})).status,200);
 const {token}=(await post('/api/join',{name:'Ludo',pin:'123456'})).body;
 assert.equal((await post('/api/trace',{admin,on:true})).status,200);
 assert.equal((await post('/api/body',{admin,position:0,depth:0,hand:'right',at:1})).status,200);
 const now=performance.now(),r=await post('/api/swing',{token,aim:0,power:.5,requestId:'00112233aabbccdd',at:now-5000-30,sent:now-5000-20,clock:{offset:5000,rtt:6}});
 assert.equal(r.body.reason,'serve');
 const s=await snap(),w=s.diag.swings.at(-1);assert.ok(Number.isFinite(s.t));assert.equal(w.requestId,'00112233aabbccdd');assert.equal(w.uncertainty,3);
 assert.ok(w.arrival-w.detect>=25&&w.arrival-w.detect<1000,'detected before arrival: '+(w.arrival-w.detect));assert.equal(w.local,10);
 // Same sequence without timing fields on a bare engine: identical decision.
 const g=newGame();g.mode='solo';g.players=['Ludo','IA'];g.aiSlot=1;setPlacement(g,'room');reset(g);bodyPosition(g,0,1000,{depth:0});assert.equal(swingResult(g,0,1000).reason,'serve');
 assert.equal((await post('/api/trace',{admin,on:false})).status,200);
 const game=readdirSync(dir).filter(f=>f.startsWith('game-')).map(f=>JSON.parse(readFileSync(join(dir,f),'utf8')));
 const ev=game.flatMap(x=>x.events).find(e=>e.kind==='swing');assert.ok(Number.isFinite(ev.detectAt));assert.equal(ev.uncertainty,3);
 void app;
});
test('server: phone racket frame relayed with its sensing time; invalid or touch poses carry none',async t=>{
 const {post,admin,snap}=await server(t);await post('/api/reset',{admin,mode:'solo',immersive:true});const {token}=(await post('/api/join',{name:'Ludo',pin:'123456'})).body;
 assert.equal((await post('/api/pose',{token,position:0,angle:0,source:'motion',at:100,q:[1,0,0,0],clock:{offset:2000,rtt:10}})).status,200);
 let s=await snap();assert.deepEqual(s.diag.racket[0].q,[1,0,0,0]);assert.equal(s.diag.racket[0].sensed,2100);assert.equal(s.diag.racket[0].uncertainty,5);
 await new Promise(r=>setTimeout(r,30));await post('/api/pose',{token,position:0,angle:0,source:'motion',q:[2,0,0,0]});s=await snap();assert.equal(s.diag.racket[0],null);
 await new Promise(r=>setTimeout(r,30));await post('/api/pose',{token,position:0,angle:0,source:'touch',q:[1,0,0,0]});s=await snap();assert.equal(s.diag.racket[0],null);
});
test('server: gesture features are bounded, rate limited and never change the game',async t=>{
 const {app,post,admin,snap}=await server(t);await post('/api/reset',{admin,mode:'solo',immersive:true});const {token}=(await post('/api/join',{name:'Ludo',pin:'123456'})).body;
 const before=JSON.stringify(app.g.score)+app.g.phase;
 const f={start:1000,peak:1080,end:1200,requestId:null,peakRotation:640,peakAccel:14,upRate:600,horizRate:120,gravityAge:16,cut:false,partial:false};
 assert.equal((await post('/api/gesture',{token,features:{...f,peak:1300}})).status,400);
 assert.equal((await post('/api/gesture',{token,features:{...f,upRate:9e9}})).status,400);
 assert.equal((await post('/api/gesture',{token,requestId:'00112233aabbccdd',features:f,clock:{offset:500,rtt:4}})).status,200);
 assert.equal((await post('/api/gesture',{token,features:f})).status,429);
 const e=(await snap()).diag.gestures.at(-1);assert.equal(e.peak,1580);assert.equal(e.requestId,'00112233aabbccdd');assert.equal(e.features.upRate,600);
 assert.equal(JSON.stringify(app.g.score)+app.g.phase,before);
 assert.equal((await post('/api/diag-label',{series:'0011223344556677',index:0,requested:'forehand',predicted:'forehand',confidence:.8})).status,403);
 assert.equal((await post('/api/diag-label',{admin,series:'0011223344556677',index:0,requested:'forehand',predicted:'forehand',confidence:.8})).body.traced,false);
 assert.equal((await post('/api/diag-label',{admin,series:'0011223344556677',index:0,requested:'lob',predicted:'forehand',confidence:.8})).status,400);
});
