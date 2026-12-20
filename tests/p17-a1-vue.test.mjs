// A1 (0135-C amendé par 0136-G) — SYNTHETIC tests of the judge and the delayed view around a bounce: the judge reads each
// side of the bounce from its own segment (never across, never a capped one); the view rebuilds the ballistic path from
// full states and the bounce event, shows ONE frame exactly at t_b with the drawn ball surface on the ground (read back on
// the real court3d draw data, mock GL, no floor clamp), keeps T_vue monotonic and counts every event it cannot show.
// Geometry of the drawing only: this is not an optical measurement on the TV. Red before A1, green after.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as X from './oracles/balistique-exacte.mjs';
import {tickRoom,roomBase} from '../public/room-rules.js';
import {ballAt as judgeBallAt} from '../public/contact-resolver.js';
import * as V from '../public/view-time.js';
import {createCourtRenderer} from '../public/court3d.js';

const close=(a,b,e,m)=>assert.ok(Math.abs(a-b)<=e,(m?m+' : ':'')+a+' ≠ '+b+' ± '+e);
const T0=10_000,R=.05,RU=R*X.U;
const S={x:600,y:250,z:40,vx:220,vy:20,vz:-60,bounces:0,hitter:0};// bounces at the coach side, far from every line
const O=X.bounceR(S,RU);
// Exact path of the scene (oracle): before t_b the incoming flight, after it the restituted one (until the second bounce).
const exact=t=>{const tau=(t-T0)/1000;return tau<O.t?X.at(S,tau):X.at(O.after,tau-O.t);};
function game(){return {placement:'room',mode:'solo',aiSlot:1,players:['Ludo','IA'],phase:'playing',serve:0,score:[0,0],winner:null,paddles:[270,270],strokes:[null,null],
 depths:[roomBase(0),roomBase(1)],body:{position:0,at:T0,hand:'right',depth:0},ball:{...S},training:{kind:'forehand',ball:true,slow:false,last:null,contact:{D:150,margin:0,radius:R}}};}
// Server side: ticks of `step` ms; each snapshot = full ball state at the tick time + the bounce events published so far.
function snapshots(step){const g=game(),out=[];let t=T0;
 for(let k=0;k<40&&g.phase==='playing';k++){const t0=t;t+=step;g.body.at=t-5;tickRoom(g,step/1000,t,()=>false,t0);out.push({t,ball:{...g.ball},phase:g.phase,events:(g.bounceEvents??[]).map(e=>({...e,epoch:1}))});}
 return out;}
const second=T0+(O.t+X.groundTimeR(O.after,RU))*1000;

// ---------- R6: judge.
test('A1 R6 judge: ballAt reads each side of the bounce from its own segment (tick before, bounce event) — exact within 1e-6 m, never across', ()=>{
 for(const step of [33,47]){const snaps=snapshots(step),hist=[{t:T0,...S,epoch:1}];
  for(const s of snaps){for(const e of s.events)if(!hist.some(h=>h.bounce&&h.t===e.t))hist.push({t:e.t,x:e.x,y:e.y,z:e.z,...e.vAfter,bounces:1,epoch:1,bounce:true});if(s.phase==='playing')hist.push({t:s.t,...s.ball,epoch:1});}
  hist.sort((a,b)=>a.t-b.t);let n=0;
  for(let t=T0;t<Math.min(second-1,hist.at(-1).t);t+=1){const b=judgeBallAt(t,{ball:hist,epoch:1,surface:RU});assert.ok(b,'unobservable at '+(t-T0)+' ms ('+step+')');
   const e=exact(t);for(const c of ['x','y','z'])close(b[c]/X.U,e[c]/X.U,1e-6,c+' '+(t-T0));n++;}
  assert.ok(n>300);}
});
test('A1 R6 judge: a capped bounce is a hole on both sides; after an end-of-point bounce nothing is read; an unknown bounce (no event) stays a hole', ()=>{
 const a={t:T0,...S,epoch:1},b={t:T0+O.t*1000,...O.after,bounces:1,epoch:1,bounce:true},c={t:T0+O.t*1000+30,...X.at(O.after,.03),bounces:1,epoch:1};
 assert.equal(judgeBallAt(T0+O.t*1000-5,{ball:[a,{...b,capped:true},c],epoch:1,surface:RU}),null,'before a capped bounce');
 assert.equal(judgeBallAt(T0+O.t*1000+5,{ball:[a,{...b,capped:true},c],epoch:1,surface:RU}),null,'after a capped bounce');
 assert.equal(judgeBallAt(T0+O.t*1000+5,{ball:[a,{...b,end:true}],epoch:1,surface:RU}),null,'after the end of the point');
 assert.equal(judgeBallAt(T0+O.t*1000+5,{ball:[a,c],epoch:1,surface:RU}),null,'bounce without its event');
 assert.ok(judgeBallAt(T0+O.t*1000-5,{ball:[a,b,c],epoch:1,surface:RU}),'control: exact segment');
});

