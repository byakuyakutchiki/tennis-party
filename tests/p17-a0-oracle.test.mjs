// A0-physique (0131-C §4f–g, 0132-G §3) — the engine against the INDEPENDENT analytic reference (tests/oracles, imports
// nothing from the game). A0 changes no behaviour, so these tests do not require equality: they MEASURE the current gaps
// and check them against bounds derived by hand and written here BEFORE the first run:
//  ground: detected at the end of the sub-step that contains it → delay in [0, h], horizontal gap ≤ hypot(vx, vy)·delay
//          (x is not re-timed), depth below ground at detection ≤ |vz*|·h + G·h²/2 (then forced to 0);
//  net:    centre linearly interpolated inside the sub-step → the verdict threshold on the starting height is shifted by
//          at most the chord gap G·h²/8 (the chord lies UNDER the parabola: the engine is stricter, never more lenient);
//  flight: between two ground events the engine positions equal the exact parabola within 1e-6 m.
// The printed figures are the RED baseline of lot A1 (rebound at the surface, exact instant). Calendars: the real engine
// ticks 33 / 47 ms, an irregular one, and 1/120 s; scenes chosen so that nothing else (net, out) ends the flight first.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as X from './oracles/balistique-exacte.mjs';
import {advance,GRAVITY,NET_HEIGHT,SUBSTEP_HZ,UNITS_PER_M,BOUNCE_VZ,BOUNCE_VXY} from '../public/ball-physics.js';
import {tickRoom,roomBase,launchRoom,roomLine} from '../public/room-rules.js';

const prng=seed=>{let s=seed>>>0;return ()=>{s=s+0x6D2B79F5>>>0;let t=s;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296;};};
const U=(r,a,b)=>a+(b-a)*r();
const CALENDARS={'33 ms':()=>.033,'47 ms':()=>.047,'1/120 s':()=>1/120,'irrégulier 30–70 ms':(r=>()=>.03+.04*r())(prng(11))};
const q=(a,p)=>{const s=[...a].sort((x,y)=>x-y);return s[Math.min(s.length-1,Math.floor(p*s.length))];};

test('A0 oracle: the module constants are the declared physical values (9.875 m/s², 0.925 m, 120 Hz, 0.73 / 0.88)', ()=>{
 assert.equal(GRAVITY/UNITS_PER_M,X.G_MS2);assert.equal(UNITS_PER_M,X.U);assert.equal(NET_HEIGHT/UNITS_PER_M,X.NET_M);assert.equal(1/SUBSTEP_HZ,X.SUBSTEP_S);
 assert.equal(BOUNCE_VZ,.73);assert.equal(BOUNCE_VXY,.88);
});

// Flies a state with the real integrator on a tick calendar until the first event; returns the event, the ball at that
// moment and the time elapsed at the END of the sub-step where it was detected (from x, exact up to rounding).
function firstEvent(s,next){
 const b={...s,bounces:0,hitter:0};let ev=null,t=0;
 for(let k=0;k<400&&!ev;k++){const dt=next();advance(dt,{ball:b},{live:()=>!ev,on:(kind,qq)=>{ev={kind,ball:{...qq}};}});if(!ev)t+=dt;}
 return ev&&{...ev,t:(ev.ball.x-s.x)/s.vx};
}
for(const [cal,next] of Object.entries(CALENDARS))test('A0 oracle, ground ('+cal+'): detection delay in [0, h], horizontal gap ≤ |v|·delay, depth ≤ |vz|·h + G·h²/2 — measured (A1 baseline)', ()=>{
 const r=prng(31),h=1/SUBSTEP_HZ,delays=[],gaps=[],depths=[];
 for(let k=0;k<500;k++){
  const s={x:480+U(r,100,250),y:U(r,100,440),z:U(r,5,60),vx:U(r,100,300),vy:U(r,-50,50),vz:U(r,-200,100)};
  const e=firstEvent(s,next);assert.equal(e?.kind,'ground',JSON.stringify(s));
  const ts=X.groundTime(s),exact=X.at(s,ts),delay=e.t-ts,gap=Math.hypot(e.ball.x-exact.x,e.ball.y-exact.y),depth=-e.ball.z;
  assert.ok(delay>=-1e-9&&delay<=h+1e-9,'delay '+delay*1000+' ms');
  assert.ok(gap<=Math.hypot(s.vx,s.vy)*Math.max(0,delay)+1e-6,'gap '+gap);
  assert.ok(depth>=-1e-9&&depth<=Math.abs(exact.vz)*h+X.G*h*h/2+1e-9,'depth '+depth);
  delays.push(delay*1000);gaps.push(gap/X.U*100);depths.push(depth/X.U*100);}
 console.log('[A0 oracle sol] '+cal+' · retard de détection médiane '+q(delays,.5).toFixed(2)+' ms, max '+Math.max(...delays).toFixed(2)+' ms · écart horizontal médiane '+q(gaps,.5).toFixed(2)+' cm, max '+Math.max(...gaps).toFixed(2)+' cm · centre sous le sol médiane '+q(depths,.5).toFixed(2)+' cm, max '+Math.max(...depths).toFixed(2)+' cm');
});

