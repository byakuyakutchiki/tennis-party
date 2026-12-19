// Room game mode only: spatial placement and an original arcade ballistic ball.
// Existing arcade engine remains in its old branch for tilt/assist/camera.
export const ROOM_W=960,ROOM_H=540,GRAVITY=395,NET_HEIGHT=37,ROOM_MAX_AGE=350,HEIGHT_MIN=8,HEIGHT_MAX=126;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const baseLine=i=>i===0?100:860;
// P1.6a (0094-G): the 3D room court has the real length, 23.77 m, at 40 units per metre around the net (x=480):
// baselines at 480 ∓ 475, service lines at 480 ∓ 256. Each player stands 1 m behind his baseline. The width,
// the lateral movement and the units (gravity, net height) are unchanged. The classic modes keep baseLine.
export const UNITS_PER_M=40,BASELINE_HALF=475,SERVICE_HALF=256,ROOM_BACK=40,ROOM_X_MIN=-300,ROOM_X_MAX=1260;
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
export function tickRoom(g,dt,now,swing){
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
 const steps=Math.max(1,Math.ceil(dt*120)),h=dt/steps;
 for(let k=0;k<steps&&g.phase==='playing';k++){
  const q=g.ball,px=q.x,pz=q.z,py=q.y;
  q.x+=q.vx*h;q.y+=q.vy*h;q.z+=q.vz*h-GRAVITY*h*h*.5;q.vz-=GRAVITY*h;
  if((px<480&&q.x>=480)||(px>480&&q.x<=480)){
   const t=(480-px)/(q.x-px),z=pz+(q.z-pz)*t,y=py+(q.y-py)*t;
   if(z<=NET_HEIGHT&&y>=0&&y<=ROOM_H){point(g,1-q.hitter);break;}
  }
  if(q.x<ROOM_X_MIN||q.x>ROOM_X_MAX||q.y<0||q.y>ROOM_H){point(g,q.bounces>0?q.hitter:1-q.hitter);break;}
  if(q.z<=0&&q.vz<0){
   if(q.bounces>0){point(g,q.hitter);break;}
   // P1.6a: a first bounce beyond the opponent's baseline is out (the court now ends at the painted line).
   if((q.hitter===0?q.x<=480:q.x>=480)||Math.abs(q.x-480)>BASELINE_HALF||q.y<55||q.y>485){point(g,1-q.hitter);break;}
   q.bounces=1;q.z=0;q.vz=-q.vz*.73;q.vx*=.88;q.vy*=.88;
  }
 }
}
