// P1.4.2 (0075-G) — SYNTHETIC tests of the measurement fixes: counting, closing rule shared by the
// TV and the file report, loss markers, contact text and phone clock re-synchronisation.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readdirSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {DRILL_PHASES,drillWindow,trialOutcome,summarizeDrill} from '../public/drill.js';
import {createHistory,contactEstimate,contactText,trackRacket,racketFrame,RACKET_FRESH_MS} from '../public/sync-diag.js';
import {createRecorder} from '../public/rec.js';
import {validate} from '../public/capture.js';
import {pilotReport,clockShifts} from '../scripts/audit/pilot-report.mjs';
import {createApp} from '../server.mjs';
const W=drillWindow(10000),G=(peak,predicted,extra={})=>({peak,predicted,confidence:.9,rotation:600,...extra});
test('0075-G §1: one forehand gesture with two distinct G1 requests is not a duplicate',()=>{
 const r=trialOutcome({label:'forehand',status:'complete',window:W,gestures:[G(14500,'forehand',{requestId:'a1'})],swings:[{t:14490,reason:'return',requestId:'a1'},{t:14700,reason:'cooldown',requestId:'a2'}]});
 assert.equal(r.swings,2);assert.equal(r.swingRequests,2);assert.equal(r.duplicate,false);assert.equal(r.correct,true);
 assert.equal(r.swingsAccepted,1);assert.deepEqual(r.swingsRefused,{cooldown:1},'refusals kept with their reason');
});
test('0075-G §1: two classified gestures without any request are a duplicate and a missed swing',()=>{
 const r=trialOutcome({label:'forehand',status:'complete',window:W,gestures:[G(14300,'forehand'),G(14900,'forehand',{rotation:500})]});
 assert.equal(r.duplicate,true);assert.equal(r.missedSwing,true);assert.equal(r.correct,true,'classification right, game effect absent: both reported');
 const s=summarizeDrill([r]);assert.equal(s.missedSwings,1);assert.equal(s.duplicates,1);assert.equal(s.swingRequests,0);
});
test('0075-G §1: a non-stroke trial with an undated gesture only is not credited',()=>{
 const r=trialOutcome({label:'noise',status:'complete',window:W,unattributed:1});
 assert.equal(r.clockMissing,true);assert.equal(r.validable,false);assert.equal(r.correct,false);
 const s=summarizeDrill([r]);assert.equal(s.per.noise.n,0,'kept out of the score');assert.equal(s.per.noise.unverifiable,1);assert.equal(s.unverifiable,1);
 // A phantom hit is a server fact: it still counts even without the phone clock.
 const f=trialOutcome({label:'noise',status:'complete',window:W,unattributed:1,swings:[{t:14000,reason:'serve'}]});assert.equal(f.validable,false,'classification not judgeable');assert.equal(f.noTrigger,false);assert.equal(f.falseTriggers,1);
 assert.equal(summarizeDrill([f]).falseTriggers,1,'the phantom hit is still counted');
});
const phaseMs=Object.fromEntries(DRILL_PHASES);
test('0075-G §2: a classification arriving after the trial result is late in the report AND on the TV',()=>{
 // started=10000, ended=16800, result written at 21800; peak 14500, gesture arrival 23000, classification 23100.
 const manifests=[{kind:'trial',profile:'drill',trialId:'t1',label:'forehand',status:'complete',started:10000,ended:16800,recordedAt:21800,created:9500,phaseMs}];
 const events=[{kind:'gesture',id:'00000000000000g1'.replace('g','a'),peak:14500,start:14440,arrival:23000,features:{peakRotation:700}},{kind:'classified',t:23100,gestureAt:14500,gestureId:'00000000000000a1',predicted:'forehand'}];
 const r=pilotReport({manifests,events});
 assert.equal(r.trials[0].correct,false,'not credited');assert.equal(r.trials[0].predicted,'none');assert.equal(r.trials[0].late,1);assert.equal(r.summary.late,1);
 const tv=trialOutcome({label:'forehand',status:'complete',window:drillWindow(10000),gestures:[G(14500,'forehand',{knownAt:23100})],closedAt:21800});
 assert.deepEqual([tv.correct,tv.predicted,tv.late],[r.trials[0].correct,r.trials[0].predicted,r.trials[0].late],'TV and report agree');
 // In time (classified at 17200): credited by both.
 const ok=pilotReport({manifests,events:[events[0],{...events[1],t:17200}]});assert.equal(ok.trials[0].correct,true);
});
test('0075-G §2: joined by gesture id; outside, undated and trial mismatch are reported',()=>{
 const m=(id,label,started)=>({kind:'trial',profile:'drill',trialId:id,label,status:'complete',started,ended:started+6800,recordedAt:started+11800,created:started-500,phaseMs});
 const manifests=[m('t1','forehand',10000),m('t2','backhand',30000)],w=s=>drillWindow(s).hit[0]+200;
 const events=[
  // Same peak time, different ids: each classification goes to its own gesture.
  {kind:'gesture',id:'00000000000000a1',peak:w(10000),arrival:w(10000)+300,features:{peakRotation:300}},{kind:'gesture',id:'00000000000000a2',peak:w(10000),arrival:w(10000)+310,features:{peakRotation:800}},
  {kind:'classified',t:w(10000)+320,gestureAt:w(10000),gestureId:'00000000000000a2',gestureTrialId:'t1',predicted:'forehand'},{kind:'classified',t:w(10000)+330,gestureAt:w(10000),gestureId:'00000000000000a1',gestureTrialId:'t9',predicted:'backhand'},
  {kind:'gesture',id:'00000000000000a3',peak:25000,arrival:25300,features:{peakRotation:800}},{kind:'classified',t:25320,gestureAt:25000,gestureId:'00000000000000a3',predicted:'forehand'},
  {kind:'gesture',id:'00000000000000a4',peak:null,arrival:w(30000)},
 ];
 const r=pilotReport({manifests,events});
 assert.equal(r.trials[0].predicted,'forehand','largest rotation decides, joined by id');assert.equal(r.trials[0].trialMismatch,1);
 assert.equal(r.outside.gestures,1,'free-play gesture listed, not assigned');assert.equal(r.trials[1].clockMissing,true);assert.equal(r.trials[1].validable,false);
});
test('0075-G §3: a short occlusion is not interpolated across its loss marker',()=>{
 const h=createHistory();h.push(1000,[0]);h.push(1120,[2]);
 assert.equal(h.at(1060).value[0],1,'without marker: interpolated (the counter-example of 0075-G)');
 const m=createHistory();m.push(1000,[0]);m.push(1033,null);m.push(1066,null);m.push(1120,[2]);
 assert.equal(m.at(1060),null,'wrist lost at 1033: no value at 1060');assert.equal(m.at(1010).value[0],0,'closer to the real sample than to the marker');
 assert.equal(m.at(1110).value[0],2);assert.equal(m.size(),2,'markers are not samples');assert.deepEqual(m.window(990,1200).map(s=>s.value[0]),[0,2]);
 assert.equal(m.at(1080),null,'nearest entry is the marker: unobserved');
 const tail=createHistory();tail.push(1000,[0]);tail.push(1033,null);assert.equal(tail.at(1040),null,'lost after the last sample');assert.equal(tail.last().value,null,'last() exposes the loss');
});
test('0075-G §3: contact text always shows the clock uncertainty and the racket source',()=>{
 const hand={at:()=>({value:[0,1,0],gap:5,source:'forearm'})},ball={at:()=>({value:[.3,1.3,0],gap:5})};
 const c=contactEstimate({t:1000,uncertainty:35,hand,ball});
 assert.match(contactText(c,1),/horloge ±35 ms/);assert.match(contactText(c,1),/avant-bras \(orientation du téléphone absente ou trop ancienne\)/);
 assert.match(contactText({...c,racket:'phone'},1),/orientée par le téléphone/);
 const u=contactText({status:'unobservable',uncertainty:60,reasons:['horloges imprécises : caméra non alignée']});
 assert.match(u,/^Contact non observable — horloges imprécises/);assert.match(u,/±60 ms/);
});
test('0075-G §3: a phone re-synchronisation inside a segment is written as a clock marker',async()=>{
 let t=0,tb={offset:5000,rtt:8};const sent=[];
 const r=createRecorder({send:async b=>{validate(b.capture);sent.push(b.capture);return {file:'f',motion:1,orientation:1,complete:true};},render:()=>{},clock:()=>t,later:()=>{},timebase:()=>tb});
 const ev={acceleration:{x:1,y:0,z:0},accelerationIncludingGravity:{x:0,y:9.8,z:0},rotationRate:{alpha:0,beta:50,gamma:0},interval:16};
 r.start();for(let i=0;i<100;i++){t+=16;r.motion(ev);r.orientation({alpha:1,beta:20,gamma:0});if(i===50){tb={offset:5012.5,rtt:6};r.tick();}if(i===70)r.tick();}
 r.stop();await new Promise(res=>setTimeout(res,0));
 const c=sent[0],marks=c.events.filter(e=>e.marker==='clock');assert.equal(c.clock.offset,5000,'header keeps the opening offset');
 assert.equal(marks.length,1,'one marker per change, none when unchanged');assert.equal(marks[0].info,'5012.5;6.0');
 assert.deepEqual(clockShifts([c]),{segments:1,n:1,p50:13,p95:13,max:12.5});
});
test('0077-G: orientation loss is an explicit marker, q → null → q, and a new grip clears older frames',()=>{
 const h=createHistory(),st={grip:null};
 trackRacket(h,{q:[1,0,0,0],grip:1,sensed:1000},1010,st);
 trackRacket(h,null,1040,st);trackRacket(h,null,1080,st);
 assert.equal(h.at(1050,{maxGap:150,interpolate:false}),null,'old orientation not reused during the loss');assert.equal(h.last().value,null,'last() exposes the loss (racketNow falls back to the forearm)');
 trackRacket(h,{q:[0,1,0,0],grip:1,sensed:1075},1090,st);assert.deepEqual(h.at(1100,{maxGap:150,interpolate:false}).value.q,[0,1,0,0],'a sample sensed before the end of the loss is kept');
 assert.equal(h.at(1060,{maxGap:150,interpolate:false}),null);
 trackRacket(h,{q:[0,0,1,0],grip:2,sensed:1200},1210,st);assert.equal(h.size(),1,'Recentrer: older grip frames cleared');assert.equal(st.grip,2);
});
test('0077-G: an unclassified dated gesture blocks the non-stroke classification verdict, not the game verdict',()=>{
 const phase=Object.fromEntries(DRILL_PHASES),manifests=[{kind:'trial',profile:'drill',trialId:'t1',label:'noise',status:'complete',started:10000,ended:16800,recordedAt:21800,created:9500,phaseMs:phase}];
 const r=pilotReport({manifests,events:[{kind:'gesture',id:'00000000000000b1',peak:14500,start:14440,arrival:14800,features:{peakRotation:600}}]});
 assert.equal(r.trials[0].unclassified,1);assert.equal(r.trials[0].validable,false);assert.equal(r.trials[0].correct,false,'no classification credit');
 assert.equal(r.trials[0].noTrigger,true,'no G1 hit: game-side success');assert.deepEqual(r.summary.noTrigger,{n:1,ok:1});
 assert.equal(r.summary.per.noise.planned,1);assert.equal(r.summary.per.noise.n,0);assert.equal(r.summary.per.noise.rateOfPlanned,0);
});
test('0083-G: one freshness rule for render and contact; provenance and age of the phone frame kept',()=>{
 const h=createHistory(),st={grip:null};
 trackRacket(h,{q:[1,0,0,0],at:1000,sensed:null,uncertainty:null,grip:1},1000,st);
 const f=racketFrame(h,1149);assert.deepEqual(f.q,[1,0,0,0]);assert.equal(f.timed,false,'arrival-dated frame stays flagged');assert.equal(f.ageMs,149);
 assert.equal(racketFrame(h,1151),null,'beyond RACKET_FRESH_MS: no phone frame, for the render as for the contact');assert.equal(RACKET_FRESH_MS,150);
 trackRacket(h,{q:[0,1,0,0],at:1300,sensed:1290,uncertainty:4,grip:1},1300,st);assert.deepEqual(racketFrame(h,1300),{q:[0,1,0,0],ageMs:10,timed:true,uncertainty:4});
 const hand={at:()=>({value:[0,1,0],gap:5,source:'phone',racketAgeMs:149,racketTimed:false})},ball={at:()=>({value:[0,1,0],gap:0})};
 const c=contactEstimate({t:1149,uncertainty:5,hand,ball});assert.equal(c.racketAgeMs,149);
 assert.match(contactText(c),/orientée par le téléphone \(mesure à 149 ms, non datée\)/);assert.ok(c.reasons.some(r=>/arrivée au serveur/.test(r)));
});
test('0079-G: unknown is never credited; classification and G1 are separate; joint verdict reported',()=>{
 const u=trialOutcome({label:'noise',status:'complete',window:W,gestures:[{peak:14500,predicted:'unknown',rotation:600}]});
 assert.equal(u.classification,'unknown');assert.equal(u.predicted,'unknown');assert.equal(u.correct,false);assert.equal(u.noTrigger,true);assert.equal(u.jointCorrect,false);
 const n=trialOutcome({label:'noise',status:'complete',window:W,gestures:[{peak:14500,predicted:'no_stroke'}],swings:[{t:14500,reason:'too_far',requestId:'A'}]});
 assert.equal(n.classification,'no_stroke');assert.equal(n.correct,true,'classifier right');assert.equal(n.noTrigger,false);assert.equal(n.jointCorrect,false);
 const e=trialOutcome({label:'noise',status:'complete',window:W});assert.equal(e.classification,'no_episode');assert.equal(e.jointCorrect,true);
 const fh=trialOutcome({label:'forehand',status:'complete',window:W,gestures:[G(14500,'forehand',{requestId:'b'})],swings:[{t:14490,reason:'too_far',requestId:'b'}]});
 assert.equal(fh.correct,true);assert.equal(fh.jointCorrect,false,'recognised but the engine refused the hit');
 const s=summarizeDrill([u,n,e,fh]);assert.deepEqual(s.noiseClasses,{unknown:1,no_stroke:1,no_episode:1});assert.equal(s.per.noise.correct,2);assert.equal(s.per.noise.joint,1);assert.equal(s.per.forehand.joint,0);
});
test('report: programme of 40 — planned, attempts, replays and missing complete trials are listed',()=>{
 const phase=Object.fromEntries(DRILL_PHASES),m=(id,label,status,started)=>({kind:'trial',profile:'drill',trialId:id,label,status,started,ended:started+6800,recordedAt:started+11800,created:started-500,phaseMs:phase});
 const r=pilotReport({manifests:[m('a','forehand','incomplete',10000),m('b','forehand','complete',30000),m('c','backhand','complete',50000)],events:[]});
 assert.equal(r.programme.forehand.expected,10);assert.equal(r.programme.forehand.attempts,2);assert.equal(r.programme.forehand.complete,1);assert.equal(r.programme.forehand.missingComplete,9);
 assert.equal(r.programme.smash.attempts,0);assert.equal(r.programme.smash.missingComplete,5);assert.equal(r.programme.total.expected,40);
});
test('0085-G: the joint verdict uses the G1 request of the chosen gesture; a serve needs reason=serve',()=>{
 const a=trialOutcome({label:'forehand',status:'complete',window:W,gestures:[G(14000,'forehand',{requestId:'A'})],swings:[{t:13900,reason:'too_far',requestId:'A'},{t:14400,reason:'return',requestId:'B'}]});
 assert.equal(a.correct,true);assert.equal(a.jointCorrect,false,'its own hit was refused');assert.equal(a.swingsAccepted,1,'the other hit stays a separate G1 fact');
 const s=trialOutcome({label:'serve',status:'complete',window:W,gestures:[G(14000,'serve',{requestId:'A'})],swings:[{t:13990,reason:'return',requestId:'A'}]});
 assert.equal(s.correct,true);assert.equal(s.missedServe,true);assert.equal(s.jointCorrect,false);
 const ok=trialOutcome({label:'serve',status:'complete',window:W,gestures:[G(14000,'serve',{requestId:'A'})],swings:[{t:13990,reason:'serve',requestId:'A'}]});assert.equal(ok.jointCorrect,true);
});
test('0085-G: the phone orientation uncertainty is shown apart from the gesture clock',()=>{
 const hand={at:()=>({value:[0,1,0],gap:5,source:'phone',racketAgeMs:10,racketTimed:true,racketUncertainty:80})},ball={at:()=>({value:[0,1,0],gap:0})};
 const c=contactEstimate({t:1000,uncertainty:5,hand,ball});assert.equal(c.racketUncertainty,80);
 const t=contactText(c);assert.match(t,/horloge ±5 ms/);assert.match(t,/horloge téléphone ±80 ms/);
});
test('server: gestures get an id; the classification traces gesture id and trial id',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'tp142-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const app=createApp({pin:'123456',captures:pathToFileURL(dir+sep)});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(()=>app.close());
 const base='http://127.0.0.1:'+app.server.address().port,post=async(p,b)=>(await fetch(base+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)})).json();
 const {admin}=await (await fetch(base+'/api/host')).json();await post('/api/reset',{admin,mode:'solo',immersive:true});const {token}=await post('/api/join',{name:'Ludo',pin:'123456'});
 await post('/api/trace',{admin,on:true});
 await post('/api/gesture',{token,features:{start:1000,peak:1080,end:1200,requestId:null,peakRotation:640,peakAccel:14,upRate:600,horizRate:120,gravityAge:16,cut:false,partial:false},clock:{offset:500,rtt:4}});
 const c=new AbortController(),rd=(await fetch(base+'/api/events',{signal:c.signal})).body.getReader();let s='';while(!s.includes('\n\n'))s+=new TextDecoder().decode((await rd.read()).value);c.abort();
 const g=JSON.parse(s.slice(6,s.indexOf('\n\n'))).diag.gestures.at(-1);assert.match(g.id,/^[0-9a-f]{16}$/);
 await post('/api/diag-label',{admin,series:'0000000000000000',index:0,requested:'none',predicted:'forehand',confidence:.8,gestureAt:g.peak,gestureId:g.id,gestureTrialId:'00112233aabbccdd'});
 await post('/api/trace',{admin,on:false});
 const ev=readdirSync(dir).filter(f=>f.startsWith('game-')).flatMap(f=>JSON.parse(readFileSync(join(dir,f),'utf8')).events);
 const k=ev.find(e=>e.kind==='classified');assert.equal(k.gestureId,g.id);assert.equal(k.gestureTrialId,'00112233aabbccdd');assert.equal(ev.find(e=>e.kind==='gesture').id,g.id);
});