// Net: bisection on the starting height z0 for the engine verdict (fault ↔ pass) vs the exact height at the crossing.
for(const [cal,dt] of [['33 ms',.033],['47 ms',.047],['1/120 s',1/120]])test('A0 oracle, net ('+cal+'): the engine threshold is the exact one shifted by [0, G·h²/8] — stricter, never more lenient (measured)', ()=>{
 const r=prng(41),h=dt/Math.ceil(dt*SUBSTEP_HZ),shifts=[];
 for(let k=0;k<200;k++){
  const base={x:480-U(r,30,200),y:U(r,100,440),vx:U(r,300,700),vy:U(r,-40,40),vz:U(r,-50,80)},tn=X.netTime({...base,z:0});
  const exactZ0=NET_HEIGHT-(base.vz*tn-X.G*tn*tn/2);// z0 such that the exact centre is at 37 u at the crossing
  const faults=z0=>firstEvent({...base,z:z0},()=>dt)?.kind==='net';
  let lo=exactZ0-1,hi=exactZ0+1;assert.ok(faults(lo)&&!faults(hi),'bracket');
  for(let i=0;i<60;i++){const m=(lo+hi)/2;if(faults(m))lo=m;else hi=m;}
  const shift=lo-exactZ0;assert.ok(shift>=-1e-9&&shift<=X.chordGap(h)+1e-9,'shift '+shift);shifts.push(shift/X.U*1000);}
 console.log('[A0 oracle filet] '+cal+' · seuil du moteur décalé de médiane '+q(shifts,.5).toFixed(4)+' mm, max '+Math.max(...shifts).toFixed(4)+' mm (borne G·h²/8 = '+(X.chordGap(h)/X.U*1000).toFixed(4)+' mm)');
});

test('A0 oracle, flight: through tickRoom, every tick of a coach ball equals the exact parabola within 1e-6 m until its bounce', ()=>{
 let worst=0;
 for(const [cal,next] of Object.entries(CALENDARS))for(const slow of [false,true]){
  const g={placement:'room',mode:'solo',aiSlot:1,players:['Ludo','IA'],phase:'ready',serve:0,score:[0,0],paddles:[270,270],depths:[roomBase(0),roomBase(1)],
   body:{position:0,at:0,hand:'right',depth:0},training:{kind:'forehand',ball:true,slow,last:null},ball:{x:480,y:270,z:0,vx:0,vy:0,vz:0,bounces:0,hitter:null}};
  launchRoom(g,1,.3,.32,'serve',{slow,atLine:roomLine(g,0)});const s={...g.ball};let t=0,now=1000,n=0;
  while(g.phase==='playing'&&g.ball.bounces===0){const dt=next();t+=dt;now+=dt*1000;g.body.at=now-10;tickRoom(g,dt,now,()=>false);
   if(g.phase!=='playing'||g.ball.bounces)break;const e=X.at(s,t);n++;
   for(const k of ['x','y','z','vz']){const d=Math.abs(g.ball[k]-e[k])/X.U;worst=Math.max(worst,d);assert.ok(d<=1e-6,cal+' '+k+' '+d+' m');}}
  assert.ok(n>10,cal+' ticks before the bounce');}
 console.log('[A0 oracle vol] plus grand écart moteur / parabole exacte : '+worst.toExponential(2)+' m');
});