// ---------- R7: the view rebuilds the path.
function feed(v,snaps,{skipEvents=false}={}){for(const s of snaps){if(!skipEvents)for(const e of s.events)V.applyBounce(v,e);V.pushBall(v,s.t,s.phase==='playing'?s.ball:null,{epoch:1});}}
for(const step of [33,47])test('A1 R7 view ('+step+' ms ticks): the delayed view equals the exact path within 1 mm at every instant, bounce included, never under the surface', ()=>{
 const v=V.createViewTrack();v.surface=RU;V.pushBall(v,T0,S,{epoch:1});const snaps=snapshots(step);feed(v,snaps);let n=0,worst=0;
 for(let T=T0;T<Math.min(second-1,snaps.at(-1).t);T+=.5){const b=V.ballAt(v,T);assert.ok(b,'nothing at '+(T-T0));const e=exact(T);
  const d=Math.hypot(b.x-e.x,b.y-e.y,b.z-e.z)/X.U;worst=Math.max(worst,d);assert.ok(d<=.001,'gap '+(d*1000).toFixed(2)+' mm at '+(T-T0)+' ms');assert.ok(b.z>=RU-1e-6,'under the surface');n++;}
 console.log('[A1 vue] ticks '+step+' ms · plus grand écart vue / trajectoire exacte : '+(worst*1000).toFixed(4)+' mm sur '+n+' instants');
});
test('A1 R7 view: a bounce whose event never came is NOT drawn through (nothing between the ticks around it), never a straight line under the ground', ()=>{
 const v=V.createViewTrack();v.surface=RU;V.pushBall(v,T0,S,{epoch:1});feed(v,snapshots(33),{skipEvents:true});
 const tb=T0+O.t*1000;assert.equal(V.ballAt(v,tb),null);
});

// ---------- R8: one frame exactly at t_b, read back on the real court3d draw data.
function recorder(){return new Proxy({}, {get(o,k){if(k==='getShaderParameter'||k==='getProgramParameter')return ()=>true;if(k==='isContextLost')return ()=>false;if(typeof k==='string'&&k===k.toUpperCase())return 1;return ()=>({});}});}
for(const step of [33,47])test('A1 R8 ('+step+' ms ticks, D = 120 ms, 60 Hz): one frame exactly at t_b; drawn surface on the ground within 1 mm; frames ordered and on the exact path', ()=>{
 globalThis.devicePixelRatio=1;try{
  const v=V.createViewTrack();v.surface=RU;V.pushBall(v,T0,S,{epoch:1});const snaps=snapshots(step),court=createCourtRenderer({getContext:()=>recorder(),clientWidth:960,clientHeight:540});
  const D=120,tb=T0+O.t*1000;let si=0,lastT=-Infinity,bounceFrames=[],frames=0;
  for(let now=T0+D;now<second+D-5;now+=1000/60){while(si<snaps.length&&snaps[si].t<=now){feed(v,[snaps[si]]);si++;}
   const f=V.presentAt(v,now,D);assert.ok(f.T>=lastT,'T_vue never goes back');lastT=f.T;if(!f.ball)continue;
   const g=game();court.render({...g,ball:{...g.ball,...f.ball}},{tracking:true,exact:true,now,ballRadius:R});const d=court.lastDraw().ball;frames++;
   assert.ok(d.p[1]-d.radius>=-1e-6,'drawn ball under the ground at '+(f.T-T0));const e=exact(f.T);close(d.p[1],e.z/X.U,.001,'drawn height at '+(f.T-T0));
   if(f.bounce)bounceFrames.push({T:f.T,gap:d.p[1]-d.radius});}
  assert.equal(bounceFrames.length,1,JSON.stringify(bounceFrames));close(bounceFrames[0].T,tb,1e-9,'frame at t_b');close(bounceFrames[0].gap,0,.001,'surface on the ground');
  // 0138-G (declared): the view counts « presented »; « drawn » is counted by the page once the renderer really drew it.
  assert.equal(v.bounceStats.presented,1);assert.ok(frames>40);
 }finally{delete globalThis.devicePixelRatio;}
});

