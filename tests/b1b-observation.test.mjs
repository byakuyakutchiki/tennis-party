import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame,reset,bodyPosition,swingResult,tick,snapshot} from '../engine.mjs';
import {enableReturnObservation,armCaptureQuality} from '../return-observation.mjs';

function setup(slot=0,depth=120){
 const g=newGame(),dir=slot===0?1:-1;
 g.mode='solo';g.aiSlot=1-slot;g.placement='room';g.players=['a','b'];reset(g);
 bodyPosition(g,0,1000,{depth:0});g.phase='playing';
 g.ball={x:g.depths[slot]+dir*depth,y:270,z:50,vx:-dir*400,vy:0,vz:0,bounces:1,hitter:1-slot};
 return g;
}
const ticket=(g,slot=0,requestId='g1')=>({sessionId:'synthetic-session',matchId:'synthetic-match',gripId:'grip',slot,requestId,passSeq:g.strokeSeq,detectAt:985,arrival:1000});
const step=(g,now,dt=.025)=>{bodyPosition(g,0,now,{depth:0});tick(g,dt,now);};
test('B1b.1 exact direct launch observation on both sides; no changed game state',()=>{
 for(const slot of [0,1]){
  const off=setup(slot),on=structuredClone(off),o=enableReturnObservation(on),t=ticket(on,slot),incoming={...on.ball};
  const r=swingResult(on,slot,1000,.3,.7,t),ref=swingResult(off,slot,1000,.3,.7);
  assert.deepEqual(r,ref);assert.equal(r.reason,'return');assert.deepEqual(on,off);assert.deepEqual(snapshot(on),snapshot(off));
  const {events,dropped}=o.drain();assert.equal(dropped,0);assert.equal(events.length,1);
  const e=events[0];assert.equal(e.kind,'direct');assert.equal(e.at,1000);assert.deepEqual(e.ticket,t);
  assert.deepEqual(e.incoming,incoming);assert.deepEqual(e.outgoing,on.ball);assert.equal(e.passSeq,0);assert.equal(e.acceptedSeq,1);
  e.incoming.x=0;e.outgoing.vx=0;assert.deepEqual(on,off);assert.deepEqual(o.drain(),{events:[],dropped:0});
 }
});
test('B1b.1 held return has original request identity and real later ball at release, not detection',()=>{
 for(const slot of [0,1]){
  const off=setup(slot,190),on=structuredClone(off),o=enableReturnObservation(on),t=ticket(on,slot),x=on.ball.x;
  assert.equal(swingResult(on,slot,1000,0,.5,t).reason,'held');
  assert.equal(swingResult(off,slot,1000,0,.5).reason,'held');
  assert.deepEqual(o.drain(),{events:[],dropped:0});assert.deepEqual(on,off);
  let e=null;
  for(let n=1;n<=12&&!e;n++){
   const now=1000+n*25;step(on,now);step(off,now);assert.deepEqual(on,off);
   [e]=o.drain().events;if(e)assert.equal(e.at,now);
  }
  assert.ok(e);assert.equal(e.kind,'held');assert.deepEqual(e.ticket,t);assert.notEqual(e.incoming.x,x);
  assert.equal(e.incoming.x,e.outgoing.x);assert.equal(e.incoming.bounces,1);assert.equal(e.outgoing.bounces,0);
  assert.equal(e.acceptedSeq,e.passSeq+1);
  assert.equal(o.drain().events.length,0);
 }
});
test('B1b.1 rejects, serves, coach, and expired or invalidated held tickets do not become observed human returns',()=>{
 {const g=setup(),o=enableReturnObservation(g);g.ball.y=500;
  assert.equal(swingResult(g,0,1000,0,.5,ticket(g)).hit,false);assert.equal(o.drain().events.length,0);
  g.phase='ready';g.serve=0;assert.equal(swingResult(g,0,1000,0,.5,ticket(g)).reason,'serve');assert.equal(o.drain().events.length,0);}
 {const g=setup(),o=enableReturnObservation(g);g.ball={...g.ball,x:g.depths[1]-100,vx:400,hitter:0};
  assert.equal(swingResult(g,1,1000,0,.5,ticket(g,1)).reason,'return');assert.equal(o.drain().events.length,0);}
 for(const reason of ['reset','pass','expired','disable']){
  const g=setup(0,190),o=enableReturnObservation(g);
  assert.equal(swingResult(g,0,1000,0,.5,ticket(g)).reason,'held');
  if(reason==='reset')reset(g);
  if(reason==='pass')g.strokeSeq++;
  if(reason==='expired')g.held[0].until=1001;
  if(reason==='disable')o.disable();
  for(let n=1;n<=12;n++)step(g,1000+n*25);
  assert.equal(o.drain().events.length,0,reason);
 }
});
test('B1b.1 invalid identity is explicitly unlinked; observation ring bounded and removable',()=>{
 const g=setup(),o=enableReturnObservation(g);
 for(let n=0;n<40;n++){
  const now=1000+n*200;Object.assign(g.ball,setup().ball);g.phase='playing';bodyPosition(g,0,now,{depth:0});
  const t={...ticket(g),detectAt:now,arrival:now,passSeq:g.strokeSeq+1};
  assert.equal(swingResult(g,0,now,0,.5,t).reason,'return');
 }
 const {events,dropped}=o.drain();assert.equal(events.length,32);assert.equal(dropped,8);assert.ok(events.every(e=>e.ticket===null));
 o.disable();g.ball={...setup().ball};g.phase='playing';bodyPosition(g,0,10000,{depth:0});
 assert.equal(swingResult(g,0,10000).reason,'return');assert.equal(o.drain().events.length,0);
});
const raw=(t,received=t+5,extra={})=>({t,received,source:'capture',timed:true,uncertainty:8,wrist:[0,1,0],elbow:[0,.8,0],...extra});
test('B1b.1 real frames distinguish 10/33/40/50ms resolution even at exact peak, not interpolation',()=>{
 for(const gap of [10,1000/30,40,50]){
  const result=armCaptureQuality([raw(1000-gap),raw(1000),raw(1000+gap)],1000,1040);
  assert.equal(result.status,'bracketed');assert.equal(result.exactPeak,true);
  assert.ok(Math.abs(result.bracketMs-gap)<1e-8);
  assert.ok(Math.abs(result.lastAgeMs-(gap<=35?40-gap:40))<1e-8);
  assert.equal(result.before.received,result.before.t+5);
 }
 const half=armCaptureQuality([raw(975),raw(1025)],1000,1040);
 assert.equal(half.bracketMs,50);assert.equal(half.exactPeak,false);
 assert.equal(half.lastAgeMs,15);assert.equal(half.lastReceiveAgeMs,10);
});
test('B1b.1 late receipt, missing true capture, explicit loss and malformed timestamps are not invented',()=>{
 const good=[raw(960),raw(1000)];
 const base=armCaptureQuality(good,1000,1040);
 assert.equal(base.bracketMs,40);
 assert.deepEqual(armCaptureQuality([...good,raw(1020,1041)],1000,1040),base);
 assert.equal(armCaptureQuality([raw(960),raw(1000,1041)],1000,1040).status,'unbracketed_or_lost');
 assert.equal(armCaptureQuality([raw(960),raw(990,995,{lost:true}),raw(1000)],1000,1040).status,'unbracketed_or_lost');
 assert.equal(armCaptureQuality([raw(960),raw(1000,1005,{source:'inference'})],1000,1040).bracketMs,null);
 assert.equal(armCaptureQuality([...good,{received:1020,lost:true}],1000,1040).status,'invalid');
 const loss=armCaptureQuality([...good,raw(1020,1025,{lost:true})],1000,1040);
 assert.equal(loss.bracketMs,40);assert.equal(loss.lastAgeMs,null);
});

