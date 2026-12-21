import test from 'node:test';
import assert from 'node:assert/strict';
import { solveHumanReturn } from '../public/return-law.js';
import { solveHumanReturnCandidate, LOB_CANDIDATE } from '../public/lob-law-candidate.js';
import { GRAVITY, UNITS_PER_M as U, NET_X, NET_HEIGHT, ROOM_H, SUBSTEP_HZ, flight, advance } from '../public/ball-physics.js';
import { tickRoom } from '../public/room-rules.js';
import { roomView, projectPoint, courtPoint } from '../public/court3d.js';

const H=1/SUBSTEP_HZ;
const b0=(x=100,y=270,z=30)=>({x,y,z,vx:-440,vy:0,vz:-90,bounces:1,hitter:1});
function landing(b,v) {
  assert.ok(v);
  const a={...b,...v,bounces:0};
  const t=(v.vz+Math.sqrt(v.vz*v.vz+2*GRAVITY*b.z))/GRAVITY;
  return {a,t,apex:(b.z+Math.max(0,v.vz)**2/(2*GRAVITY))/U,ground:flight(a,t)};
}
// Sample the *existing* camera's actual projection, not pixels or a new camera.
// Include centre and six radius extrema (a conservative sample, not a proof of
// rasterization). All trajectories use the true 120 Hz integrator up to first event.
function observe(b,v,anchorX,anchorY,slot,aspect){
  const {a}=landing(b,v),{vp}=roomView(courtPoint(anchorX,anchorY),slot===0?1:-1,aspect);
  let min=Infinity,off=0,n=0,event=null;
  const state={ball:{...a},live:true};
  const rules={live:x=>x.live,on(kind,q,g){event=kind;g.live=false;return 'stop';}};
  const sample=()=>{
    const s=state.ball;
    const c=courtPoint(s.x,s.y,Math.max(2,s.z));
    const ps=[[0,0,0],[.05,0,0],[-.05,0,0],[0,.05,0],[0,-.05,0],[0,0,.05],[0,0,-.05]]
      .map(d=>projectPoint(c.map((x,i)=>x+d[i]),vp));
    if(ps.some(p=>!p||p.x<0||p.x>1||p.y<0||p.y>1))off++;
    for(const p of ps)if(p)min=Math.min(min,p.y);
    n++;
  };
  sample();
  for(let i=0;i<1200&&state.live;i++){advance(H,state,rules);sample();}
  assert.ok(event);
  return {off,n,min,event};
}
const close=(a,b,e=1e-8)=>assert.ok(Math.abs(a-b)<e,`${a} vs ${b}`);

