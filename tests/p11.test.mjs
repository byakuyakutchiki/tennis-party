import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {roomView,projectPoint,courtPoint} from '../public/court3d.js';
import {roomDepth} from '../public/room-rules.js';
import {athleteWorld,idlePose} from '../public/athlete3d.js';
import {REST,SKIN_BONES,skinMatrices,skinBuffers,skinAthlete,athleteTransforms} from '../public/athlete-model.js';
import {alignedPose} from '../public/rig-alignment.js';
import {createDisplayPose} from '../public/display-motion.js';
import {createPosePipeline} from '../public/pose-pipeline.js';
import {createApp} from '../server.mjs';
const delay=()=>new Promise(r=>setImmediate(r));
test('P1.1 TV camera keeps full player between HUD bands at all room extremes, both sides, while moving against court',()=>{
 for(const side of [1,-1])for(const x of [-1,0,1]){
  const projections=[];for(const z of [-1,0,1]){
   const anchor=courtPoint(roomDepth(side===1?0:1,z),270+side*x*215),{vp}=roomView(anchor,side,1.7);
   const f=projectPoint(anchor,vp),h=projectPoint([anchor[0],1.78,anchor[2]],vp);
   assert.ok(f.x>.18&&f.x<.82&&f.y<.85&&h.y>.30);assert.ok(f.y-h.y>.24&&f.y-h.y<.40);projections.push(f);
   const model=athleteWorld(idlePose(),anchor,side),joints=Object.values(model).map(p=>projectPoint(p,vp));
   assert.ok(joints.every(p=>p&&p.x>0&&p.x<1&&p.y>.15&&p.y<.86));
  }
  assert.ok(projections[0].y-projections[2].y>.10,'depth movement remains visible');
 }
});
test('P1.1 exactly shares aligned M0 x/y: no extra filter or offset in measured joints',()=>{
 const ref=idlePose(),rig={...ref},d=createDisplayPose({hold:150});let t=1000;
 for(let k=0;k<8;k++){const next=structuredClone(ref);next[14].x+=k*.07;next[16].y-=k*.06;
  const aligned=alignedPose(next,rig);d.update(aligned,t,{smooth:true,lockXY:true});const sampled=d.sample(t+1).pose;
  for(const [id,p] of Object.entries(next)){assert.equal(sampled[id].x,p.x);assert.equal(sampled[id].y,p.y);}
  const w=athleteWorld(sampled,[2,0,7],1),w2=athleteWorld(sampled,[4,0,2],1);
  for(const id of [11,12,13,14,15,16,23,24,25,26,27,28]){assert.ok(Math.abs(w2[id][0]-w[id][0]-2)<1e-8);assert.ok(Math.abs(w2[id][2]-w[id][2]+5)<1e-8);}
  t+=33;
 }
});
test('P1.1 GPU skin matrices are tied to the exact observed shoulder, elbow, wrist, hip, knee and ankle',()=>{
 const pose=structuredClone(REST);pose[14]=[.39,1.18,.12];pose[16]=[.22,1.44,.34];pose[25]=[-.28,.45,-.12];pose[27]=[-.36,.1,.18];
 const skin=skinMatrices(pose),t=athleteTransforms(pose);
 for(const [a,b,c] of [[11,13,15],[12,14,16],[23,25,27],[24,26,28]]){
  for(const [key,from,to] of [['b'+b,a,b],['b'+c,b,c]]){
   for(const id of [from,to]){
    const p=t[key].point(REST[id]);assert.ok(Math.hypot(...p.map((x,i)=>x-pose[id][i]))<1e-8);
    const k=SKIN_BONES.indexOf(key)*16,m=skin.matrices.slice(k,k+16),q=[...REST[id],1];
    const gpu=[0,1,2].map(r=>q.reduce((n,x,c)=>n+x*m[c*4+r],0));assert.ok(Math.hypot(...gpu.map((x,i)=>x-pose[id][i]))<1e-8);
   }
  }
 }
 assert.equal(skin.matrices.length,SKIN_BONES.length*16);assert.equal(skin.rotations.length,SKIN_BONES.length*9);
});
test('P1.1 baked original garment and skin buffers are finite, indexed, bounded and consistent with shader',()=>{
 const buffers=skinBuffers();assert.ok(buffers.some(g=>g.name==='shirt'&&g.needed.includes('b13')));assert.ok(buffers.some(g=>g.name==='shorts'&&g.needed.includes('b25')));
 let vertices=0;for(const g of buffers){const n=g.positions.length/3;vertices+=n;assert.equal(g.normals.length,g.positions.length);assert.equal(g.centers.length,g.positions.length);assert.equal(g.weights.length,g.positions.length);assert.ok(g.positions.every(Number.isFinite));assert.ok(g.indices.every(i=>i>=0&&i<n));for(let i=0;i<g.weights.length;i+=3){assert.ok(g.weights[i]>=0&&g.weights[i]<SKIN_BONES.length);assert.ok(g.weights[i+1]>=0&&g.weights[i+1]<SKIN_BONES.length);assert.ok(g.weights[i+2]>=0&&g.weights[i+2]<=1);}}
 assert.ok(vertices>7000&&vertices<20000);
 for(const a of [0,45,90,135,170]){const p=structuredClone(REST);const t=a*Math.PI/180;p[16]=[p[14][0]+.29*Math.sin(t),p[14][1]-.29*Math.cos(t),p[14][2]];const meshes=skinAthlete(p);assert.ok(meshes.length>15);assert.ok(meshes.every(g=>g.positions.every(Number.isFinite)&&g.normals.every(Number.isFinite)));}
});
test('P1.1 worker pipeline transfers one fresh frame, refuses queue, ignores late response after stop',async()=>{
 const jobs=[],results=[],frames=[];let terminated=false,worker;
 const p=createPosePipeline({onResult:d=>results.push(d),onFrame:(f,t)=>frames.push(t),workerFactory:()=>worker={postMessage(d){jobs.push(d);if(d.type==='init')queueMicrotask(()=>worker.onmessage({data:{type:'ready'}}));},terminate(){terminated=true;}},bitmapFactory:async()=>({close(){}}),fallbackFactory:()=>{throw Error('unexpected fallback');}});
 await p.start();assert.equal(p.mode(),'worker');const video={readyState:2,currentTime:1};
 assert.equal(p.request(video,1000),true);video.currentTime=2;assert.equal(p.request(video,1033),false);await delay();assert.equal(jobs.filter(d=>d.type==='frame').length,1);const j=jobs.at(-1);
 worker.onmessage({data:{type:'pose',job:j.job,t:j.t,landmarks:[]}});assert.equal(results.length,1);assert.deepEqual(frames,[1000]);assert.equal(p.request(video,1033),true);await delay();const late=jobs.at(-1);p.stop();worker.onmessage({data:{type:'pose',job:late.job,t:late.t,landmarks:[]}});assert.equal(results.length,1);assert.equal(terminated,true);
});
test('P1.1 worker startup failure uses explicit capped fallback, closes model',async()=>{
 let called=0,stopped=false,status=[];const p=createPosePipeline({onResult:()=>called++,onStatus:s=>status.push(s),workerFactory:()=>{throw Error('no worker');},fallbackFactory:async()=>({detectForVideo:()=>({landmarks:[],worldLandmarks:[]}),close:()=>{stopped=true;}})});
 await p.start();assert.equal(p.mode(),'secours');const v={readyState:2,currentTime:1};assert.equal(p.request(v,1000),true);v.currentTime=2;assert.equal(p.request(v,1016),false);assert.equal(p.request(v,1033),true);assert.equal(called,2);assert.ok(status.some(s=>s.includes('secours')));p.stop();assert.equal(stopped,true);
});
test('P1.1 worker and model remain host-only, independent Worker CSP forbids external connect',async t=>{
 const app=createApp({pin:'123456'});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(()=>app.close());const base='http://127.0.0.1:'+app.server.address().port;
 for(const p of ['/pose-worker.js','/pose-pipeline.js','/athlete-model.js','/athlete-garments.js']){
  const r=await fetch(base+p);assert.equal(r.status,200);assert.equal(await new Promise((ok,ko)=>http.get(base+p,{headers:{Host:'remote.invalid'}},x=>{x.resume();ok(x.statusCode);}).on('error',ko)),403);
  if(p==='/pose-worker.js')assert.match(r.headers.get('content-security-policy'),/connect-src 'self'/);
 }
});
