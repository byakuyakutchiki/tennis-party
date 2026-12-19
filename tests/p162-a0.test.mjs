// P1.6.2 lot A — A0/A1/A4 (0103-G, 0105-G). SYNTHETIC tests: histories with provenance (no future sample passed off
// as a measure), causal reads, phone orientation slerp, unknown clock uncertainty, unknown final interval of a pass,
// memory-only timeline. Nothing here changes the game.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHistory,racketFrame,racketSample,validUncertainty,slerp,trackRacket} from '../public/sync-diag.js';
import {sweepContact,createPassTracker} from '../public/string-contact.js';
import {createStats,createCoverage,createMonotonic,observedProvenance,BUDGETS,statText} from '../public/timeline.js';

const close=(a,b,e=1e-9)=>assert.ok(Math.abs(a-b)<=e,a+' ≠ '+b);
const FLAT={head:[0,0,0],u:[1,0,0],axis:[0,1,0],v:[0,0,1]};

test('A1: 0103-G reproduction — a far future sample is FUTURE, never a measure; the legacy at() is unchanged', ()=>{
 const h=createHistory();h.push(100,[1]);h.push(300,[3]);
 const a=h.sample(130,{maxGap:40});assert.equal(a.provenance,'held');assert.equal(a.value[0],1);close(a.gap,30);
 const f=h.sample(270,{maxGap:40});assert.equal(f.provenance,'future','t=270 only has the LATER sample 300 within 40 ms');
 assert.equal(observedProvenance(f.provenance),false);assert.equal(observedProvenance(a.provenance),false);
 // Legacy behaviour kept for its consumers (render, older diagnostics): at(270) still returns the value of 300.
 assert.equal(h.at(270,{maxGap:40}).value[0],3);assert.equal(h.at(130,{maxGap:40}).value[0],1);
});

test('A1: exact, interpolated between LINKED samples, too far apart, loss marker', ()=>{
 const h=createHistory();h.push(100,[0,0,0]);h.push(133,[3.3,0,0]);
 assert.equal(h.sample(100.5).provenance,'exact');
 const i=h.sample(120,{maxGap:40});assert.equal(i.provenance,'interpolated');close(i.value[0],2);
 const far=createHistory();far.push(100,[0]);far.push(200,[10]);
 assert.equal(far.sample(130,{maxGap:40}).provenance,'held','100 ms apart > link 80: not interpolated');
 assert.equal(far.sample(150,{maxGap:40}),null,'50 ms from both: nothing');
 const lost=createHistory();lost.push(100,[0]);lost.push(120,null);lost.push(140,[4]);
 assert.equal(lost.sample(125,{maxGap:40}),null,'inside the loss: unobserved');
 assert.equal(lost.sample(110,{maxGap:40}).provenance,'held','no interpolation across a loss');
});

test('A1: causal read — a sample not yet RECEIVED at asOf does not exist', ()=>{
 const h=createHistory();h.push(100,[0],{received:150});h.push(140,[4],{received:260});
 assert.equal(h.sample(130,{maxGap:40,asOf:200}).provenance,'held','at 200 the 140 sample is not received yet');
 const later=h.sample(130,{maxGap:40,asOf:300});assert.equal(later.provenance,'interpolated');close(later.value[0],3);
 assert.equal(h.sample(130,{maxGap:40,asOf:120}),null,'nothing received at 120');
});

test('A1/A4: phone orientation slerped between two DATED samples; unknown uncertainty stays unknown', ()=>{
 const s=Math.SQRT1_2,id=[1,0,0,0],z90=[s,0,0,s];
 const h=createHistory(),st={grip:null};
 trackRacket(h,{q:id,grip:0,at:120,sensed:100,uncertainty:5},120,st);trackRacket(h,{q:z90,grip:0,at:160,sensed:140,uncertainty:8},160,st);
 const r=racketSample(h,135);
 assert.equal(r.provenance,'interpolated');assert.equal(r.timed,true);assert.equal(r.uncertainty,8);
 const angle=2*Math.acos(r.q[0])*180/Math.PI;close(angle,90*35/40,1e-6);close(Math.hypot(...r.q),1,1e-12);
 // racketFrame (live render) keeps its nearest rule: 135 → the sample of 140, age 5.
 assert.equal(racketFrame(h,135).q,z90);
 // 0098-G: null uncertainty passed `<=40` in JS; it is now unknown.
 const n=createHistory(),st2={grip:null};trackRacket(n,{q:id,grip:0,at:120,sensed:100,uncertainty:null},120,st2);trackRacket(n,{q:z90,grip:0,at:160,sensed:140,uncertainty:4},160,st2);
 assert.equal(racketSample(n,135).uncertainty,null);assert.equal(null<=40,true,'the JS trap that 0098-G named');
 for(const u of [null,undefined,NaN,-1,Infinity,'3'])assert.equal(validUncertainty(u),false,String(u));
 assert.equal(validUncertainty(0),true);assert.equal(validUncertainty(12.5),true);
 const neg=createHistory();trackRacket(neg,{q:id,grip:0,at:120,sensed:100,uncertainty:-3},120,{grip:null});assert.equal(neg.sample(100).value.uncertainty,null,'negative = unknown');
});

