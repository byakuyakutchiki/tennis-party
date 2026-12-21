import test from 'node:test';
import assert from 'node:assert/strict';
import { solveHumanReturn, RETURN_PROFILES } from '../public/return-law.js';
import { GRAVITY, NET_X, NET_HEIGHT, ROOM_H, UNITS_PER_M, SUBSTEP_HZ, flight, advance, glide } from '../public/ball-physics.js';
import { tickRoom, launchRoom } from '../public/room-rules.js';

const U = UNITS_PER_M, H = 1 / SUBSTEP_HZ;
const ball = (z = 50, x = 100, y = 270) => ({x, y, z, vx: -430, vy: 0, vz: -90, bounces: 1, hitter: 1});
const options = {aim: 0, power: .5};
const near = (a,b,eps=1e-8) => assert.ok(Math.abs(a-b) <= eps, `${a} vs ${b} (tolerance ${eps})`);
const velocity = (b,slot,intent,o=options) => {
  const v=solveHumanReturn(b,slot,intent,o);
  assert.ok(v, 'expected a physically feasible candidate');
  assert.deepEqual(Object.keys(v).sort(), ['vx','vy','vz']);
  return v;
};
function metrics(b,v) {
  const t = (v.vz+Math.sqrt(v.vz*v.vz+2*GRAVITY*b.z))/GRAVITY;
  const a = {...b,...v,bounces:0};
  const ground = flight(a,t);
  const netT=(NET_X-b.x)/v.vx;
  return {t,ground,net:flight(a,netT).z,apex:v.vz>0?b.z+v.vz*v.vz/(2*GRAVITY):b.z,netT,a};
}
// Actual existing integrator; independent event recorder observes what happened.
function integrate(a) {
  const holder = {ball:{...a}, live:true};
  let event, elapsed=0;
  const rules={live:g=>g.live,on(kind,q,g){event={kind,ball:{...q},at:elapsed+H};g.live=false;return 'stop';}};
  for(let i=0;i<1200&&holder.live;i++){advance(H,holder,rules);elapsed+=H;}
  assert.ok(event,'an event must occur');
  return event;
}
function actualMatch(a,slot) {
  const g={phase:'playing',ball:{...a,hitter:slot,bounces:0},body:{at:0},aiSlot:null,training:null,score:[0,0],serve:0};
  for(let i=0;i<1200&&g.phase==='playing'&&g.ball.bounces===0;i++){
    const now=(i+1)*H*1000;g.body={at:now};
    tickRoom(g,H,now,()=>assert.fail('no AI stroke expected'),now-H*1000);
  }
  return g;
}

