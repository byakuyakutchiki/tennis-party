// A1 (contrat 0135-C amendé par 0136-G) — SYNTHETIC engine tests of the rebound at the SURFACE, « Contact tamis » training
// only. Oracle: tests/oracles (independent, imports nothing from the game). Red before A1 (the engine bounces the CENTRE at
// z = 0 at the end of a sub-step and publishes no event), green after. The historic path (normal game, training without
// the option) is covered bit for bit by tests/p17-a0-parite.test.mjs and must stay so.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as X from './oracles/balistique-exacte.mjs';
import {tickRoom,roomBase} from '../public/room-rules.js';

const RADII=[.0335,.05,.10];
const prng=seed=>{let s=seed>>>0;return ()=>{s=s+0x6D2B79F5>>>0;let t=s;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296;};};
const U=(r,a,b)=>a+(b-a)*r();
const CAL={'33 ms':()=>()=>.033,'47 ms':()=>()=>.047,'1/120 s':()=>()=>1/120,'irrégulier 30–70 ms':()=>(r=>()=>.03+.04*r())(prng(11))};
const T0=10_000;
function game(radius,ball,{contact=true}={}){
 return {placement:'room',mode:'solo',aiSlot:1,players:['Ludo','IA'],phase:'playing',serve:0,score:[0,0],winner:null,paddles:[270,270],strokes:[null,null],
  depths:[roomBase(0),roomBase(1)],body:{position:0,at:T0,hand:'right',depth:0},ball:{...ball},
  training:{kind:'forehand',ball:true,slow:false,last:null,...(contact?{contact:{D:150,margin:0,radius}}:{})}};
}
// Ticks of the calendar from T0: tick k integrates [t0, t0 + dt] (t0 passed as the start of the simulated step, ms).
function fly(g,next,{until=()=>false,max=400,ticks=null}={}){let t=T0;
 for(let k=0;k<max&&g.phase==='playing'&&!until(g);k++){const dt=next(),t0=t;t+=dt*1000;g.body.at=t-5;tickRoom(g,dt,t,()=>false,t0);ticks?.push({t,ball:{...g.ball},phase:g.phase});}
 return t;}
const close=(a,b,e,m)=>assert.ok(Math.abs(a-b)<=e,(m?m+' : ':'')+a+' ≠ '+b+' ± '+e);
const bounceScene=r=>({x:480+U(r,100,250),y:U(r,100,440),z:U(r,8,60),vx:U(r,100,300),vy:U(r,-50,50),vz:U(r,-200,100),bounces:0,hitter:0});

for(const R of RADII)for(const [cal,mk] of Object.entries(CAL))test('A1 R1 surface ('+R*100+' cm, ticks '+cal+'): the bounce event is at the exact instant and point, centre at z = R exactly', ()=>{
 const r=prng(Math.round(R*1e4)+cal.length);
 for(let k=0;k<60;k++){const s=bounceScene(r),g=game(R,s),o=X.bounceR(s,R*X.U);
  fly(g,mk(),{until:g=>(g.bounceEvents??[]).length>0});
  const e=(g.bounceEvents??[])[0];assert.ok(e,'no bounce event published (scene '+k+')');
  close(e.t,T0+o.t*1000,1e-6,'instant (ms)');close(e.x/X.U,o.at.x/X.U,1e-6,'x (m)');close(e.y/X.U,o.at.y/X.U,1e-6,'y (m)');assert.equal(e.z,R*X.U,'centre at R');
  assert.equal(e.end,false);close(e.vAfter.vz,o.after.vz,1e-6,'vz after');close(e.vAfter.vx,o.after.vx,1e-6,'vx after');}
});
for(const [cal,mk] of Object.entries(CAL))test('A1 R2 after the bounce ('+cal+'): restitution once and the rest of the sub-step flown — every later tick equals the exact path within 1e-6 m', ()=>{
 const r=prng(5+cal.length);let checked=0;
 for(let k=0;k<60;k++){const R=RADII[k%3],s=bounceScene(r),g=game(R,s),o=X.bounceR(s,R*X.U),ticks=[];
  fly(g,mk(),{ticks,until:g=>(g.bounceEvents??[]).length>1});
  for(const tk of ticks){const tau=(tk.t-T0)/1000;if(tk.phase!=='playing'||tau<=o.t)continue;const second=X.groundTimeR(o.after,R*X.U);if(tau-o.t>=second)break;
   const e=X.at(o.after,tau-o.t);for(const c of ['x','y','z','vz'])close(tk.ball[c]/X.U,e[c]/X.U,1e-6,c+' '+(tau*1000).toFixed(1)+' ms');assert.ok(tk.ball.z>=R*X.U-1e-9,'never under the surface');checked++;}}
 assert.ok(checked>300,'ticks checked '+checked);
});