test('B1b.1 exact engine event evaluated offline from causal raw geometry, not from its outgoing ball',async()=>{
 const {evaluateObservedReturn}=await import('../return-observation-eval.mjs');
 for(const held of [false,true]){
  const g=setup(0,held?190:120),o=enableReturnObservation(g),t={...ticket(g),detectAt:held?950:1000,arrival:1000};
  g.body.at=1000;
  swingResult(g,0,1000,0,.5,t);
  let [e]=o.drain().events;
  if(held)for(let i=1;i<=12&&!e;i++){step(g,1000+i*25);[e]=o.drain().events;}
  assert.ok(e);
  const scope={sessionId:t.sessionId,matchId:t.matchId,gripId:t.gripId,slot:t.slot};
  const peak=980,history={...scope,arm:[],racket:[],anchor:[]};
  for(let tt=880;tt<=peak;tt+=20){
   const z=-4*(tt-peak)/1000;
   history.arm.push(raw(tt,tt+5,{wrist:[.45,1.1,z],elbow:[.45,.88,z+.12]}));
   history.racket.push({t:tt,received:tt+5,q:[Math.SQRT1_2,0,0,Math.SQRT1_2],timed:true,uncertainty:8});
   history.anchor.push({t:tt,received:tt,a:[0,0,9]});
  }
  const f={...t,startAt:880,peakAt:peak,throughAt:1000,received:999,uncertainty:8,peakAccel:22,peakRotation:520,partial:false};
  const unchanged=structuredClone(g);
  assert.equal(evaluateObservedReturn(e,history,f).intent,'drive');
  assert.equal(evaluateObservedReturn(e,history,f).quality.bracketMs,20);
  assert.equal(evaluateObservedReturn(e,history,{...f,received:e.at+1}).reason,'features_unavailable_at_decision');
  assert.equal(evaluateObservedReturn(e,history,{...f,received:e.at+1}).quality,null);
  assert.equal(evaluateObservedReturn(e,{...history,matchId:'other'},f).reason,'wrong_history_scope');
  assert.equal(evaluateObservedReturn({...e,ticket:null},history,f).reason,'unlinked_return');
  assert.deepEqual(g,unchanged);
 }
});

test('B1b.1 passive observation on/off preserves every state and result in 504 synthetic room scenarios',()=>{
 let cases=0,steps=0;
 for(const slot of [0,1])for(const offset of [-180,-115,0,120,155,190,300])
  for(const y of [195,270,350])for(const z of [0,50,126,150])for(const power of [0,.5,1]){
   const off=setup(slot,offset);off.ball.y=y;off.ball.z=z;
   const on=structuredClone(off),o=enableReturnObservation(on);
   assert.deepEqual(swingResult(on,slot,1000,0,power,ticket(on,slot)),swingResult(off,slot,1000,0,power));
   assert.deepEqual(on,off);cases++;
   for(let i=1;i<=12;i++){const t=1000+i*25;step(on,t);step(off,t);assert.deepEqual(on,off);steps++;}
   o.disable();
  }
 assert.equal(cases,504);assert.equal(steps,6048);
});
