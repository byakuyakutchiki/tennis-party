import test from 'node:test';
import assert from 'node:assert/strict';
import { inferReturnIntent } from '../public/return-intent.js';
import { solveHumanReturnCandidate } from '../public/lob-law-candidate.js';
import { racketAt } from '../public/contact-resolver.js';

const scope=(slot=0)=>({sessionId:'session-test',matchId:'match-test',gripId:'grip-test',slot});
const mul=([w,x,y,z],[a,b,c,d])=>[w*a-x*b-y*c-z*d,w*b+x*a+y*d-z*c,w*c-x*d+y*a+z*b,w*d+x*c-y*b+z*a];
// A shaft along lateral and a calibrated face toward the net, opened/closed
// by tilt about the local x axis. Raw quaternion, not a pre-labeled normal.
const faceQ=(tilt,flip=false)=>{
 const h=tilt*Math.PI/360;
 const q=mul([Math.cos(h),Math.sin(h),0,0],[Math.SQRT1_2,0,0,Math.SQRT1_2]);
 // 180° about shaft maps the other string-bed face to the incoming ball.
 return flip?mul(q,[0,0,1,0]):q;
};
const cases={
 lob:{v:[.3,4,-4],tilt:25,y:1.0,ballZ:30},
 drive:{v:[1,.2,-4],tilt:0,y:1.1,ballZ:50},
 smash:{v:[.2,-4,-4],tilt:-25,y:2.4,ballZ:110},
};
function fixture(kind,{slot=0,hand='right',flip=false,held=false}={}){
 const c=cases[kind],s=scope(slot),dir=slot===0?1:-1,dom=hand==='right'?1:-1,
   id={...s,requestId:'0000000000000001',passSeq:7},peak=1000;
 const ticket={...id,detectAt:held?950:1000,arrival:held?960:1020};
 const decision={...id,at:held?1450:1020,kind:'return'};
 const features={...id,startAt:900,peakAt:peak,throughAt:1000,received:1010,uncertainty:8,
   peakAccel:22,peakRotation:520,partial:false};
 const arm=[],racket=[],anchor=[];
 for(let t=900;t<=1000;t+=20){
  const dt=(t-peak)/1000,w=[dir*dom*.45+dir*dom*c.v[0]*dt,c.y+c.v[1]*dt,dir*c.v[2]*dt];
  arm.push({t,received:t+10,timed:true,uncertainty:8,wrist:w,elbow:[w[0],w[1]-.22,w[2]+dir*.12]});
  racket.push({t,received:t+10,q:faceQ(c.tilt,flip),timed:true,uncertainty:8});
  anchor.push({t,received:t,a:[dir*.3,0,dir*9]});
 }
 const history={...s,arm,racket,anchor};
 const ball={x:slot===0?100:860,y:270,z:c.ballZ,vx:-dir*440,vy:0,vz:-60,bounces:1,hitter:1-slot};
 return {ticket,decision,features,history,ball};
}
test('B1a raw wrist/elbow + orientation + anchor distinguish rising, flat and high descending motion',()=>{
 for(const intent of Object.keys(cases)){
  const f=fixture(intent),before=structuredClone(f),r=inferReturnIntent(f);
  assert.equal(r.intent,intent,JSON.stringify(r));assert.equal(r.powerCandidate,.8);
  assert.ok(r.metrics.forward>3.9);
  assert.equal(r.metrics.windowMs,80);assert.deepEqual(f,before);
  assert.ok(solveHumanReturnCandidate(f.ball,f.ticket.slot,intent,{aim:0,power:.5}),
    'synthetic accepted candidate can be sent to a solver in a separate bench');
 }
});
test('B1a right/left and both court sides, both faces legal; no arbitrary mirror of vertical intent',()=>{
 for(const kind of Object.keys(cases))for(const slot of [0,1])for(const hand of ['right','left'])for(const flip of [false,true]){
   const f=fixture(kind,{slot,hand,flip}),r=inferReturnIntent(f);
   assert.equal(r.intent,kind,JSON.stringify({kind,slot,hand,flip,r}));
 }
});
test('B1a held release uses same gesture peak, not newer movement; old result cannot cross passage/session/grip/round',()=>{
 const f=fixture('lob',{held:true}),base=inferReturnIntent(f);
 assert.equal(base.intent,'lob');
 // A completely different motion after peak, known by release, cannot replace that episode.
 for(const h of ['arm','racket','anchor']){
   for(const s of fixture('smash').history[h])f.history[h].push({...s,t:s.t+400,received:s.received+400});
 }
 assert.deepEqual(inferReturnIntent(f),base);
 for(const key of ['requestId','sessionId','matchId','gripId','slot','passSeq']){
   const bad=structuredClone(f);bad.decision[key]=typeof bad.decision[key]==='number'?bad.decision[key]+1:'other';
   assert.equal(inferReturnIntent(bad).intent,null,key);
 }
 const past=structuredClone(f);past.features.requestId='previous';assert.equal(inferReturnIntent(past).reason,'wrong_features_ticket');
});
test('B1a immediate decision never waits, late feature unavailable, later invocation can evaluate but no retroactive hit',()=>{
 const f=fixture('drive');f.decision.at=f.ticket.arrival=1005;
 assert.equal(inferReturnIntent(f).reason,'features_unavailable_at_decision');
 const saved=structuredClone(f);saved.decision.at=1020;
 assert.equal(inferReturnIntent(saved).intent,'drive');
 const first=fixture('drive');first.features.peakAt=first.features.startAt=first.features.throughAt=1000;
 assert.equal(inferReturnIntent(first).reason,'too_early_for_geometry');
});
test('B1a no future or unknown reception on any geometry stream, no interpolation across explicit loss',()=>{
 for(const name of ['arm','racket','anchor']){
   const late=fixture('lob');late.history[name]=late.history[name].map(s=>s.t>=980?{...s,received:1030}:s);
   assert.equal(inferReturnIntent(late).intent,null,name);
   const absent=fixture('lob');absent.history[name]=[];assert.equal(inferReturnIntent(absent).intent,null,name);
   const noReception=fixture('lob');noReception.history[name]=noReception.history[name].map(s=>{const {received,...bare}=s;return bare;});
   assert.equal(inferReturnIntent(noReception).intent,null,name);
   const lost=fixture('lob');lost.history[name].splice(3,0,{t:950,received:960,lost:true});
   assert.equal(inferReturnIntent(lost).intent,null,name);
   const mixed=fixture('lob');mixed.history[name].reverse();assert.equal(inferReturnIntent(mixed).intent,null,name);
 }
 const clock=fixture('lob');clock.features.uncertainty=41;assert.equal(inferReturnIntent(clock).intent,null);
 const q=fixture('lob');q.history.racket[3].uncertainty=60;assert.equal(inferReturnIntent(q).intent,null);
 const unscope=fixture('lob');unscope.history.gripId='old';assert.equal(inferReturnIntent(unscope).intent,null);
});
test('B1a contradictions, receding, still, ambiguous, low smash, tangent and service do not invent a profile',()=>{
 const lob=fixture('lob');lob.history.racket=lob.history.racket.map(s=>({...s,q:faceQ(-25)}));
 assert.equal(inferReturnIntent(lob).intent,null);
 const still=fixture('drive'),last=still.history.arm.at(-1);
 still.history.arm=still.history.arm.map(s=>({...s,wrist:last.wrist,elbow:last.elbow}));
 assert.equal(inferReturnIntent(still).intent,null);
 const recede=fixture('drive');recede.history.arm=recede.history.arm.map(s=>({...s,wrist:s.wrist.map((x,i)=>i===2?-x:x),elbow:s.elbow.map((x,i)=>i===2?-x:x)}));
 assert.equal(inferReturnIntent(recede).intent,null);
 const low=fixture('smash');low.ball.z=50;assert.equal(inferReturnIntent(low).intent,null);
 const tangent=fixture('drive');tangent.history.racket=tangent.history.racket.map(s=>({...s,q:[1,0,0,0]}));
 assert.equal(inferReturnIntent(tangent).intent,null);
 const service=fixture('smash');service.decision.kind='serve';assert.equal(inferReturnIntent(service).intent,null);
 const wrongBall=fixture('drive');wrongBall.ball.vx=440;assert.equal(inferReturnIntent(wrongBall).intent,null);
 const broken=fixture('drive');broken.features.partial=true;assert.equal(inferReturnIntent(broken).intent,null);
 assert.equal(inferReturnIntent(null).intent,null);delete broken.features.partial;assert.equal(inferReturnIntent(broken).intent,null);
});
test('B1a real shared racket geometry matches the feature extraction; camera/phone translation is not inferred from rotation alone',()=>{
 const f=fixture('lob'),{history,decision}=f;
 const a=racketAt(920,{...history,side:1,now:decision.at}).geo;
 const b=racketAt(1000,{...history,side:1,now:decision.at}).geo;
 const expected=b.head.map((x,i)=>(x-a.head[i])/.08);
 const r=inferReturnIntent(f);
 assert.ok(Math.abs(r.metrics.up-expected[1])<1e-8);
 assert.ok(Math.abs(r.metrics.forward+expected[2])<1e-8);
 assert.ok(r.metrics.normalUp>.18);
});

