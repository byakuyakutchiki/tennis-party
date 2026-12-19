// P1.6.2 lot A — A0/A1/A4 (0103-G, 0105-G). SYNTHETIC tests: histories with provenance (no future sample passed off
// as a measure), causal reads, phone orientation slerp, unknown clock uncertainty, unknown final interval of a pass,
// memory-only timeline. Nothing here changes the game.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHistory,racketFrame,racketSample,validUncertainty,slerp,trackRacket} from '../public/sync-diag.js';
import {sweepContact,createPassTracker} from '../public/string-contact.js';
import {createStats,createCoverage,createMonotonic,observedProvenance,BUDGETS,statText,quantile,coverageText} from '../public/timeline.js';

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

test('A4 (0107-G): unknown final interval — a miss stands only if the ball could not reach the bed even at the maximal relative speed', ()=>{
 const R=.05,run=(ball,eventAt)=>sweepContact({from:0,to:200,eventAt,radius:R,sample:t=>({ball:ball(t),geo:FLAT})});
 const near=t=>[0,.5,.6-.002*t];// beside the bed, 34 cm away at the last step: reachable in 33 ms at 60 m/s
 const ended=run(near,233);assert.equal(ended.status,'unobservable');assert.ok(ended.reasons[0].startsWith('fin du passage non observée (33 ms) : contact encore possible (balle à 34 cm'),ended.reasons[0]);
 assert.equal(run(near,203).status,'miss','a remainder shorter than one 5 ms step is not an unknown interval');
 assert.equal(run(near).status,'miss','legacy call without closing event: unchanged');
 // 0107-G: an earlier closest approach does NOT prove the ball cannot come back to the bed in the missing tail.
 const away=t=>[0,.5,Math.abs(.2-.002*t)+.1];assert.equal(run(away,233).status,'unobservable');
 // Far ball (2.8 m from the bed > 60 m/s × 33 ms = 1.98 m): the miss is proven.
 const far=t=>[0,3,.6-.002*t],ok=run(far,233);assert.equal(ok.status,'miss');close(ok.tail,33,1e-9);
 // Trailing hole without closing event: same bound.
 const hole=sweepContact({from:0,to:200,radius:R,sample:t=>t>150?null:{ball:near(t),geo:FLAT}});assert.equal(hole.status,'unobservable');
});

test('A4: the pass tracker output is unchanged (to = last incoming sample); the page adds the closing time', ()=>{
 let st={phase:'playing'},w={incoming:true,depth:100};const tr=createPassTracker({windowOf:()=>w});
 assert.equal(tr.update(st,1000),null);w={incoming:false,depth:-10};
 assert.deepEqual(tr.update(st,1066,0,{endAt:1033}),{id:1,from:1000,to:1033,engine:null});
});

test('A0 (0107-G): conservative quantile, unknown and negative in the SAME window, coverage with what is missing', ()=>{
 assert.equal(quantile([30,500],.95),500,'0107-G reproduction: p95 of [30, 500] is 500, not 30');assert.equal(quantile([30,500],.5),30);
 const s=createStats();for(const v of [10,20,30,40,50,60,70,80,90,100])s.add('x',v);s.add('x',NaN);s.unknown('x');s.add('x',-4);
 assert.deepEqual(s.summary('x'),{n:10,unknown:2,negative:1,p50:50,p95:100,max:100});
 assert.equal(statText(s.summary('y')),'non mesuré');assert.equal(statText(s.summary('x')),'50 / 100 / 100 ms (n 10, inconnus 2, négatifs (horloge incohérente) 1)');
 const w=createStats({max:3});for(const v of [1,NaN,2,3])w.add('k',v);assert.deepEqual(w.summary('k'),{n:2,unknown:1,negative:0,p50:2,p95:3,max:3},'one window for valid and unknown');
 s.clear();assert.deepEqual(s.summary('x'),{n:0,unknown:0,negative:0},'a new measurement period starts from zero');
 const c=createCoverage(BUDGETS);for(let t=1000;t<1100;t+=10)c.frame(t,x=>x<=t-60?'observed':x<=t-30?'orientation':'bras');
 assert.deepEqual(c.summary().map(x=>[x.budget,x.observed,x.frames]),[[0,0,10],[33,0,10],[66,10,10],[100,10,10],[150,10,10]]);
 assert.deepEqual(c.summary()[0].missing,{bras:10});assert.deepEqual(c.summary()[1].missing,{orientation:10});
 assert.ok(coverageText(c.summary()).startsWith('0 ms : 0/10 (0 %) — manque bras 10 · 33 ms : 0/10 (0 %) — manque orientation 10 · 66 ms : 10/10 (100 %)'),coverageText(c.summary()));
 c.clear();assert.equal(c.frames(),0);
 const m=createMonotonic();assert.equal(m.check(10),true);assert.equal(m.check(10),false);assert.equal(m.check(9),false);assert.equal(m.check(11),true);assert.equal(m.bad(),2);
});

test('A1 (0107-G): no « exact » across a loss or from a later sample; strict causal read refuses unknown reception; recentring', ()=>{
 const l=createHistory();l.push(100,[0],{received:120});l.push(120,null,{received:130});l.push(140,[4],{received:150});
 assert.equal(l.sample(139.5,{asOf:200}),null,'0107-G reproduction: loss in progress, the 140 sample is not exact at 139.5');
 const h=createHistory();h.push(100,[0]);h.push(140,[4]);
 assert.equal(h.sample(139.5).provenance,'interpolated','a sample 0.5 ms LATER is never exact');assert.equal(h.sample(140).provenance,'exact');
 assert.equal(h.sample(130,{asOf:90}),null,'0107-G reproduction: reception unknown → refused in a causal read');
 assert.equal(h.sample(130,{asOf:1e9}),null,'unknown reception stays unknown whatever asOf');
 assert.equal(h.sample(130).provenance,'interpolated','non-causal read (diagnostic after the fact) unchanged');
 const s=Math.SQRT1_2,r=createHistory(),st={grip:null};
 trackRacket(r,{q:[1,0,0,0],grip:0,at:120,sensed:100,uncertainty:5},120,st,125);trackRacket(r,{q:[s,0,0,s],grip:1,at:160,sensed:140,uncertainty:5},160,st,165);
 const after=racketSample(r,135);assert.equal(after.provenance,'future','a new grip epoch (Recentrer) cleared the older orientation: only the later one is left, never a measure');assert.equal(observedProvenance(after.provenance),false);
 assert.equal(r.sample(140,{asOf:164}),null,'received by this page at 165, not at the snapshot time 160');assert.equal(r.sample(140,{asOf:165}).provenance,'exact');
});