test('A1: slerp — endpoints, unit norm, shortest arc', ()=>{
 const s=Math.SQRT1_2,a=[1,0,0,0],b=[s,s,0,0];
 assert.deepEqual(slerp(a,b,0).map(v=>+v.toFixed(12)),a);assert.deepEqual(slerp(a,b,1).map(v=>+v.toFixed(12)),b.map(v=>+v.toFixed(12)));
 const m=slerp(a,b,.5);close(Math.hypot(...m),1,1e-12);close(2*Math.acos(m[0])*180/Math.PI,45,1e-9);
 const neg=slerp(a,b.map(v=>-v),.5);close(Math.abs(2*Math.acos(Math.abs(neg[0]))*180/Math.PI),45,1e-9);
});

test('A4: a ball still closing in on the bed at the last observed step makes a miss UNOBSERVABLE, not « raté »', ()=>{
 const R=.05,ball=t=>[0,.5,.6-.002*t];// passes beside the bed (y=.5 > STRING_B), still approaching in n
 const ended=sweepContact({from:0,to:200,eventAt:233,radius:R,sample:t=>({ball:ball(t),geo:FLAT})});
 assert.equal(ended.status,'unobservable');assert.match(ended.reasons[0],/fin du passage non observée \(33 ms\)/);
 // A remainder shorter than one 5 ms step is not an unknown interval.
 assert.equal(sweepContact({from:0,to:200,eventAt:203,radius:R,sample:t=>({ball:ball(t),geo:FLAT})}).status,'miss');
 // Without a closing event (legacy call) the verdict is unchanged.
 assert.equal(sweepContact({from:0,to:200,radius:R,sample:t=>({ball:ball(t),geo:FLAT})}).status,'miss');
 // Ball already moving AWAY at the end: the closest approach is inside the observed interval, the miss stands.
 const away=t=>[0,.5,Math.abs(.2-.002*t)+.1];
 const ok=sweepContact({from:0,to:200,eventAt:233,radius:R,sample:t=>({ball:away(t),geo:FLAT})});assert.equal(ok.status,'miss');close(ok.tail,33,1e-9);
});

test('A4: the pass tracker output is unchanged (to = last incoming sample); the page adds the closing time', ()=>{
 let st={phase:'playing'},w={incoming:true,depth:100};const tr=createPassTracker({windowOf:()=>w});
 assert.equal(tr.update(st,1000),null);w={incoming:false,depth:-10};
 assert.deepEqual(tr.update(st,1066,0,{endAt:1033}),{id:1,from:1000,to:1033,engine:null});
});

test('A0: memory-only statistics — unknown values are counted, quantiles exact, coverage per budget, monotonic check', ()=>{
 const s=createStats();for(const v of [10,20,30,40,50,60,70,80,90,100])s.add('x',v);s.add('x',NaN);s.unknown('x');
 assert.deepEqual(s.summary('x'),{n:10,unknown:2,p50:50,p95:90,max:100});
 assert.equal(statText(s.summary('y')),'non mesuré');assert.match(statText(s.summary('x')),/^50 \/ 90 \/ 100 ms \(n 10, inconnus 2\)$/);
 // Racket observed only up to 60 ms in the past (newer frames not arrived): budgets ≥ 66 cover, smaller do not.
 const c=createCoverage(BUDGETS);for(let t=1000;t<1100;t+=10)c.frame(t,x=>x<=t-60);
 assert.deepEqual(c.summary().map(x=>[x.budget,x.observed]),[[0,0],[33,0],[66,1],[100,1],[150,1]]);
 const m=createMonotonic();assert.equal(m.check(10),true);assert.equal(m.check(10),false);assert.equal(m.check(9),false);assert.equal(m.check(11),true);assert.equal(m.bad(),2);
});
