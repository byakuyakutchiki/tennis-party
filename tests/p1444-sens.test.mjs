// 0084-G — SYNTHETIC check of the forehand/backhand DIRECTION from raw MediaPipe image points (camera
// facing the player, image not mirrored), through compactNeutral/compactPose to the classifier.
// The phone rotation sign is INJECTED (±600 °/s): this validates the camera/frame processing, NOT the
// real sign of Ludovic's phone, which only the short live check (one forehand, one backhand) can confirm.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compactNeutral,compactPose,mapCompact} from '../public/room-tracking.js';
import {classifyStroke} from '../public/stroke-classifier.js';
const ASPECT=16/9,T=[700,850,940,1000,1060,1150],WRIST=[.26,.28,.32,.50,.68,.70];
// Raw image points: shoulder 11 (anatomical left) at x=.60, 12 (right) at x=.40, y=.42; wrist at y=.52.
function frame(hand,x){const p=Array.from({length:33},()=>({x:.5,y:.5,visibility:0}));p[11]={x:.60,y:.42,visibility:1};p[12]={x:.40,y:.42,visibility:1};p[hand==='left'?15:16]={x,y:.52,visibility:1};return p;}
// Right-handed forehand: wrist goes left→right in the raw camera image. Backhand and left-handed strokes are mirrored.
const path=(hand,stroke)=>WRIST.map(x=>(hand==='right')===(stroke==='forehand')?x:1-x);
const features=up=>({start:900,peak:1000,end:1150,peakRotation:650,peakAccel:14,upRate:up,horizRate:100,gravityAge:16,cut:false,partial:false});
function run(hand,stroke,up){
 const ref=compactNeutral(frame(hand,.5),null,ASPECT);assert.equal(ref.sign,-1,'facing the camera');
 const samples=path(hand,stroke).map((x,i)=>({t:T[i],pose:compactPose(frame(hand,x),null,ref)}));
 return {samples,c:classifyStroke({features:features(up),samples,context:{hand}})};
}
const CASES=[['right','forehand',600],['right','backhand',-600],['left','forehand',-600],['left','backhand',600]];
test('0084-G: raw image → compactPose: a right-handed forehand goes from the player\'s right to left',()=>{
 const {samples}=run('right','forehand',600),x=samples.map(s=>s.pose[16].x);
 assert.ok(Math.abs(x[0]-1.032)<.01&&Math.abs(x.at(-1)+.860)<.01,JSON.stringify(x));
 const b=run('right','backhand',-600).samples.map(s=>s.pose[16].x);assert.ok(Math.abs(b[0]+1.032)<.01&&Math.abs(b.at(-1)-.860)<.01,JSON.stringify(b));
});
for(const [hand,stroke,up] of CASES){
 test('0084-G: '+hand+'-handed '+stroke+' — camera alone, fusion, and opposite gyro → unknown',()=>{
  assert.equal(run(hand,stroke,NaN).c.label,stroke,'camera alone');
  const f=run(hand,stroke,up).c;assert.equal(f.label,stroke);assert.equal(f.sources,'fusion');
  const o=run(hand,stroke,-up).c;assert.equal(o.label,'unknown','phone and camera disagree: never forced');
 });
}
test('0084-G: lateral placement from raw shoulder centre, and no extra mirror after the pose worker',()=>{
 const at=cx=>{const p=frame('right',.5);p[11]={x:cx+.1,y:.42,visibility:1};p[12]={x:cx-.1,y:.42,visibility:1};return mapCompact(p,{left:.35,center:.5,right:.65}).x;};
 assert.deepEqual([at(.65),at(.50),at(.35)],[-1,0,1]);
 for(const f of ['pose-worker.js','pose-pipeline.js'])assert.doesNotMatch(readFileSync(new URL('../public/'+f,import.meta.url),'utf8'),/\.x\s*=\s*1\s*-|1-[a-z]+\.x/,f+' does not flip x');
});
