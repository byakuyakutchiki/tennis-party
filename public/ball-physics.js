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
export function advance(dt,holder,rules,surface=null){
 if(surface!==null)return advanceSurface(dt,holder,rules,surface);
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

// A1 (0135-C amended by 0136-G) — « Contact tamis » training only: the SURFACE of a ball of radius R (u) meets the ground,
// at the exact instant and point. Same sub-step grid; a sub-step where nothing happens runs the historic operations
// unchanged (bit for bit). Otherwise the EARLIEST event of the sub-step wins (exact instants: x and y are linear; the
// ground is the descending root of z(τ) = R on the closed-form flight); equal instants (within 1e-12 s) keep the historic
// order net → out → ground. The net keeps the A0 test (centre linearly interpolated on the segment really flown, 37 u;
// no new net geometry before A2). At the ground the rules decide at the exact point; on 'bounce' the ball is set at z = R,
// restituted ONCE, rules.after(ball, holder, τ, vBefore) is told, and the rest of the sub-step is flown from there.
// rules.on(kind, ball, holder, τ) and rules.after receive τ, the seconds elapsed since the start of the tick.
const TIE=1e-12,MAX_EVENTS=8;
function advanceSurface(dt,holder,rules,R){
 const steps=Math.max(1,Math.ceil(dt*SUBSTEP_HZ)),h=dt/steps;
 for(let k=0;k<steps&&rules.live(holder);k++){
  let rem=h,done=k*h;
  for(let n=0;n<MAX_EVENTS&&rules.live(holder);n++){
   const q=holder.ball,s={x:q.x,y:q.y,z:q.z,vx:q.vx,vy:q.vy,vz:q.vz},px=q.x,pz=q.z,py=q.y;
   q.x+=q.vx*rem;q.y+=q.vy*rem;q.z+=q.vz*rem-GRAVITY*rem*rem*.5;q.vz-=GRAVITY*rem;
   const ev=[];
   if((px<NET_X&&q.x>=NET_X)||(px>NET_X&&q.x<=NET_X)){
    const t=(NET_X-px)/(q.x-px),z=pz+(q.z-pz)*t,y=py+(q.y-py)*t;
    if(z<=NET_HEIGHT&&y>=0&&y<=ROOM_H)ev.push({kind:'net',tau:t*rem,o:0});
   }
   if(q.x<ROOM_X_MIN||q.x>ROOM_X_MAX||q.y<0||q.y>ROOM_H){
    const c=[];if(q.x<ROOM_X_MIN)c.push((ROOM_X_MIN-s.x)/s.vx);if(q.x>ROOM_X_MAX)c.push((ROOM_X_MAX-s.x)/s.vx);if(q.y<0)c.push(-s.y/s.vy);if(q.y>ROOM_H)c.push((ROOM_H-s.y)/s.vy);
    // The FIRST limit crossed wins (0138-G): earliest crossing instant, within [0, rem].
    const cc=c.filter(Number.isFinite);ev.push({kind:'out',tau:cc.length?Math.min(rem,Math.max(0,Math.min(...cc))):0,o:1});
   }
   if(s.z<R&&s.vz<=0)ev.push({kind:'ground',tau:0,o:2});
   else if(q.z<R||q.z===R&&q.vz<0){const r=(s.vz+Math.sqrt(s.vz*s.vz+2*GRAVITY*(s.z-R)))/GRAVITY;ev.push({kind:'ground',tau:Number.isFinite(r)?Math.min(rem,Math.max(0,r)):0,o:2});}
   if(!ev.length)break;
   const e=ev.reduce((a,b)=>b.tau<a.tau-TIE||Math.abs(b.tau-a.tau)<=TIE&&b.o<a.o?b:a);
   if(e.kind!=='ground'){rules.on(e.kind,q,holder,done+e.tau);return;}
   const f=flight(s,e.tau),before={vx:s.vx,vy:s.vy,vz:f.vz};
   q.x=f.x;q.y=f.y;q.z=R;q.vx=s.vx;q.vy=s.vy;q.vz=f.vz;
   if(rules.on('ground',q,holder,done+e.tau)!=='bounce')return;
   q.bounces=1;q.vz=-q.vz*BOUNCE_VZ;q.vx*=BOUNCE_VXY;q.vy*=BOUNCE_VXY;
   rules.after?.(q,holder,done+e.tau,before);
   done+=e.tau;rem-=e.tau;
  }
 }
}

// P1.8 (0152-G / 0153-G) — where the ball IS, t seconds after a published state, for the MATCH view between two server
// states: the closed-form flight, stopped at the net when the centre crosses it at or under the net height (a fault the
// server is about to end), with at most one ground contact of the historic law (centre at z = 0, restitution) — the
// second one ends the point, so the ball stays there. Drawing only: the server, its engine and the judge never call it.
export function glide(a,t){
 let s={x:a.x,y:a.y,z:Math.max(0,a.z??0),vx:a.vx??0,vy:a.vy??0,vz:a.vz??0},rem=Math.max(0,t);
 const tg=(s.vz+Math.sqrt(s.vz*s.vz+2*GRAVITY*s.z))/GRAVITY,tn=s.vx?(NET_X-s.x)/s.vx:-1;
 if(tn>0&&tn<=rem&&tn<tg){const c=flight(s,tn);if(c.z<=NET_HEIGHT)rem=tn;}
 if(tg<rem){const b=flight(s,tg);if((a.bounces??0)>0)return {x:b.x,y:b.y,z:0};
  s={x:b.x,y:b.y,z:0,vx:b.vx*BOUNCE_VXY,vy:b.vy*BOUNCE_VXY,vz:-b.vz*BOUNCE_VZ};rem-=tg;}
 const f=flight(s,rem);return {x:f.x,y:f.y,z:Math.max(0,f.z)};
}