test('B0 no intent, unknown, invalid, impossible or inherited key => null', () => {
  for(const intent of [null,undefined,'','forehand','lift','toString','__proto__',{}])
    assert.equal(solveHumanReturn(ball(),0,intent,options),null);
  for(const bad of [{aim:NaN,power:.5},{aim:2,power:.5},{aim:0,power:Infinity},{aim:0,power:-1},{}])
    assert.equal(solveHumanReturn(ball(),0,'drive',bad),null);
  for(const b of [null,{},ball(0),ball(-1),ball(50,600),ball(50,-301),ball(50,100,541)])
    assert.equal(solveHumanReturn(b,0,'drive',options),null);
  assert.equal(solveHumanReturn(ball(),2,'drive',options),null);
  assert.equal(solveHumanReturn(ball(),0,'drive'),null);
  assert.equal(solveHumanReturn(ball(),0,'drive',null),null);
});
test('B0 three profiles distinct with same high starting point; no input mutation', () => {
  const b=Object.freeze(ball(110));const snapshot={...b};
  const lob=metrics(b,velocity(b,0,'lob')),drive=metrics(b,velocity(b,0,'drive')),smash=metrics(b,velocity(b,0,'smash'));
  assert.ok(lob.apex>drive.apex&&drive.apex>smash.apex);
  assert.ok(lob.t>drive.t&&drive.t>smash.t);
  assert.ok(smash.a.vz<0);
  assert.ok(lob.net>NET_HEIGHT&&drive.net>NET_HEIGHT&&smash.net>NET_HEIGHT);
  assert.deepEqual(b,snapshot);
  for(const m of [lob,drive,smash])assert.deepEqual([m.a.x,m.a.y,m.a.z],[b.x,b.y,b.z]);
});
test('B0 power monotonically changes longitudinal speed; landing not magically moved',()=>{
  for(const [intent,p] of Object.entries(RETURN_PROFILES)){
    const b=ball(126,180);let previous=0;
    for(const power of [0,.25,.5,.75,1]){
      const v=velocity(b,0,intent,{aim:0,power});
      assert.ok(v.vx>previous);previous=v.vx;
      near(v.vx/U,p.minSpeed+(p.maxSpeed-p.minSpeed)*power);
      near(metrics(b,v).ground.x,NET_X+p.targetDepth);
    }
  }
});
test('B0 smash low and high-but-too-far/weak are explicitly impossible',()=>{
  assert.equal(solveHumanReturn(ball(50),0,'smash',options),null);
  assert.equal(solveHumanReturn(ball(88,-35),0,'smash',{aim:0,power:0}),null);
  const b=ball(110,100),v=velocity(b,0,'smash',{aim:0,power:1});
  assert.ok(v.vz<0);
});
test('B0 3 profiles, both sides, 3 aim values and 3 powers: real integrator vs analytic landing',()=>{
  let n=0;
  for(const [intent,p] of Object.entries(RETURN_PROFILES))for(const slot of [0,1])for(const aim of [-1,0,1])for(const power of [0,.5,1]){
    const b=ball(intent==='smash'?126:50,slot===0?180:780,slot===0?200:340);
    const v=velocity(b,slot,intent,{aim,power});
    const m=metrics(b,v),e=integrate(m.a);
    assert.equal(e.kind,'ground');
    near(m.ground.x,NET_X+(slot===0?1:-1)*p.targetDepth);
    near(m.ground.y,ROOM_H/2+aim*172);
    assert.ok(m.net>NET_HEIGHT);
    near(e.ball.x,m.ground.x,Math.abs(v.vx)*H+1e-7);
    near(e.ball.y,m.ground.y,Math.abs(v.vy)*H+1e-7);
    assert.ok(e.at>=m.t-1e-8&&e.at<=m.t+H+1e-8);
    const drawn=glide(m.a,m.t/2),actual=flight(m.a,m.t/2);
    for(const axis of ['x','y','z'])near(drawn[axis],actual[axis]);
    const g=actualMatch(m.a,slot);
    assert.equal(g.ball.bounces,1);
    assert.equal(g.phase,'playing');
    assert.deepEqual(g.score,[0,0]);
    n++;
  }
  assert.equal(n,54);
});
test('B0 full court half-turn symmetry with legacy absolute aim (not left-hand classification)',()=>{
  for(const intent of Object.keys(RETURN_PROFILES)){
    const a=ball(126,180,185),b=ball(126,960-a.x,ROOM_H-a.y);
    const v=velocity(a,0,intent,{aim:.6,power:.5}),w=velocity(b,1,intent,{aim:-.6,power:.5});
    near(v.vx,-w.vx);near(v.vy,-w.vy);near(v.vz,w.vz);
  }
});
test('B0 real net fault is not rescued; match awards the opponent a point',()=>{
  for(const slot of [0,1]){
    const b=ball(8,slot===0?400:560);
    const v=velocity(b,slot,'drive',{aim:0,power:1});
    const m=metrics(b,v);
    assert.ok(m.net<NET_HEIGHT);
    assert.equal(integrate(m.a).kind,'net');
    const g=actualMatch(m.a,slot);
    assert.equal(g.phase,'ready');
    assert.deepEqual(g.score,slot===0?[0,1]:[1,0]);
    const drawn=glide(m.a,m.netT+.05);
    near(drawn.x,NET_X,1e-7);
  }
});
test('B0 actual match still awards faults for externally injected wide or long trajectories',()=>{
  const b=ball(50),v=velocity(b,0,'drive'),m=metrics(b,v);
  // Deliberate external faults; B0 targets are inside court, so these are
  // tests of the existing referee, not a claim that B0 provides free aim.
  for(const ruined of [{...m.a,vy:900},{...m.a,vx:v.vx*1.6}]){
    const g=actualMatch(ruined,0);
    assert.equal(g.phase,'ready');
    assert.deepEqual(g.score,[0,1]);
  }
});
test('B0 glide around bounce agrees with existing restitution; no alternate render path',()=>{
  const b=ball(50),m=metrics(b,velocity(b,0,'drive'));
  near(glide(m.a,m.t).z,0,1e-7);
  const after=glide(m.a,m.t+.05);
  assert.ok(after.z>0&&after.x>m.ground.x);
  // Historical integrator bounces on the sub-step grid, not exactly at the root.
  const holder={ball:{...m.a},live:true};
  const rules={live:g=>g.live,on(kind){assert.equal(kind,'ground');return 'bounce';}};
  const total=m.t+.05;
  for(let t=0;t<total-1e-10;){const h=Math.min(H,total-t);advance(h,holder,rules);t+=h;}
  near(holder.ball.x,after.x,Math.abs(m.a.vx)*H+.1);
  near(holder.ball.z,after.z,Math.abs(m.ground.vz)*H*2+.1);
});
test('B0 pure solver cannot mutate historic launchRoom (1,000 deterministic states)',()=>{
  let seed=9421;
  const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
  for(let i=0;i<1000;i++){
    const slot=i%2,x=20+rnd()*280,b=ball(8+rnd()*118,slot===0?x:960-x,55+rnd()*430);
    const a={ball:{...b},phase:'playing'},c=structuredClone(a),aim=2*rnd()-1,power=rnd();
    launchRoom(a,slot,aim,power,'return');
    solveHumanReturn(c.ball,slot,['lob','drive','smash'][i%3],{aim,power});
    launchRoom(c,slot,aim,power,'return');
    assert.deepEqual(c,a);
  }
});
