// A1 (0135-C §3, 0136-G) — consequences MEASURED on the engine, SYNTHETIC: the same coach balls / return flown by the
// historic engine (training without the option: centre at z = 0, end of sub-step) and by the A1 engine (« Contact tamis »:
// surface at z = R, exact instant), for the three ball sizes and two tick calendars. launchRoom is not compensated.
// Read from the engine only: the A1 bounce is its published event; the historic one is the first tick after it (its exact
// sub-step is not published). Height at the player's line: closed-form flight from the tick before the line.
// Usage: node scripts/a1-comparatif.mjs   (prints Markdown; writes nothing)
import * as M from '../public/room-rules.js';
import {flight} from '../public/ball-physics.js';

const SCEN={
 'coach, balle normale':g=>M.launchRoom(g,1,.3,.32,'serve',{atLine:M.roomLine(g,0)}),
 'coach, balle lente':g=>{g.depths[1]=480+M.SERVICE_HALF;M.launchRoom(g,1,-.4,.32,'serve',{slow:true,atLine:M.roomLine(g,0)});},
 'retour P = 50 %':g=>{g.ball={x:M.roomLine(g,0)+20,y:300,z:48,vx:-300,vy:10,vz:-120,bounces:1,hitter:1};M.launchRoom(g,0,-.2,.5,'return');},
};
function fly(name,R,dt){
 const g={placement:'room',mode:'solo',aiSlot:1,players:['Ludo','IA'],phase:'ready',serve:0,score:[0,0],paddles:[270,270],depths:[M.roomBase(0),M.roomBase(1)],
  body:{position:0,at:0,hand:'right',depth:0},training:{kind:'forehand',ball:true,slow:false,last:null,...(R?{contact:{D:150,margin:0,radius:R}}:{})},ball:{x:480,y:270,z:0,vx:0,vy:0,vz:0,bounces:0,hitter:null}};
 SCEN[name](g);const s={...g.ball},line=M.roomLine(g,1-s.hitter),dir=s.hitter===0?1:-1;let t=0,prev={t:0,b:{...g.ball}},bounce=null,atLine=null;
 while(g.phase==='playing'&&t<5){const t0=t*1000;t+=dt;g.body.at=t*1000-5;M.tickRoom(g,dt,t*1000,()=>false,t0);
  if(!bounce&&R&&g.bounceEvents?.length){const e=g.bounceEvents[0];bounce={t:e.t/1000,x:e.x};}
  if(!bounce&&!R&&g.ball.bounces===1)bounce={t,x:g.ball.x,tick:true};
  if(!atLine&&g.phase==='playing'&&(g.ball.x-line)*dir>=0&&g.ball.bounces===1){const f=flight(prev.b,(line-prev.b.x)/prev.b.vx);atLine={t:prev.t+(line-prev.b.x)/prev.b.vx,z:f.z};}
  prev={t,b:{...g.ball}};}
 return {bounce,atLine};
}
const m=u=>u/40,f=(v,d=3)=>v==null?'—':v.toFixed(d);
console.log('### A1 — conséquences mesurées sur le moteur (synthétique)\n');
console.log('| Balle | Ticks | Rayon | Rebond t s / x m depuis le filet | Ligne du joueur t s / hauteur m | Hauteur à la ligne : écart à l’historique (cm) |');
console.log('|---|---|---|---|---|---|');
for(const name of Object.keys(SCEN))for(const dt of [.033,.047]){const h=fly(name,0,dt);
 console.log('| '+name+' | '+dt*1000+' ms | historique (centre, fin de sous-pas ; rebond = 1er tick après) | '+f(h.bounce.t)+' / '+f(m(h.bounce.x-480))+' | '+f(h.atLine?.t)+' / '+f(m(h.atLine?.z??NaN))+' | — |');
 for(const R of [.0335,.05,.10]){const a=fly(name,R,dt);
  console.log('| | | '+R*100+' cm | '+f(a.bounce.t)+' / '+f(m(a.bounce.x-480))+' | '+f(a.atLine?.t)+' / '+f(m(a.atLine?.z??NaN))+' | '+f((m(a.atLine?.z??NaN)-m(h.atLine?.z??NaN))*100,1)+' |');}}
console.log('\nL’instant du rebond historique n’est connu qu’au tick qui le suit (granularité 33 / 47 ms) : seul l’écart de hauteur à la ligne est comparable directement ; l’écart du rebond lui-même est mesuré contre l’oracle par tests/p17-a1-moteur.test.mjs (R1, à 1e-6 près).');
