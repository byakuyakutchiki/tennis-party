// A0-physique (0131-C amended by 0132-G) — ONE source for the flight of the room ball: constants, the closed-form flight
// (judge, render) and the sub-step integrator with its event detection (engine). Pure, no hidden state.
// Game units (40 u = 1 m) and seconds, kept as they are so that every result stays identical to the bit to 61be70f.
// Two evaluations of the height are kept AS THEY WERE (0132-G §2), never reordered into one formula:
//  closed form   (z + vz·t) − G·t²/2       flight()  — judge (contact-resolver) and render (court3d)
//  sub-step      z + (vz·h − G·h²·0.5)     advance() — engine (tickRoom), position exact under constant gravity
// They differ in the last bit (e.g. 0.7998025 vs 0.7998025000000001); unifying them would be a deliberate later change.
export const UNITS_PER_M=40;
// 395 u/s² = 9.875 m/s² (0.7 % above 9.81, documented); net 37 u = 0.925 m, judged on the centre, one height (O5, lot A2).
export const GRAVITY=395,NET_X=480,NET_HEIGHT=37,SUBSTEP_HZ=120;
// Room volume: leaving it ends the point (x beyond the side stands, y off the court width).
export const ROOM_H=540,ROOM_X_MIN=-300,ROOM_X_MAX=1260;
// Ground restitution: vertical 0.73, horizontal 0.88, constant (hypotheses, lot E).
export const BOUNCE_VZ=.73,BOUNCE_VXY=.88;

// Ball at t seconds after state a, ballistic, ground ignored (the caller decides what a negative height means).
export function flight(a,t){return {x:a.x+a.vx*t,y:a.y+a.vy*t,z:a.z+a.vz*t-GRAVITY*t*t/2,vx:a.vx,vy:a.vy,vz:a.vz-GRAVITY*t};}

// One engine tick of dt seconds in equal sub-steps of at most 1/120 s. The integrator MUTATES holder.ball (read again at
// every sub-step) and detects, in this order inside each sub-step: the net (centre linearly interpolated at x = 480 within
// the step, at or under 37 u, over the court width), leaving the volume, the ground (centre z ≤ 0 while descending).
// The RULES decide and never move the ball: rules.on(kind, ball, holder) for 'net' and 'out' ends the tick; for 'ground'
// the ball bounces only if it returns 'bounce' (z set to 0, restitution), anything else ends the tick. Nothing is
// integrated once rules.live(holder) is false. `rules` is meant to be built once (no allocation per tick).
export function advance(dt,holder,rules){
 const steps=Math.max(1,Math.ceil(dt*SUBSTEP_HZ)),h=dt/steps;
 for(let k=0;k<steps&&rules.live(holder);k++){
  const q=holder.ball,px=q.x,pz=q.z,py=q.y;
  q.x+=q.vx*h;q.y+=q.vy*h;q.z+=q.vz*h-GRAVITY*h*h*.5;q.vz-=GRAVITY*h;
  if((px<NET_X&&q.x>=NET_X)||(px>NET_X&&q.x<=NET_X)){
   const t=(NET_X-px)/(q.x-px),z=pz+(q.z-pz)*t,y=py+(q.y-py)*t;
   if(z<=NET_HEIGHT&&y>=0&&y<=ROOM_H){rules.on('net',q,holder);break;}
  }
  if(q.x<ROOM_X_MIN||q.x>ROOM_X_MAX||q.y<0||q.y>ROOM_H){rules.on('out',q,holder);break;}
  if(q.z<=0&&q.vz<0){
   if(rules.on('ground',q,holder)!=='bounce')break;
   q.bounces=1;q.z=0;q.vz=-q.vz*BOUNCE_VZ;q.vx*=BOUNCE_VXY;q.vy*=BOUNCE_VXY;
  }
 }
}
