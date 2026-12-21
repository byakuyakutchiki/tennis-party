// P1.4b — SYNTHETIC tests of the phone gesture features and the candidate classifier.
// Signals are generated, not measured on Ludovic: they check rules and separation of
// ground truth, not the recognition rate (which needs the labelled real series).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createStrokeFeatures,validFeatures,verticality} from '../public/stroke-features.js';
import {classifyStroke,STROKES} from '../public/stroke-classifier.js';
const G=9.81;
// Phone at rest then one rotation burst about its screen normal (alpha), screen up (+1) or down (−1).
function gesture({screen=1,alpha=600,dt=16,gap=null}={}){
 const out=[],push=(t,a,acc=0)=>out.push({t,acceleration:{x:acc,y:0,z:0},accelerationIncludingGravity:{x:acc,y:0,z:screen*G},rotationRate:{alpha:a,beta:0,gamma:0}});
 let t=0;for(let i=0;i<20;i++)push(t+=dt,0);
 for(const k of [.5,1,.7,.35,.1]){t+=gap&&k===.7?gap:dt;push(t,alpha*k,k>.3?13:0);}
 for(let i=0;i<5;i++)push(t+=dt,0);
 return out;
}
const run=(events,f=createStrokeFeatures(),tag=null)=>{const out=[];for(const e of events){const r=f.update(e);if(r)out.push(r);if(tag&&e.rotationRate.alpha>250)f.tag(tag);}return out;};
test('phone features: signed rotation about the true vertical, independent of screen up or down',()=>{
 const [up]=run(gesture({screen:1,alpha:600}),undefined,'aaaaaaaaaaaaaaaa'),[down]=run(gesture({screen:-1,alpha:-600}));
 assert.equal(up.upRate,600);assert.equal(down.upRate,600);assert.equal(up.horizRate,0);assert.equal(up.requestId,'aaaaaaaaaaaaaaaa');
 assert.equal(up.peak-up.start,16);assert.ok(up.end>up.peak);assert.equal(up.partial,false);assert.equal(verticality(up),1);
 const [back]=run(gesture({alpha:-600}));assert.equal(back.upRate,-600);
 assert.ok(validFeatures(up));assert.equal(validFeatures({...up,peak:up.end+1}),null);assert.equal(validFeatures({...up,partial:'no'}),null);
});
test('phone features: an interrupted gesture is reported partial, never with a guessed peak',()=>{
 const r=run(gesture({gap:400}));assert.equal(r[0].partial,true);assert.equal(r[0].peak,null);assert.ok(validFeatures(r[0]));
});
// Anatomical wrist path (x = player's right, y = up, shoulder half width .43) around a peak at t=1000.
const path=(before,after,y=-.3,j=16)=>[...[700,760,820,880,940].map(t=>({t,pose:{[j]:{x:before,y,z:0}}})),...[1060,1120,1180].map(t=>({t,pose:{[j]:{x:after,y,z:0}}})),{t:1000,pose:{[j]:{x:(before+after)/2,y,z:0}}}].sort((a,b)=>a.t-b.t);
const F=(upRate,extra={})=>({start:900,peak:1000,end:1150,peakRotation:Math.abs(upRate)+100,peakAccel:14,upRate,horizRate:100,gravityAge:16,cut:false,partial:false,...extra});
test('classifier: forehand and backhand for a right-hander when phone and camera agree',()=>{
 const fh=classifyStroke({features:F(600),samples:path(.7,-.3),context:{hand:'right'}});assert.equal(fh.label,'forehand');assert.ok(fh.confidence>=.75);
 const bh=classifyStroke({features:F(-600),samples:path(-.5,.4),context:{hand:'right'}});assert.equal(bh.label,'backhand');
});
test('classifier: left-hander is mirrored anatomically, never by screen side',()=>{
 const fh=classifyStroke({features:F(-600),samples:path(-.7,.3,-.3,15),context:{hand:'left'}});assert.equal(fh.label,'forehand');
 const bh=classifyStroke({features:F(600),samples:path(.5,-.4,-.3,15),context:{hand:'left'}});assert.equal(bh.label,'backhand');
});
test('classifier: contradictory or weak signals give undetermined, never the opposite stroke',()=>{
 const c=classifyStroke({features:F(600),samples:path(-.5,.4),context:{hand:'right'}});assert.equal(c.label,'unknown');assert.match(c.reasons.join(),/désaccord/);
 const phoneOnly=classifyStroke({features:F(600),samples:[],context:{hand:'right'}});assert.equal(phoneOnly.label,'forehand');assert.match(phoneOnly.reasons.join(),/poignet non observé/);
 const weak=classifyStroke({features:F(200,{peakRotation:600,horizRate:560}),samples:[],context:{hand:'right'}});assert.equal(weak.label,'unknown');assert.equal(weak.candidate,'forehand');
 assert.equal(classifyStroke({features:{...F(600),partial:true,peak:null},samples:path(.7,-.3)}).label,'unknown');
 assert.equal(classifyStroke({features:F(null,{peakRotation:600,horizRate:null}),samples:[]}).label,'unknown');
});
test('classifier: overhead is a serve only when the player is serving, otherwise a smash',()=>{
 const high=path(.3,.1,1.2);
 assert.equal(classifyStroke({features:F(100,{horizRate:700,peakRotation:720}),samples:high,context:{serve:true}}).label,'serve');
 assert.equal(classifyStroke({features:F(100,{horizRate:700,peakRotation:720}),samples:high,context:{serve:false}}).label,'smash');
 // Wrist leaving through the top of the frame just before the peak.
 const exit=[{t:850,pose:{16:{x:.2,y:.8,z:0}}},{t:900,pose:{16:{x:.2,y:.9,z:0}}}];
 const e=classifyStroke({features:F(100,{horizRate:700,peakRotation:720}),samples:exit,context:{serve:true}});assert.equal(e.label,'serve');assert.match(e.reasons.join(),/sorti par le haut/);
});
test('classifier: small rotation and a still wrist is not a stroke',()=>{
 const c=classifyStroke({features:{...F(150),peakRotation:300},samples:path(.1,.05),context:{}});assert.equal(c.label,'no_stroke');
});
test('classifier never sees the requested label nor the server result (ground truth stays separate)',()=>{
 const input={features:F(600),samples:path(.7,-.3),context:{hand:'right'}};
 assert.deepEqual(classifyStroke({...input,requested:'backhand',label:'backhand',reason:'return'}),classifyStroke(input));
 assert.ok(STROKES.includes('unknown'));
 const src=readFileSync(new URL('../public/stroke-classifier.js',import.meta.url),'utf8').replace(/^\/\/.*$/gm,'');assert.doesNotMatch(src,/requested|reason===|series/);
 const play=readFileSync(new URL('../public/play.js',import.meta.url),'utf8').replace(/\r/g,''),from=play.indexOf('const c=classifyStroke('),call=play.slice(from,play.indexOf('\n',from));
 assert.ok(from>0);assert.match(call,/context:\{serve:/);assert.doesNotMatch(call,/series|requested|reason/);
});
test('offline replay uses the live phone module on the capture format and links G1 markers',async()=>{
 const {replayCapture,summarize}=await import('../scripts/audit/stroke-side-replay.mjs');
 const events=[{kind:'marker',t:0,marker:'start'},...gesture({alpha:600}).map(e=>({kind:'motion',t:e.t,acceleration:e.acceleration,gravity:e.accelerationIncludingGravity,rotation:e.rotationRate}))];
 events.splice(22,0,{kind:'marker',t:events[21].t,marker:'swing',info:'envoi'});
 const rows=replayCapture({events}),s=summarize(rows);
 assert.equal(rows.length,1);assert.equal(rows[0].g1,1);assert.equal(s.all.forehandSide,1);assert.equal(s.withG1,1);
});
test('phone wiring: hit carries the motion timestamp; features updated before the G1 trigger on the same sample',()=>{
 const src=readFileSync(new URL('../public/controller.js',import.meta.url),'utf8');
 const on=src.slice(src.indexOf('function onMotion'),src.indexOf('function sendGesture'));
 const update=on.indexOf('strokes.update({t:at,timed,');
 const g1=on.indexOf('hit(stats.power,at,timed)'),g2=on.indexOf('hit(s.power,at,timed)');
 assert.ok(update>=0&&g1>update&&g2>update);
 assert.match(src,/strokes\.tag\(rid\)/);
 assert.match(on,/const at=Number\.isFinite\(e\.timeStamp\)&&e\.timeStamp>0\?e\.timeStamp:performance\.now\(\)/);
 assert.match(on,/timed=Number\.isFinite\(e\.timeStamp\)&&e\.timeStamp>0&&e\.timeStamp<=performance\.now\(\)\+5&&e\.timeStamp>=performance\.now\(\)-250/);
 // G1 rule itself unchanged: first active sample after quiet.
 assert.match(on,/if\(stats\.quiet\)armed=true;if\(stats\.active&&armed&&neutral\)\{armed=false;hit\(stats\.power,at,timed\);\}/);
});
