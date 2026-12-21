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
test('B1b.2 opt-in HTTP routes link exact engine direct return to three synthetic timestamped streams; default off is equal',async()=>{
 const off=await bench(false),on=await bench();
 try{
  await off.setup();await on.setup();for(const b of [off,on]){b.ball();b.time(1000);}
  const payload={at:1000,clock,requestId:rid,intentFeatures:on.feature(),aim:.2,power:.7};
  const a=await off.phone('/api/swing',payload),b=await on.phone('/api/swing',payload);
  assert.deepEqual(a,b);assert.equal(b.reason,'return');assert.deepEqual(off.app.g,on.app.g);
  assert.equal(off.app.intentStats,undefined);
  assert.equal((await off.phone('/api/intent-features',{requestId:rid,features:off.feature(),clock})).status,404);
  const stats=on.app.intentStats();assert.equal(stats.returns,1);assert.equal(stats.known,1);assert.equal(stats.captureBacked,1);
  assert.equal(stats.last.intent,'drive');assert.equal(stats.last.quality.bracketMs,40);
  assert.equal(stats.last.quality.lastAgeMs,20);
  assert.ok(!JSON.stringify(stats).includes(rid));
 }finally{await off.close();await on.close();}
});
test('B1b.2 held release uses original request and causal preview; late features cannot rewrite result',async()=>{
 const b=await bench();
 try{
  await b.setup();b.ball(190);b.time(1000);
  assert.equal((await b.phone('/api/swing',{requestId:rid,at:1000,clock,aim:0,power:.5,intentFeatures:null})).reason,'held');
  assert.equal(b.app.intentStats().returns,0);
  b.time(1020);await b.phone('/api/intent-features',{requestId:rid,features:b.feature(1020),clock});
  for(let n=1;n<=12&&!b.app.intentStats().returns;n++){b.time(1020+n*25);await b.arm(1020+n*25);b.app.tick();}
  const s=b.app.intentStats();assert.equal(s.returns,1);assert.equal(s.last.kind,'held');assert.equal(s.last.intent,'drive');
  b.time(1500);await b.phone('/api/intent-features',{requestId:rid,features:b.feature(1500,1500),clock});
  assert.deepEqual(b.app.intentStats(),s);
 }finally{await b.close();}
});
test('B1b.2 inference-only camera is treated as dated loss, not as evidence; existing return still happens',async()=>{
 const b=await bench();try{
  await b.setup('inference');b.ball();b.time(1000);
  assert.equal((await b.phone('/api/swing',{requestId:rid,at:1000,clock,intentFeatures:b.feature()})).reason,'return');
  const s=b.app.intentStats();assert.equal(s.known,0);assert.equal(s.captureBacked,0);assert.equal(s.unknown,1);
 }finally{await b.close();}
});
test('B1b.2 stale scope and wrong grip do not resurrect samples/tickets; default arbitration preserved',async()=>{
 const b=await bench();try{
  await b.setup();const previous=b.epoch();b.time(1020);await b.pose(1020,{grip:2,intentGrip:2});
  assert.notEqual(b.epoch(),previous);
  b.time(1050);b.ball();
  assert.equal((await b.phone('/api/swing',{intentEpoch:previous,intentGrip:1,requestId:rid,at:1050,clock,intentFeatures:b.feature(1050)})).reason,'return');
  assert.equal(b.app.intentStats().unlinked,1);
  assert.equal(b.app.intentStats().known,0);
  assert.equal((await b.post('/api/intent-features',{token:'wrong',requestId:rid,clock,features:b.feature()})).status,403);
 }finally{await b.close();}
});
test('B1b.2 early peek is read-only and marks untrusted phone timestamps without changing legacy features',()=>{
 const make=()=>createStrokeFeatures(),a=make(),b=make();
 const sample=(t,active,timed=true)=>({t,timed,acceleration:{x:active?20:0,y:0,z:0},rotationRate:{alpha:active?520:0,beta:0,gamma:0}});
 for(const c of [a,b]){c.update(sample(900,true));c.tag(rid);}
 const peek=b.peek();assert.equal(peek.requestId,rid);assert.equal(peek.provisional,true);assert.equal(peek.end,900);assert.equal(peek.timed,true);
 peek.peak=0;assert.equal(b.peek().peak,900);
 a.update(sample(940,true));b.update(sample(940,true,false));assert.equal(b.peek().timed,false);
 assert.deepEqual(a.update(sample(980,false)),b.update(sample(980,false)));assert.equal(b.peek(),null);
 assert.equal(a.lastTimed(),true);assert.equal(b.lastTimed(),false);
});
test('B1b.2 same-time packets arriving after accepted launch cannot repair missing evidence',async()=>{
 const b=await bench(false),tr=createIntentTransport(b.app.g);
 try{
  await b.setup();b.ball();b.time(1000);
  const scope=()=>({intentEpoch:tr.meta().epoch,intentGrip:1,clock,intentTimed:true,intentDetectTimed:true});
  for(const t of [900,940,980]){
   tr.pose({...scope(),grip:1,intentAt:t},0,1,t,q);
   const z=-4*(t-980)/1000;
   tr.body({...scope(),intentBodyKey:bodyKey,hand:'right',intentArm:[{t,source:'capture',uncertainty:2,wrist:[.45,1.1,z],elbow:[.45,.88,z+.12]}]},t);
  }
  const ticket=tr.ticket({...scope(),requestId:rid,intentFeatures:null},0,1,1000,1000);
  assert.ok(ticket);
  assert.equal(swingResult(b.app.g,0,1000,0,.5,ticket).reason,'return');tr.schedule();
  tr.ingest({...scope(),requestId:rid,features:b.feature()},0,1,1000);
  const s=tr.stats();assert.equal(s.returns,1);assert.equal(s.unknown,1);assert.equal(s.known,0);
 }finally{tr.close();await b.close();}
});
test('B1b.2 browser fallback timestamps cannot be reported as true motion evidence',async()=>{
 const b=await bench();try{
  await b.setup();b.ball();b.time(1000);
  assert.equal((await b.phone('/api/swing',{requestId:rid,at:1000,clock,intentTimed:false,intentFeatures:b.feature()})).reason,'return');
  const s=b.app.intentStats();assert.equal(s.known,0);assert.equal(s.unknown,1);
 }finally{await b.close();}
});
test('B1b.2 REC start invalidates scope and new returns during REC are not observed',async()=>{
 const b=await bench();try{
  await b.setup();const epoch=b.epoch();b.time(1000);
  assert.equal((await b.phone('/api/rec',{on:true})).status,200);
  b.ball();b.time(1040);
  const r=await b.phone('/api/swing',{intentEpoch:epoch,requestId:rid,at:1040,clock,intentFeatures:b.feature(1040)});
  assert.equal(r.reason,'return');assert.equal(b.app.intentStats().returns,0);
  await b.phone('/api/rec',{on:false});b.time(1080);
  const pose=await b.pose(1080);assert.notEqual(pose.intentObservation.epoch,epoch);assert.equal(pose.intentObservation.enabled,true);
 }finally{await b.close();}
});
test('B1b.2 uncertain detection clock does not link an otherwise accepted return',async()=>{
 const b=await bench();try{
  await b.setup();b.ball();b.time(1000);
  assert.equal((await b.phone('/api/swing',{requestId:rid,at:1000,clock:{offset:0,rtt:100},intentFeatures:b.feature()})).reason,'return');
  const s=b.app.intentStats();assert.equal(s.known,0);assert.equal(s.unlinked,1);
 }finally{await b.close();}
});
test('B1b.2 six bounded true frames fit existing HTTP limit; wrong PC admin is refused',async()=>{
 const b=await bench();try{
  await b.setup();b.time(1000);
  const payload={admin:b.host.admin,position:.125,depth:.25,hand:'right',at:1000,intentEpoch:b.epoch(),intentBodyKey:bodyKey,
   intentArm:Array.from({length:6},(_,i)=>({t:985+3*i,source:'capture',uncertainty:2.12,wrist:[.1234,1.1234,-.1234],elbow:[.2345,.9876,-.2345]}))};
  assert.ok(Buffer.byteLength(JSON.stringify(payload))<2048);
  assert.equal((await b.post('/api/body',{...payload,admin:'wrong'})).status,403);
  assert.equal((await b.post('/api/body',payload)).status,200);
 }finally{await b.close();}
});
test('B1b.3 Codex conflict at equal camera time is unknown in both orders; exact duplicate stays valid',async()=>{
 for(const offsets of [[0,.8],[.8,0],[0,0]]){
  const b=await bench();try{
   b.time(860);await b.arm(860);await b.pose(860);
   for(const t of [890,920,950,980]){
    b.time(t);await b.pose(t);
    const z=(980-t)*.003+(t===980?offsets[0]:0);
    assert.equal((await b.arm(t,'capture',{wrist:[.45,1.1,z],elbow:[.45,.88,z+.19]})).status,200);
   }
   assert.equal((await b.arm(980,'capture',{wrist:[.45,1.1,offsets[1]],elbow:[.45,.88,offsets[1]+.19]})).status,200);
   b.ball();b.time(1000);
   assert.equal((await b.phone('/api/swing',{requestId:rid,at:1000,clock,intentFeatures:{...b.feature(),start:890}})).reason,'return');
   const s=b.app.intentStats();
   if(offsets[0]===offsets[1]){assert.equal(s.last.intent,'drive');assert.equal(s.known,1);assert.equal(s.conflicts.arm,0);}
   else{assert.equal(s.last.intent,null);assert.equal(s.unknown,1);assert.equal(s.captureBacked,0);assert.equal(s.conflicts.arm,1);}
  }finally{await b.close();}
 }
});
test('B1b.3 same raw G1 timestamp is not rounded before the causal check',async()=>{
 const b=await bench();try{
  await b.setup();b.ball();b.time(1001);
  const at=1000.04;
  assert.equal((await b.phone('/api/swing',{requestId:rid,at,clock,intentFeatures:{...b.feature(at),provisional:true}})).reason,'return');
  const s=b.app.intentStats();assert.equal(s.last.intent,'drive');assert.equal(s.last.featureStage,'provisional');assert.equal(s.last.featureSpanMs,100.04);
 }finally{await b.close();}
});
test('B1b.3 first G1 sample explicitly says too early; no fabricated peak or completed stroke',async()=>{
 const b=await bench();try{
  await b.setup();b.ball();b.time(1001);
  const at=1000.04;
  assert.equal((await b.phone('/api/swing',{requestId:rid,at,clock,intentFeatures:{...b.feature(at,at),start:at,provisional:true}})).reason,'return');
  const s=b.app.intentStats();assert.equal(s.last.intent,null);assert.equal(s.last.reason,'too_early_for_geometry');assert.equal(s.last.featureStage,'provisional');assert.equal(s.last.featureSpanMs,0);
 }finally{await b.close();}
});
test('B1b.3 phone orientation conflict is sticky in either order; quaternion sign is not a conflict',async()=>{
 const q2=[0,0,0,1];
 for(const pair of [[q,q2],[q2,q],[q,q.map(x=>-x)]]){
  const b=await bench(false),tr=createIntentTransport(b.app.g);
  try{
   await b.setup();b.ball();b.time(1000);
   const meta=()=>({intentEpoch:tr.meta().epoch,intentGrip:1,clock,intentTimed:true,intentDetectTimed:true});
   const push=(t,orientation)=>tr.pose({...meta(),grip:1,intentAt:t},0,1,t,orientation);
   for(const t of [900,940,980]){
    b.app.g.body.at=t; // replay server body update alongside the isolated transport
    push(t,t===980?pair[0]:q);
    const z=-4*(t-980)/1000;
    tr.body({...meta(),intentBodyKey:bodyKey,hand:'right',intentArm:[{t,source:'capture',uncertainty:2,wrist:[.45,1.1,z],elbow:[.45,.88,z+.12]}]},t);
   }
   push(980,pair[1]);push(980,pair[0]);
   const ticket=tr.ticket({...meta(),requestId:rid,intentFeatures:b.feature()},0,1,1000,1000);
   assert.equal(swingResult(b.app.g,0,1000,0,.5,ticket).reason,'return');tr.schedule();
   const s=tr.stats();
   if(pair[1]===q2||pair[0]===q2){assert.equal(s.last.intent,null);assert.equal(s.conflicts.racket,1);}
   else{assert.equal(s.last.intent,'drive');assert.equal(s.conflicts.racket,0);}
  }finally{tr.close();await b.close();}
 }
});
test('B1b.3 equal-time conflicting previews cannot be fixed by another same-time packet; later arrival cannot rewrite decision',async()=>{
 const b=await bench(false),tr=createIntentTransport(b.app.g);
 try{
  await b.setup();b.ball();b.time(1000);
  const scope=()=>({intentEpoch:tr.meta().epoch,intentGrip:1,clock,intentTimed:true,intentDetectTimed:true});
  for(const t of [900,940,980]){
   tr.pose({...scope(),grip:1,intentAt:t},0,1,t,q);
   const z=-4*(t-980)/1000;
   tr.body({...scope(),intentBodyKey:bodyKey,hand:'right',intentArm:[{t,source:'capture',uncertainty:2,wrist:[.45,1.1,z],elbow:[.45,.88,z+.12]}]},t);
  }
  const f={...b.feature(),provisional:true};
  const ticket=tr.ticket({...scope(),requestId:rid,intentFeatures:f},0,1,1000,1000);
  assert.ok(ticket);
  for(const feature of [{...f,peakAccel:50},f])tr.ingest({...scope(),requestId:rid,features:feature},0,1,1000);
  assert.equal(swingResult(b.app.g,0,1000,0,.5,ticket).reason,'return');tr.schedule();
  const s=tr.stats();assert.equal(s.last.intent,null);assert.equal(s.last.featureStage,'conflict');assert.equal(s.conflicts.features,1);
  tr.ingest({...scope(),requestId:rid,features:{...f,end:1005}},0,1,1005);assert.deepEqual(tr.stats(),s);
 }finally{tr.close();await b.close();}
});
