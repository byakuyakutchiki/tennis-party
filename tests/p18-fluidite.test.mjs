// P1.8 — fluidité de la balle en MATCH (0152-G / 0153-G, accord de Ludovic) — SYNTHETIC test on the REAL court3d render path
// (mock GL, lastDraw). The server publishes its state every ~47 ms on Windows (setInterval(33)) and each state reaches the
// page after a variable delay. The match view extrapolates the ball between states: it must do so from the SERVER time
// of the state (clock-synchronised age), not from its arrival on the page, and across a whole tick interval — no freeze,
// no snap at each state. Ground truth: the same engine advanced from the latest state to the instant shown.
// Red before (extrapolation from the arrival, capped at 45 ms), green after. The judge and the hit rule are untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import {launchRoom,roomBase,tickRoom} from '../public/room-rules.js';
import {createCourtRenderer} from '../public/court3d.js';

const prng=seed=>{let s=seed>>>0;return ()=>{s=s+0x6D2B79F5>>>0;let t=s;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296;};};
const gl=new Proxy({}, {get(o,k){if(k==='getShaderParameter'||k==='getProgramParameter')return ()=>true;if(k==='isContextLost')return ()=>false;if(typeof k==='string'&&k===k.toUpperCase())return 1;return ()=>({});}});
function match(kind){const g={placement:'room',mode:'solo',aiSlot:1,players:['Ludo','IA'],phase:'ready',serve:1,score:[0,0],winner:null,paddles:[270,300],strokes:[null,null],
 depths:[roomBase(0),roomBase(1)],body:{position:0,at:0,hand:'right',depth:0},ball:{x:480,y:270,z:0,vx:0,vy:0,vz:0,bounces:0,hitter:null},poses:[null,null]};
 if(kind==='serve')launchRoom(g,1,.3,.4,'serve');else{g.ball={x:roomBase(0)+40,y:300,z:50,vx:-300,vy:10,vz:-80,bounces:1,hitter:1};launchRoom(g,0,-.2,.5,'return');}return g;}
const clone=g=>({...g,ball:{...g.ball},body:{...g.body},paddles:[...g.paddles],score:[...g.score]});
// Server: ticks every 46.7 ms; each state labelled with its tick time (ballAt). Page: receives it 2–14 ms later, draws at 144 Hz.
function run(kind,seed){const r=prng(seed),g=match(kind),states=[];let t=1000;
 for(let k=0;k<60&&g.phase==='playing';k++){t+=46.7;g.body.at=t-5;tickRoom(g,.0467,t,()=>false);states.push({ballAt:t,arrive:t+2+12*r(),g:clone(g)});}
 globalThis.devicePixelRatio=1;const court=createCourtRenderer({getContext:()=>gl,clientWidth:960,clientHeight:540}),frames=[];
 for(let now=states[0].arrive;now<states.at(-1).arrive;now+=1000/144){const s=states.filter(x=>x.arrive<=now).at(-1);if(s.g.phase!=='playing')break;
  court.render(s.g,{tracking:true,now,ballAge:now-s.ballAt});const d=court.lastDraw().ball;
  // Truth: the engine advanced from that state to `now` (same law, 1 ms steps), unless an event changes the path meanwhile.
  const tr=clone(s.g);let tt=s.ballAt;while(tt<now-1e-9&&tr.phase==='playing'){const dt=Math.min(1,now-tt)/1000;tt+=dt*1000;tr.body.at=tt;tickRoom(tr,dt,tt,()=>false);}
  if(tr.phase!=='playing'||tr.ball.bounces!==s.g.ball.bounces)continue;// an event inside the gap: not a flight frame
  frames.push({now,p:d.p,truth:[(tr.ball.y-270)/40,Math.max(.05*40,tr.ball.z)/40,(480-tr.ball.x)/40]});}
 delete globalThis.devicePixelRatio;return frames;}
for(const kind of ['serve','return'])test('P1.8 match view ('+kind+', states every 46.7 ms, 2–14 ms late, 144 Hz): the drawn ball follows the engine within 2 cm and never freezes', ()=>{
 let worst=0,frozen=0,n=0;
 for(const seed of [1,2,3]){const f=run(kind,seed);n+=f.length;
  for(let i=0;i<f.length;i++){const e=Math.hypot(...f[i].p.map((v,k)=>v-f[i].truth[k]));worst=Math.max(worst,e);
   if(i&&f[i].p.every((v,k)=>v===f[i-1].p[k]))frozen++;}}
 console.log('[P1.8 balle match] '+kind+' · images '+n+' · écart max au moteur '+(worst*100).toFixed(2)+' cm · images figées '+frozen);
 assert.ok(n>200,String(n));assert.ok(worst<=.02,'max gap '+(worst*100).toFixed(2)+' cm');assert.equal(frozen,0,'frozen frames');
});