test('B1a running forward while holding the racket still is not a drive; camera plus phone clock bounds are combined',()=>{
 const f=fixture('drive'),last=f.history.arm.at(-1);
 f.history.arm=f.history.arm.map(s=>({...s,wrist:last.wrist,elbow:last.elbow}));
 f.history.anchor=f.history.anchor.map(s=>({...s,a:[0,0,9-4*(s.t-1000)/1000]}));
 const r=inferReturnIntent(f);
 assert.ok(r.metrics.forward>3.9);
 assert.equal(r.intent,null);
 assert.equal(r.reason,'insufficient_or_receding_motion');
 const clocks=fixture('lob');
 clocks.history.arm=clocks.history.arm.map(s=>({...s,uncertainty:25}));
 clocks.history.racket=clocks.history.racket.map(s=>({...s,uncertainty:20}));
 assert.equal(inferReturnIntent(clocks).reason,'combined_clock_uncertainty');
 const noCamClock=fixture('drive');
 noCamClock.history.arm=noCamClock.history.arm.map(s=>({...s,timed:false}));
 assert.equal(inferReturnIntent(noCamClock).intent,null);
});

const arrivalOrders=[[2,5,8],[2,8,5],[5,2,8],[5,8,2],[8,2,5],[8,5,2]];
const stagger=(f,delays)=>['arm','racket','anchor'].forEach((key,i)=>{
 f.history[key]=f.history[key].map(s=>({...s,received:s.t+delays[i]}));
});
test('B1a.1 final racket reversal cannot masquerade as average forward drive',()=>{
 for(const slot of [0,1]) for(const hand of ['right','left']) for(const flip of [false,true]){
  for(const progress of [[0,.11,.22,.19,.16],[0,.04,.08,.23,.16]])for(const delays of arrivalOrders){
   const f=fixture('drive',{slot,hand,flip}),dir=slot===0?1:-1;
   const start=f.history.arm.find(s=>s.t===960);
   const shift=(v,z)=>[v[0],v[1],v[2]-dir*z];
   // Codex 0165-X: both 40ms halves still average forward +4m/s.
   f.history.arm=f.history.arm.filter(s=>s.t<960).concat(progress.map((z,i)=>({
    ...start,t:960+i*10,received:970+i*10,wrist:shift(start.wrist,z),elbow:shift(start.elbow,z),
   })));
   stagger(f,delays);
   const r=inferReturnIntent(f);
   assert.equal(r.intent,null,JSON.stringify({slot,hand,flip,progress,delays,r}));
   assert.equal(r.reason,'terminal_reversal');
   assert.ok(r.metrics.terminalForward<-.6);
  }
 }
});
test('B1a.1 malformed received loss is not silently discarded; future loss cannot rewrite decision',()=>{
 for(const stream of ['arm','racket','anchor']){
  for(const marker of [{lost:true,received:975},{lost:true,t:970},{lost:true,t:970,received:900}]){
   const f=fixture('drive');f.history[stream].splice(4,0,marker);
   assert.equal(inferReturnIntent(f).reason,'invalid_history',stream);
  }
  const f=fixture('drive'),before=inferReturnIntent(f);
  f.history[stream].splice(4,0,{lost:true,received:1030});
  assert.deepEqual(inferReturnIntent(f),before,stream);
 }
});
test('B1a.1 nominal angle boundaries tolerate arithmetic roundoff, not a physical widening',()=>{
 for(const slot of [0,1]) for(const hand of ['right','left']) for(const flip of [false,true]){
  for(const [kind,boundary,expected] of [['drive',20,'drive'],['drive',-20,'drive'],['lob',30,'lob'],['smash',-30,'smash'],
    ['drive',20.1,null],['drive',-20.1,null],['lob',29.9,null],['smash',-29.9,null]])for(const delays of arrivalOrders){
   const f=fixture(kind,{slot,hand,flip}),dir=slot===0?1:-1,vy=4*Math.tan(boundary*Math.PI/180);
   const end=f.history.arm.at(-1);
   f.history.arm=f.history.arm.map(s=>{const dt=(s.t-1000)/1000;
    const shift=v=>[v[0],v[1]+vy*dt,v[2]-dir*4*dt];
    return {...s,wrist:shift(end.wrist),elbow:shift(end.elbow)};});
   stagger(f,delays);
   const r=inferReturnIntent(f);
   assert.equal(r.intent,expected,JSON.stringify({slot,hand,flip,boundary,delays,r}));
  }
 }
});