test('B0.1 reproduces the old lob leaving the unchanged camera and the candidate remains in frame',()=>{
  const b=b0(),o={aim:0,power:.5};
  const old=observe(b,solveHumanReturn(b,0,'lob',o),100,270,0,16/9);
  const next=observe(b,solveHumanReturnCandidate(b,0,'lob',o),100,270,0,16/9);
  assert.ok(old.off>50,'old flaw must actually occur');
  assert.equal(next.off,0);
  assert.equal(next.event,'ground');
  assert.ok(next.min>.1);
});
test('B0.1 the weak scoop no longer rises higher than the powerful scoop; actual landing moves deeper',()=>{
  const b=Object.freeze(b0()),snap={...b};let prev=null;
  for(const power of [0,.25,.5,.75,1]){
    const v=solveHumanReturnCandidate(b,0,'lob',{aim:0,power}),m=landing(b,v);
    if(prev){assert.ok(m.apex>prev.apex);assert.ok(m.ground.x>prev.ground.x);assert.ok(v.vx>prev.vx);}
    assert.ok(v.vz>0&&v.vx/U<=LOB_CANDIDATE.maxLongitudinalMps);
    assert.ok(flight(m.a,(NET_X-b.x)/v.vx).z>NET_HEIGHT);
    assert.equal(observe(b,v,100,270,0,16/9).event,'ground');
    close(m.apex,3.2+.7*power);
    prev={...m,vx:v.vx};
  }
  assert.deepEqual(b,snap);
});
test('B0.1 90 camera/aim/power cases: both sides, three directions, five powers, three aspect ratios',()=>{
  let n=0;
  for(const slot of [0,1])for(const aim of [-1,0,1])for(const power of [0,.25,.5,.75,1])for(const aspect of [4/3,16/9,21/9]){
    const x=slot===0?100:860,b=b0(x,270);
    const v=solveHumanReturnCandidate(b,slot,'lob',{aim,power});
    const result=observe(b,v,x,270,slot,aspect);
    assert.equal(result.off,0,JSON.stringify({slot,aim,power,aspect,result}));
    assert.equal(result.event,'ground');
    n++;
  }
  assert.equal(n,90);
});
test('B0.1 full half-turn mirror; high starting ball still rises without altering origin',()=>{
  for(const power of [0,.5,1]){
    const a=Object.freeze(b0(100,185,126)),b=Object.freeze(b0(860,ROOM_H-185,126));
    const v=solveHumanReturnCandidate(a,0,'lob',{aim:.6,power}),w=solveHumanReturnCandidate(b,1,'lob',{aim:-.6,power});
    close(v.vx,-w.vx);close(v.vy,-w.vy);close(v.vz,w.vz);
    assert.ok(landing(a,v).apex>=a.z/U+.65-1e-8);
  }
});
test('B0.1 physical net loss is not magically corrected; actual referee scores',()=>{
  const b=b0(479,270,8),v=solveHumanReturnCandidate(b,0,'lob',{aim:0,power:.5}),m=landing(b,v);
  assert.ok(flight(m.a,(NET_X-b.x)/v.vx).z<NET_HEIGHT);
  const match={phase:'playing',ball:{...m.a,hitter:0},body:{at:0},aiSlot:null,training:null,score:[0,0],serve:0};
  for(let i=0;i<1200&&match.phase==='playing';i++){
    const now=(i+1)*H*1000;match.body={at:now};
    tickRoom(match,H,now,()=>assert.fail('no AI stroke expected'),now-H*1000);
  }
  assert.equal(match.phase,'ready');assert.deepEqual(match.score,[0,1]);
});
test('B0.1 drive and smash remain exactly B0 for 1,000 deterministic cases each; unknown stays unknown',()=>{
  let seed=9421;
  const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
  for(let i=0;i<1000;i++){
    const slot=i%2,x=rnd()*479,b=b0(slot===0?x:960-x,55+rnd()*430,8+rnd()*118);
    const o={aim:rnd()*2-1,power:rnd()};
    for(const intent of ['drive','smash','unknown',null])
      assert.deepEqual(solveHumanReturnCandidate(b,slot,intent,o),solveHumanReturn(b,slot,intent,o));
  }
  for(const bad of [null,undefined,{}, {aim:0,power:NaN}])
    assert.equal(solveHumanReturnCandidate(b0(),0,'lob',bad),null);
});
test('B0.1 broader screen-centre sweep distinguishes already-out-of-frame origins from later exits', t=>{
  // Deterministic stress grid, NOT observed strokes or hit-rate statistics.
  // Some starting balls are deliberately outside the frame before the hit.
  let n=0,oldLater=0,newLater=0,oldInitial=0,newInitial=0,oldNet=0,newNet=0;
  function classify(b,v,ax,ay){
    const {vp}=roomView(courtPoint(ax,ay),1,16/9);
    const holder={ball:{...b,...v,bounces:0},live:true};
    const rules={live:x=>x.live,on(kind,q,g){g.live=false;event=kind;return 'stop';}};
    let event=null,first=-1;
    function inspect(i){
      const q=holder.ball,p=projectPoint(courtPoint(q.x,q.y,Math.max(2,q.z)),vp);
      if(first===-1&&(!p||p.x<0||p.x>1||p.y<0||p.y>1))first=i;
    }
    inspect(0);
    for(let i=1;i<=1200&&holder.live;i++){advance(H,holder,rules);inspect(i);}
    assert.ok(event);
    return {first,event};
  }
  for(const ax of [-115,-35,55,145])for(const dx of [-70,0,100,150])
  for(const ay of [55,270,485])for(const dy of [-55,0,55])for(const z of [8,30,50,100,126])
  for(const aim of [-1,0,1])for(const power of [0,.5,1]){
    const b=b0(ax+dx,ay+dy,z),o={aim,power};
    const old=solveHumanReturn(b,0,'lob',o),next=solveHumanReturnCandidate(b,0,'lob',o);
    if(!old||!next)continue;
    const a=classify(b,old,ax,ay),c=classify(b,next,ax,ay);
    n++;oldInitial+=a.first===0;newInitial+=c.first===0;oldLater+=a.first>0;newLater+=c.first>0;
    oldNet+=a.event==='net';newNet+=c.event==='net';
  }
  assert.equal(n,6480);
  assert.equal(newInitial,oldInitial,'candidate must not move launch position');
  assert.ok(oldLater>0,'baseline must exhibit the issue');
  assert.equal(newLater,0,'no new screen-centre exits among initially visible samples on this grid');
  assert.ok(newNet>0,'net faults are not hidden');
  t.diagnostic(JSON.stringify({n,oldInitial,newInitial,oldLater,newLater,oldNet,newNet}));
});