// ---------- R9: events, impact, volley, late, duplicates, losses, reset.
const ev=(seq,t,o={})=>({seq,epoch:1,t,x:700,y:270,z:RU,vAfter:{vx:100,vy:0,vz:40},end:false,...o});
function track(){const v=V.createViewTrack();v.surface=RU;V.pushBall(v,T0,{x:600,y:270,z:40,vx:100,vy:0,vz:-60,bounces:0},{epoch:1});return v;}
test('A1 R9: bounce and impact pending in the SAME frame → the promised impact is shown, the earlier bounce is counted « skipped » (no replay of the past)', ()=>{
 const v=track();V.applyBounce(v,ev(1,T0+100));V.applyContact(v,{seq:1,t:T0+110,x:710,y:270,z:30,vx:-200,vy:0,vz:50,epoch:2});
 const f=V.presentAt(v,T0+120+120,120);assert.equal(f.T,T0+110);assert.ok(f.impact);assert.equal(f.bounce,null);assert.equal(v.bounceStats.skipped,1);
});
test('A1 R9: bounce then impact in different frames → both exact frames, in order', ()=>{
 const v=track();V.applyBounce(v,ev(1,T0+100));V.applyContact(v,{seq:1,t:T0+140,x:710,y:270,z:30,vx:-200,vy:0,vz:50,epoch:2});
 const a=V.presentAt(v,T0+105+120,120),b=V.presentAt(v,T0+145+120,120);assert.equal(a.T,T0+100);assert.ok(a.bounce);assert.equal(b.T,T0+140);assert.ok(b.impact);
});
test('A1 R9: volley — a contact accepted at t_c cancels a pending bounce of the old path after t_c (never shown, counted)', ()=>{
 const v=track();V.applyBounce(v,ev(1,T0+150));V.applyContact(v,{seq:1,t:T0+120,x:710,y:270,z:30,vx:-200,vy:0,vz:50,epoch:2});
 for(let now=T0+200;now<T0+400;now+=16)assert.equal(V.presentAt(v,now,120).bounce,null);assert.equal(v.bounceStats.cancelled,1);
});
test('A1 R9: a bounce received after the screen passed t_b is counted late — no frame; duplicates ignored and counted; a sequence gap counted as lost; capped counted, no frame', ()=>{
 const v=track();V.presentAt(v,T0+300,120);V.applyBounce(v,ev(1,T0+150));assert.equal(V.presentAt(v,T0+320,120).bounce,null);assert.equal(v.bounceStats.late,1);
 V.applyBounce(v,ev(1,T0+150));assert.equal(v.bounceStats.duplicate,1);
 V.applyBounce(v,ev(4,T0+250));assert.equal(v.bounceStats.lost,2);
 V.applyBounce(v,ev(5,T0+260,{capped:true}));assert.equal(v.bounceStats.capped,1);assert.ok(!v.bounceKeys.some(k=>k.seq===5),'no frame for a capped bounce');
 assert.equal(V.presentAt(v,T0+400,120).bounce?.seq,4,'the next real one is shown');
});
test('A1 R9: an end-of-point bounce in the same snapshot as the reset is still shown at t_b (before the break), then nothing', ()=>{
 const v=track();V.applyBounce(v,ev(1,T0+100,{end:true,vAfter:null}));V.pushBall(v,T0+120,null,{epoch:1});
 const f=V.presentAt(v,T0+105+120,120);assert.equal(f.T,T0+100);assert.ok(f.bounce?.end);assert.ok(f.ball);assert.equal(V.ballAt(v,T0+110),null);
});
test('A1 R9: resetViewTrack clears samples, keys, counters and the event numbering (new training)', ()=>{
 const v=track();V.applyBounce(v,ev(3,T0+100));V.resetViewTrack(v);
 assert.deepEqual([v.balls.length,v.bounceKeys.length,v.bounceSeq,v.bounceStats.presented,v.lastT],[0,0,0,0,-Infinity]);
});