// ---------- R3: chronology inside one sub-step (0136-G §4), with ties, starts on the surface, end of the point once.
const one=(ball,{R=.05,dt=.033,contact=true}={})=>{const g=game(R,ball,{contact});fly(g,()=>dt,{max:200});return g;};
test('A1 R3: net crossed before the ground in the same sub-step → net fault, no ground event', ()=>{
 const g=one({x:479,y:270,z:2.2,vx:600,vy:0,vz:-30,bounces:0,hitter:0});
 assert.equal(g.training.last,1);assert.deepEqual(g.bounceEvents??[],[]);
});
test('A1 R3: ground before the net in the same sub-step → the hitter bounces on his own side (fault), the net is never judged', ()=>{
 const g=one({x:476,y:270,z:2.05,vx:600,vy:0,vz:-30,bounces:0,hitter:0});
 assert.equal(g.training.last,1);const e=(g.bounceEvents??[]);assert.equal(e.length,1);assert.equal(e[0].end,true);assert.ok(e[0].x<480,'own side');
});
test('A1 R3: ground before leaving the volume (after a first bounce) → second bounce ends the point at its exact place; out never judged', ()=>{
 const g=one({x:1250,y:270,z:2.05,vx:600,vy:0,vz:-30,bounces:1,hitter:0});
 assert.equal(g.training.last,0);const e=g.bounceEvents??[];assert.equal(e.length,1);assert.equal(e[0].end,true);assert.ok(e[0].x<=1260);
});
test('A1 R3: leaving the volume before the ground → out, no ground event', ()=>{
 const g=one({x:1259,y:270,z:2.6,vx:600,vy:0,vz:-30,bounces:1,hitter:0});
 assert.equal(g.training.last,0);assert.deepEqual(g.bounceEvents??[],[]);
});
test('A1 R3: start exactly on the surface — ascending: no event at t = 0; descending: event at t0; resting: two events then the end, no loop', ()=>{
 const R=.05,up=one({x:700,y:270,z:R*X.U,vx:100,vy:0,vz:50,bounces:0,hitter:0},{R});assert.ok((up.bounceEvents??[]).every(e=>e.t>T0),'no event at t = 0 going up');
 const g=game(R,{x:700,y:270,z:R*X.U,vx:100,vy:0,vz:-50,bounces:0,hitter:0});tickRoom(g,.033,T0+33,()=>false,T0);
 assert.equal(g.bounceEvents?.[0]?.t,T0,'descending: event at the start');
 const still=game(R,{x:700,y:270,z:R*X.U,vx:100,vy:0,vz:0,bounces:0,hitter:0});tickRoom(still,.033,T0+33,()=>false,T0);
 assert.equal(still.phase,'ready');assert.deepEqual((still.bounceEvents??[]).map(e=>e.end),[false,true]);
});
test('A1 R3: a ball starting UNDER the surface while descending touches the ground at t0 (centre set to R), once', ()=>{
 const R=.05,g=game(R,{x:700,y:270,z:1,vx:100,vy:0,vz:-40,bounces:0,hitter:0});tickRoom(g,.033,T0+33,()=>false,T0);
 const e=g.bounceEvents??[];assert.equal(e[0]?.t,T0);assert.equal(e[0]?.z,R*X.U);assert.equal(e.filter(x=>!x.end).length,1);
});
test('A1 R3: the first bounce is judged at its EXACT point — just inside the baseline although the sub-step ends beyond it', ()=>{
 // Exact surface contact 1 cm inside the baseline (x = 955 − 0.4 u), the ball moving away at 300 u/s.
 const R=.05,vz=-150,vx=300,tg=.02,z=R*X.U-vz*tg+X.G*tg*tg/2,s={x:955-.4-vx*tg,y:270,z,vx,vy:0,vz,bounces:0,hitter:0},o=X.bounceR(s,R*X.U);
 close(o.at.x,954.6,1e-9,'scene');const g=game(R,s);tickRoom(g,.033,T0+33,()=>false,T0);
 assert.equal(g.phase,'playing','in: the rally goes on');assert.equal(g.bounceEvents?.[0]?.end,false);close(g.bounceEvents[0].x,954.6,1e-9);
});
test('A1 R3: tie — net and ground at the same instant → historic order (net first)', ()=>{
 // Ball reaching x = 480 when its surface reaches the ground (dyadic values; equal within 1e-12 s counts as a tie).
 const R=.05,vz=-128,vx=256,tg=1/64,s={x:480-vx*tg,y:270,z:R*X.U-vz*tg+X.G*tg*tg/2,vx,vy:0,vz,bounces:0,hitter:0};
 const g=game(R,s);tickRoom(g,.033,T0+33,()=>false,T0);assert.equal(g.training.last,1);assert.deepEqual(g.bounceEvents??[],[],'net first');
});
test('A1 R3: second bounce → one end event, the point is over once, nothing moves after it within the tick', ()=>{
 const g=one({x:700,y:270,z:10,vx:100,vy:0,vz:-60,bounces:1,hitter:0},{dt:.2});
 assert.equal(g.phase,'ready');assert.equal(g.training.last,0);const e=g.bounceEvents??[];assert.equal(e.length,1);assert.equal(e[0].end,true);
 assert.deepEqual(g.ball,{x:480,y:270,z:0,vx:0,vy:0,vz:0,bounces:0,hitter:null},'ball reset by the point only');
});
test('A1 R3: events numbered, at most 4 kept, dated from the START of the simulated step (t0), never from `now`', ()=>{
 const g=game(.05,{x:700,y:270,z:10,vx:100,vy:0,vz:-60,bounces:0,hitter:0});
 g.body.at=99_990;tickRoom(g,.033,99_999,()=>false,T0);// now far from the simulated step: the event must not use it
 const o=X.bounceR({x:700,y:270,z:10,vx:100,vy:0,vz:-60},.05*X.U);close(g.bounceEvents[0].t,T0+o.t*1000,1e-6);assert.equal(g.bounceEvents[0].seq,1);
});
test('A1 control: without the option the engine is unchanged — no event, centre at z = 0 at the end of a sub-step', ()=>{
 const g=one({x:700,y:270,z:10,vx:100,vy:0,vz:-60,bounces:0,hitter:0},{contact:false});
 assert.equal(g.bounceEvents,undefined);
});
