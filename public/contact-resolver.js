// P1.6.3 lot A (0110-G, contract 0112-C amended by 0113-G) — the ball is returned only when the MOVING string bed
// meets it. Pure module, used by the server (single authority). Same racket geometry as the renderer
// (racketGeometry + racketAxes), same string-bed ellipse as the diagnostic (string-contact.js).
// Histories (append-only arrays, server clock ms):
//  arm    {t, wrist:[x,y,z], elbow:[x,y,z], received}  metres, RELATIVE to the player anchor (court frame)
//  racket {t, q, timed, uncertainty, received}           phone orientation, dated by the phone sensor
//  anchor {t, a:[x,0,z]}                                 player anchor in court metres (server state, every tick)
//  ball   {t, x,y,z, vx,vy,vz, bounces, epoch}           server ball state at each tick (game units)
// Nothing is interpolated across a hole or a bounce, no value received after `now` is used, and a contact needs a
// head that moves TOWARD the ball (an armed, still or receding racket never hits, even if the ball runs into it).
import {racketGeometry} from './athlete3d.js';
import {racketAxes} from './pose.js';
import {courtPoint} from './court3d.js';
import {slerp,validUncertainty} from './sync-diag.js';
import {STRING_A,STRING_B,local,ellipseGap} from './string-contact.js';
import {GRAVITY,flight} from './ball-physics.js';
const fin=Number.isFinite,add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],lerp=(a,b,k)=>a.map((v,i)=>v+(b[i]-v)*k);
// Parameters are HYPOTHESES to sweep, not values measured on a player (0113-G).
export const CONTACT_DEFAULTS={margin:.03,headMin:1.5,before:80,after:400,armLink:80,armGap:40,racketLink:100,racketGap:50,clockMax:40,anchorLink:100,step:1,velocityMs:5,delta:25,extrapolate:50,wait:200};
// Bracketing samples around t among those RECEIVED by `now` (an entry without reception time counts as known only
// when `now` is not given). Returns {a,b,k} for interpolation, {a} for an exact hit, or null.
function bracket(list,t,now,link,gap){
 const known=s=>!fin(now)||!fin(s.received)||s.received<=now;let a=null,b=null;
 for(const s of list){if(!known(s))continue;if(s.t<=t)a=s;else{b=s;break;}}
 if(a&&t-a.t<=.001)return {a,b:a,k:0};
 if(!a||!b||b.t-a.t>link||Math.min(t-a.t,b.t-t)>gap)return null;
 return {a,b,k:(t-a.t)/(b.t-a.t)};
}
// Racket geometry at t (court metres) or the name of what is missing.
export function racketAt(t,{arm,racket,anchor,side,now,params=CONTACT_DEFAULTS}){
 const p={...CONTACT_DEFAULTS,...params};
 const w=bracket(arm,t,now,p.armLink,p.armGap);if(!w)return {missing:'bras'};
 const q=bracket(racket,t,now,p.racketLink,p.racketGap);if(!q)return {missing:'orientation'};
 if(!q.a.timed||!q.b.timed)return {missing:'orientation non datée'};
 const u=Math.max(q.a.uncertainty,q.b.uncertainty);if(!validUncertainty(q.a.uncertainty)||!validUncertainty(q.b.uncertainty)||u>p.clockMax)return {missing:'horloge téléphone'};
 const an=bracket(anchor,t,null,p.anchorLink,p.anchorLink);if(!an)return {missing:'ancre du joueur'};
 const A=lerp(an.a.a,an.b.a,an.k),wrist=add(A,lerp(w.a.wrist,w.b.wrist,w.k)),elbow=add(A,lerp(w.a.elbow,w.b.elbow,w.k));
 const axes=racketAxes(q.a===q.b?q.a.q:slerp(q.a.q,q.b.q,q.k),side);if(!axes)return {missing:'orientation'};
 return {geo:racketGeometry(wrist,elbow,side,0,axes)};
}
// Ball (game units) at t from the tick states of one epoch: exact ballistic from the last tick before t, never across a
// bounce or a later epoch; up to `extrapolate` ms beyond the last tick if the ball stays above the ground.
// A1 (0136-G): a bounce EVENT of the server (bounce: exact state just after the ground contact) starts a new segment —
// before it the tick before is read, after it the event itself; never across it. A capped event is a hole on both sides,
// nothing is read after an end-of-point event, and a bounce without its event stays a hole. `surface` (u): the ball
// radius — the centre never goes under it (0: the historic ground at the centre).
export function ballAt(t,{ball,epoch,now,params=CONTACT_DEFAULTS,surface=0}){
 const p={...CONTACT_DEFAULTS,...params};let a=null,b=null;
 for(const s of ball){if(s.epoch!==epoch)continue;if(s.t<=t)a=s;else{b=s;break;}}
 // b.capped: the server simulated less than the wall time before b (dt cap under load): not ballistic in wall time there.
 // 0140-G: right before a hole the tick itself is still a known state, at its exact instant only (never inside the hole).
 if(!a||a.end||a.bounce&&a.capped)return null;if(b&&(b.bounces!==a.bounces&&!b.bounce||b.capped))return t===a.t?{x:a.x,y:a.y,z:a.z,vx:a.vx,vy:a.vy,vz:a.vz,bounces:a.bounces}:null;if(!b&&(t-a.t>p.extrapolate||fin(now)&&t>now))return null;
 const f=flight(a,(t-a.t)/1000);if(f.z<(surface>0?surface-1e-6:0))return null;
 return {...f,bounces:a.bounces};
}
const world=b=>courtPoint(b.x,b.y,b.z);
// Decision delivered before the screen presents the contact (0105-G/0106-C): t_dec ≤ t_c + D − δ. A budget, not a
// guarantee of delivery: the page still counts any late arrival as a violation.
export const deliverable=(tc,tDec,D,delta=CONTACT_DEFAULTS.delta)=>fin(tc)&&fin(tDec)&&fin(D)&&tDec<=tc+D-delta;
// Sweep one candidate. Returns {status:'contact'|'gesture'|'miss'|'unobservable'|'pending', ...}.
//  contact : t, face (+1/−1: side of the bed the ball came from), assisted (needed the margin), gap (m, in-plane beyond
//            the ellipse), headToward (m/s, head speed toward the ball along the face normal), normal (court, toward
//            the ball), ball (game-unit state of the INCOMING ball at t)
//  gesture : the ball met the bed but the head did not move toward it (armed, still, receding) — no return
//  pending : not decidable yet (samples still to come, candidate window open)
export function resolveContact({arm,racket,anchor,ball,epoch,side,radius,cand,from=-Infinity,now,params={}}){
 const p={...CONTACT_DEFAULTS,...params},out={status:'pending',reasons:[]},surface=fin(radius)?radius*40:0;
 if(!fin(cand?.detect)){Object.assign(out,{status:'unobservable'});out.reasons.push('heure du geste inconnue (horloge du téléphone)');return out;}
 // Horizon: newest camera frame, phone sample AND server tick (player anchor) already there. Beyond it the data are on their way, not missing
 // (a frame captured but not yet arrived is never a « hole »); after the window + `wait`, what is missing is missing.
 const seen=list=>{let m=-Infinity;for(const s of list)if(!fin(now)||!fin(s.received)||s.received<=now)m=Math.max(m,s.t);return m;};
 const t0=Math.max(from,cand.detect-p.before),tEnd=cand.detect+p.after,closed=now>=tEnd+p.wait,horizon=Math.min(seen(arm),seen(racket),seen(anchor)),last=Math.min(tEnd,now,closed?Infinity:horizon);
 // gaps: steps where the ball exists but the racket is not observed — a miss is never claimed across them.
 let prev=null,best=null,missing=null,racketMissing=null,gaps=0;
 // Signed distance (m) between the ball surface and the string bed (with the margin, 0 in strict mode) at any instant,
 // recomputed from ballAt/racketAt — null when the ball or the racket is not observed there.
 const state=t=>{const b=ballAt(t,{ball,epoch,now,params:p,surface});if(!b)return null;const r=racketAt(t,{arm,racket,anchor,side,now,params:p});if(r.missing)return null;
  const l=local(world(b),r.geo),gap=ellipseGap(l.x,l.y);return {t,l,gap,d:Math.hypot(Math.max(0,gap-p.margin),l.n)-radius,b,geo:r.geo};};
 // 0117-G: t_c = the FIRST real transition positive → non-positive, refined by bisection to < 1 µs (≤ 0.5 mm of relative
 // motion). Between two 1 ms steps that both stay positive but cross the face plane, the step is subdivided: a contact
 // exists only if the sphere really reaches the bed somewhere (a plane crossing alone is never a contact).
 // 0124-G: a server tick capped under load leaves the ball unobservable in wall time between two ticks (ballAt → null).
 // Such a hole counts as missing data, so no « miss » is claimed across it, when it is RELEVANT: somewhere in it the ball,
 // anywhere on its possible path (ballistic from the tick before, over at most the wall interval), may have come within
 // reach of the bed observed at that time, the assist margin included (0126-G: an allowed margin never becomes a « miss »).
 // Known path boundaries (before the first tick of the epoch, a bounce) are not holes.
 const holes=new Map();
 const ballHole=t=>{let a=null,b=null;for(const s of ball){if(s.epoch!==epoch)continue;if(s.t<=t)a=s;else{b=s;break;}}
  if(!a||!b?.capped||b.bounces!==a.bounces)return null;if(holes.has(b.t))return holes.get(b.t);
  const lo=Math.max(a.t,t0),hi=Math.min(b.t,last),path=[],geos=[];
  for(let tau=0;tau<=b.t-a.t;tau+=1){const f=flight(a,tau/1000);if(f.z<(surface>0?surface-1e-6:0))break;path.push(world(f));}
  let relevant=false;
  for(let tt=Math.ceil(lo);tt<=hi&&!relevant;tt+=1){const r=racketAt(tt,{arm,racket,anchor,side,now,params:p});if(r.missing){relevant=true;break;}geos.push(r.geo);}
  if(!relevant){
   // Grid of 1 ms on both the path and the bed times: the continuous minimum is within (v_ball + v_bed) × 1 ms of it, where
   // v_bed bounds the speed of EVERY point of the bed and its margin, rotation included (0126-G): head + rim × axis turn rate.
   let vh=0;for(let k=1;k<geos.length;k++){const g0=geos[k-1],g1=geos[k],n=w=>Math.hypot(...sub(g1[w],g0[w]));
    vh=Math.max(vh,(n('head')+(STRING_A+p.margin)*n('u')+(STRING_B+p.margin)*n('axis'))*1000);}
   const vb=Math.hypot(a.vx,a.vy,a.vz)/40+GRAVITY/40*(b.t-a.t)/1000,tol=(vb+vh)/1000+1e-4,reach=STRING_B+p.margin+radius+tol;
   for(const geo of geos){for(const q of path){const d=sub(q,geo.head);if(Math.hypot(...d)>reach)continue;const l=local(q,geo);
    if(Math.hypot(Math.max(0,ellipseGap(l.x,l.y)-p.margin),l.n)-radius<=tol){relevant=true;break;}}if(relevant)break;}
  }
  const h={relevant};holes.set(b.t,h);return h;};
 let ballHoles=0;
 const refine=(a,s)=>{if(!(s.d<=0)){let lo=a,hi=null;for(let k=1;k<=20;k++){const m=state(a.t+(s.t-a.t)*k/20);if(!m)return {missing:true};if(m.d<=0){hi=m;break;}lo=m;}if(!hi)return null;a=lo;s=hi;}
  for(let k=0;k<30;k++){const m=state((a.t+s.t)/2);if(!m)return {missing:true};if(m.d<=0)s=m;else a=m;}return s;};
 for(let t=Math.ceil(t0);t<=last;t+=p.step){
  const b=ballAt(t,{ball,epoch,now,params:p,surface}),r=b?racketAt(t,{arm,racket,anchor,side,now,params:p}):{missing:'balle'};
  if(!b||r.missing){missing=r.missing??'balle';if(b){gaps++;racketMissing=r.missing;}else if(ballHole(t)?.relevant)ballHoles++;prev=null;continue;}
  const s=state(t),d=s.d;
  // needMargin: this contact exists only thanks to the margin (without it the ball surface would not reach the bed).
  let hit=null,needMargin=false;
  if(prev&&prev.d>0&&(d<=0||Math.sign(prev.l.n)!==Math.sign(s.l.n)&&prev.l.n!==0)){
   const h=refine(prev,s);if(h?.missing){gaps++;racketMissing='données';prev=null;continue;}
   if(h){hit=h;needMargin=Math.hypot(Math.max(0,h.gap),h.l.n)-radius>0;}
  }
  if(hit){
   const t=hit.t,face=Math.sign(prev.l.n)||1,normal=hit.geo.v.map(v=>v*face);
   // Head velocity from the same geometry 5 ms before and after (court frame), toward the ball along the normal.
   const g1=racketAt(t-p.velocityMs,{arm,racket,anchor,side,now,params:p}),g2=racketAt(t+p.velocityMs,{arm,racket,anchor,side,now,params:p});
   if((g1.missing||g2.missing)&&!closed&&t+p.velocityMs>horizon)return out; // pending: the frames after the contact are on their way
   if(g1.missing||g2.missing){Object.assign(out,{status:'unobservable',t});out.reasons.push('mouvement de la tête non observé autour du contact ('+(g1.missing??g2.missing)+')');return out;}
   const v=sub(g2.geo.head,g1.geo.head).map(x=>x*1000/(2*p.velocityMs)),headToward=dot(v,normal);
   const res={t,face,normal,gap:Math.max(0,hit.gap),assisted:needMargin,headToward,ball:hit.b,head:hit.geo.head,geo:hit.geo};
   if(headToward<p.headMin){Object.assign(out,res,{status:'gesture'});out.reasons.push('tamis immobile ou en recul (vitesse vers la balle '+headToward.toFixed(2)+' m/s < '+p.headMin+')');return out;}
   return Object.assign(out,res,{status:'contact'});
  }
  if(!best||d<best.d)best={t,d};
  prev=s;
 }
 if(!closed&&last<tEnd)return out; // window still open, or its last frames still on their way
 if(!best){Object.assign(out,{status:'unobservable'});out.reasons.push((missing??'données')+' manquant pendant tout le geste');return out;}
 if(gaps||ballHoles){Object.assign(out,{status:'unobservable',minDistance:best.d});if(gaps)out.reasons.push(racketMissing+' non observé pendant une partie du geste');if(ballHoles)out.reasons.push('balle non observée pendant une partie du geste (tick du serveur plafonné), à portée du tamis');return out;}
 return Object.assign(out,{status:'miss',minDistance:best.d,t:best.t});
}
// 0113-G point 3: the outgoing ball must move AWAY from the bed on the hit face faster than the head moves toward it;
// otherwise the launch law would send it through the racket: rejected, never forced.
export function separates(res,out){if(!res||!out)return false;const v=[out.vy/40,out.vz/40,-out.vx/40];return dot(v,res.normal)>Math.max(0,res.headToward);}
