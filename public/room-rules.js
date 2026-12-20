// Room game mode only: spatial placement and an original arcade ballistic ball.
// Existing arcade engine remains in its old branch for tilt/assist/camera.
// A0-physique: the ball flight (gravity, net, volume, ground) lives in ball-physics.js; re-exported here unchanged.
import {advance,GRAVITY,NET_HEIGHT,ROOM_H,ROOM_X_MIN,ROOM_X_MAX,UNITS_PER_M} from './ball-physics.js';
export {GRAVITY,NET_HEIGHT,ROOM_H,ROOM_X_MIN,ROOM_X_MAX,UNITS_PER_M};
export const ROOM_W=960,ROOM_MAX_AGE=350,HEIGHT_MIN=8,HEIGHT_MAX=126;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const baseLine=i=>i===0?100:860;
// P1.6a (0094-G): the 3D room court has the real length, 23.77 m, at 40 units per metre around the net (x=480):
// baselines at 480 ∓ 475, service lines at 480 ∓ 256. Each player stands 1 m behind his baseline. The width,
// the lateral movement and the units (gravity, net height) are unchanged. The classic modes keep baseLine.
export const BASELINE_HALF=475,SERVICE_HALF=256,ROOM_BACK=40;
export const roomBase=i=>i===0?480-BASELINE_HALF-ROOM_BACK:480+BASELINE_HALF+ROOM_BACK;
// Ball radius in metres: ONE value for the render and the string-bed contact diagnostic (real ball: 0.0335 m).
export const BALL_SIZES={real:.0335,visible:.05,old:.10};
export const roomLine=(g,i)=>g.placement==='room'&&Number.isFinite(g.depths?.[i])?g.depths[i]:baseLine(i);
export const roomFresh=(g,now)=>!!(g.body&&Number.isFinite(g.body.at)&&now-g.body.at>=0&&now-g.body.at<ROOM_MAX_AGE);
export const roomDepth=(i,forward)=>roomBase(i)+(i===0?1:-1)*(forward>=0?180:80)*clamp(forward,-1,1);
export function initRoom(g){g.depths=[roomBase(0),roomBase(1)];g.ball={x:480,y:270,z:0,vx:0,vy:0,vz:0,bounces:0,hitter:null};}
export function placeRoom(g,i,position,depth){g.paddles[i]=270+(i===0?1:-1)*clamp(position,-1,1)*215;g.depths[i]=roomDepth(i,depth);}
export function heldBall(g,i){return {x:roomLine(g,i)+(i===0?1:-1)*12,y:g.paddles[i],z:64,vx:0,vy:0,vz:0,bounces:0,hitter:null};}
// P1.5 smash drill: a high ball that reaches the receiver's line descending at LOB_Z, without bouncing.
// P1.6a: LOB_SPEED raised with the real court length, so the lob keeps a plausible apex (about 7 m).
// « Balle lente » (training): a real, slower ballistic ball fed from the coach's service line, bouncing at
// SLOW_TARGET past the net so that it comes DOWN to hip height at the player's line (same gravity and net,
// not a slowed-down display). Synthetic engine timings (tests/p16-sensations): see P16_TIMINGS there.
export const LOB_Z=105,LOB_SPEED=480,SLOW_SPEED=300,SLOW_TARGET=225,DEEP_TARGET=430;
// atLine (training feeds): the lateral aim is met at THAT x (the receiver's line) instead of at the bounce. The
// ground track is straight (vx and vy lose the same 12 % at the bounce), so vy follows from the slope.
export function launchRoom(g,i,aim,power,kind,{slow=false,atLine=null}={}){
 if(kind==='lob'){const b=heldBall(g,i),dir=i===0?1:-1,vx=dir*(slow?SLOW_SPEED:LOB_SPEED),t=Math.max(.8,(roomLine(g,1-i)-b.x)/vx),targetY=270+clamp(aim,-1,1)*172;
  g.ball={x:b.x,y:b.y,z:b.z,vx,vy:(targetY-b.y)/t,vz:(LOB_Z-b.z+GRAVITY*t*t/2)/t,bounces:0,hitter:i};g.phase='playing';return;}
 const b=kind==='serve'?heldBall(g,i):{...g.ball},dir=i===0?1:-1;
 // Deep bounce, 1.1 m inside the baseline, so the ball reaches the player's line about at shoulder height
 // instead of far above it on the longer court.
 const targetX=480+dir*(slow?SLOW_TARGET:DEEP_TARGET),targetY=270+clamp(aim,-1,1)*172;
 const vx=dir*(slow?SLOW_SPEED:425+clamp(power,0,1)*145),flight=Math.max(.65,(targetX-b.x)/vx);
 // Gravity and flight target are explicit. Clearance is encouraged for playable rallies.
 const vy=Number.isFinite(atLine)&&(atLine-b.x)*dir>0?(targetY-b.y)*vx/(atLine-b.x):(targetY-b.y)/flight;
 let vz=(GRAVITY*flight*flight/2-b.z)/flight;
 const netT=(480-b.x)/vx;
 if(netT>0&&netT<flight)vz=Math.max(vz,(NET_HEIGHT+8-b.z+GRAVITY*netT*netT/2)/netT);
 g.ball={x:b.x,y:b.y,z:b.z,vx,vy,vz,bounces:0,hitter:i};g.phase='playing';
}
function point(g,winner){
 // Training (P1.5): the rally ends without touching the score or the serve; the coach waits for the next ball.
 if(g.training){g.training.last=winner;g.ball={x:480,y:270,z:0,vx:0,vy:0,vz:0,bounces:0,hitter:null};g.phase='ready';return;}
 g.score[winner]++;g.serve=1-g.serve;g.ball={x:480,y:270,z:0,vx:0,vy:0,vz:0,bounces:0,hitter:null};
 if(g.score[winner]>=7&&g.score[winner]-g.score[1-winner]>=2){g.phase='finished';g.winner=winner;}else g.phase='ready';
}
// now: real time (body freshness only); t0: start of the simulated step on the server clock (ms), for dating events.
export function tickRoom(g,dt,now,swing,t0=now-dt*1000){
 if(!roomFresh(g,now)){g.body=null;return;}
 const ai=g.aiSlot,b=g.ball;
 // In training the coach neither serves on his own nor returns: the player decides when a ball comes.
 if(ai!==null&&!g.training&&g.phase==='ready'&&g.serve===ai){swing(g,ai,now,0,.4);}
 if(g.phase!=='playing')return;
 if(ai!==null&&!g.training){
  const ball=g.ball,dir=ai===0?1:-1,line=roomLine(g,ai);
  if(ball.vx*dir<0){
   const t=Math.max(0,(line-ball.x)/ball.vx),target=clamp(ball.y+ball.vy*t,55,485);
   const delta=target-g.paddles[ai];g.paddles[ai]+=Math.sign(delta)*Math.min(Math.abs(delta),780*dt);
   if(Math.abs(ball.x-line)<=95&&Math.abs(ball.y-g.paddles[ai])<=68&&ball.z>=HEIGHT_MIN&&ball.z<=HEIGHT_MAX)swing(g,ai,now,.55*Math.sin(now/820),.36);
  }
 }
 // The flight is integrated by ball-physics (it moves g.ball); the rules only decide who wins each event.
 // A1: « Contact tamis » training — the ball SURFACE (the training's one physical radius) meets the ground.
 const R=g.training?.contact?.radius;
 if(Number.isFinite(R)){surfaceT0=t0;advance(dt,g,SURFACE_RULES,R*UNITS_PER_M);}else advance(dt,g,FLIGHT_RULES);
}
// A1: each ground contact of the surface flight is published in SIMULATION time (start of the step + its offset), numbered,
// the last 4 kept in g.bounceEvents (the server adds the path epoch); end = the point is over there (second bounce, fault).
let surfaceT0=0;
const publishBounce=(g,q,tau,before,end)=>{g.bounceSeq=(g.bounceSeq??0)+1;
 g.bounceEvents=[...(g.bounceEvents??[]),{seq:g.bounceSeq,t:surfaceT0+tau*1000,x:q.x,y:q.y,z:q.z,vBefore:before,vAfter:end?null:{vx:q.vx,vy:q.vy,vz:q.vz},end,bounces:q.bounces,hitter:q.hitter}].slice(-4);};
const SURFACE_RULES={live:g=>g.phase==='playing',on(kind,q,g,tau){
 const before={vx:q.vx,vy:q.vy,vz:q.vz},r=FLIGHT_RULES.on(kind,q,g);
 if(kind==='ground'&&r!=='bounce')publishBounce(g,q,tau,before,true);return r;
},after(q,g,tau,before){publishBounce(g,q,tau,before,false);}};
const FLIGHT_RULES={live:g=>g.phase==='playing',on(kind,q,g){
 if(kind==='net'){point(g,1-q.hitter);return;}
 if(kind==='out'){point(g,q.bounces>0?q.hitter:1-q.hitter);return;}
 if(q.bounces>0){point(g,q.hitter);return;}
 // P1.6a: a first bounce beyond the opponent's baseline is out (the court now ends at the painted line).
 if((q.hitter===0?q.x<=480:q.x>=480)||Math.abs(q.x-480)>BASELINE_HALF||q.y<55||q.y>485){point(g,1-q.hitter);return;}
 return 'bounce';
}};
