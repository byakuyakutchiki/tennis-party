import test from 'node:test';
import assert from 'node:assert/strict';
import {createPoseTracker,orientationQuaternion,projectRelative} from '../public/pose.js';
import {createCapture,append} from '../public/capture.js';
import {rejouer,createPoseTracker as baseline} from '../scripts/rejouer-pose.mjs';
import {createApp} from '../server.mjs';
const e=(t,alpha=0,beta=0,gamma=0)=>({t,alpha,beta,gamma,absolute:false});
test('G1: equivalent Euler representations produce same projected racket, including gamma wrap',()=>{
 const n=orientationQuaternion(e(0));
 const a=projectRelative(n,orientationQuaternion(e(0,0,0,91)));
 const b=projectRelative(n,orientationQuaternion(e(0,180,180,-89)));
 assert.ok(Math.abs(a.angle-b.angle)<1e-8);assert.ok(Math.abs(a.tilt-b.tilt)<1e-8);
 assert.ok(a.angle>88);const t=createPoseTracker();t.orientation(e(0));
 let prev=null;for(let i=1;i<=180;i++){const raw=i<=90?e(i*20,0,0,i):e(i*20,180,180,i-180);const p=t.orientation(raw);if(prev)assert.ok(Math.abs(p.angle-prev.angle)<4);prev=p;}
});
test('G1: missing alpha, duplicate timestamp, invalid calibration and gap handling',()=>{
 const tr=createPoseTracker();assert.equal(tr.orientation(e(0,0,80,0)),null);assert.equal(tr.orientation(e(1,null)),null);
 assert.deepEqual(tr.orientation(e(2)),{position:0,angle:0});assert.equal(tr.orientation(e(2,0,0,30)),null);
 assert.equal(tr.orientation(e(20,0,null,0)),null);assert.deepEqual(tr.orientation(e(500,0,0,60)),{position:0,angle:0});
 assert.ok(tr.orientation(e(520,0,0,60)).angle>0);tr.reset();assert.deepEqual(tr.orientation(e(530,0,0,50)),{position:0,angle:0});
});
test('G1: variable dt and discontinuities in synthetic replay, not real corpus',()=>{
 const c=createCapture({label:'play',durationMs:1000});let t=0;
 for(const [a,b,g,dt] of [[0,0,0,16],[0,0,10,20],[0,0,85,40],[180,180,-85,16],[180,180,-80,37],[0,0,0,20]]){append(c,'orientation',e(t,a,b,g),t);t+=dt;}
 const old=rejouer(c,baseline),next=rejouer(c,createPoseTracker);assert.ok(old.sauts>0);assert.equal(next.sauts,0);assert.equal(next.poses,old.poses);
});
test('G1: ramp response is measured and settles; no frozen racket',()=>{
 const tr=createPoseTracker();let crossing=null,p;
 for(let t=0;t<=1000;t+=20){const angle=Math.min(60,t*.2);p=tr.orientation(e(t,0,0,angle));if(crossing===null&&p.angle>=30)crossing=t;}
 const delay=crossing===null?Infinity:crossing-150;
 assert.ok(delay>=0&&delay<=100,'50% crossing delay '+delay+' ms');assert.ok(p.angle>59);
 console.log('G1 synthetic ramp crossing delay: '+delay+' ms');
});
test('G1: module served',async t=>{const app=createApp();await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(()=>app.close());const r=await fetch('http://127.0.0.1:'+app.server.address().port+'/pose.js');assert.equal(r.status,200);assert.match(await r.text(),/createPoseTracker/);});
