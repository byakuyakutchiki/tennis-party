// P1.6b (0094-G) — ball vs the MOVING string bed, DIAGNOSTIC ONLY: never an input of the engine, score or serve.
// Geometry is the renderer's own (racketGeometry: head centre, shaft axis, cross axis u, face normal v) and
// the string bed drawn by drawRacket (semi-axes STRING_A across, STRING_B along the shaft), in court metres.
// MAX_REL_SPEED: ball (≤ 30 m/s) + racket head (≤ 30 m/s). A faster relative displacement between two samples is
// a measurement jump (orientation sample replaced, pose glitch), never a real motion.
export const STRING_A=.116,STRING_B=.166,STEP_MS=5,NEAR_M=.15,MAX_HOLE_MS=40,MIN_OBSERVED=.6,MAX_REL_SPEED=60;
const fin=Number.isFinite,sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
// Ball centre in the racket frame: x across the bed, y along the shaft, n along the face normal.
export function local(ball,geo){const d=sub(ball,geo.head);return {x:dot(d,geo.u),y:dot(d,geo.axis),n:dot(d,geo.v)};}
const inside=(x,y)=>(x/STRING_A)**2+(y/STRING_B)**2<=1;
// 0096-G: EXACT in-plane distance from (x, y) to the string-bed ellipse (coarse angle scan, then local refinement;
// error < 0.1 mm), not the radial approximation.
export function ellipseGap(x,y){
 if(inside(x,y))return 0;const d=a=>Math.hypot(x-STRING_A*Math.cos(a),y-STRING_B*Math.sin(a));
 let best=0,step=2*Math.PI/180;for(let a=0;a<2*Math.PI;a+=step)if(d(a)<d(best))best=a;
 for(let r=0;r<4;r++){const s=step;step/=10;for(let a=best-s;a<=best+s;a+=step)if(d(a)<d(best))best=a;}
 return d(best);}
// Gap (m) between the ball surface and the string-bed disc; ≤ 0 means touching.
export function bedDistance({x,y,n},r){return Math.hypot(ellipseGap(x,y),n)-r;}
// sample(t) → {ball:[x,y,z], geo:{head,u,axis,v}} or null when the ball, the wrist or a FRESH and DATED phone
// orientation is missing at t (the caller decides freshness: a 5 ms step is only as good as its real samples).
// A contact is accepted only when the sample is LINKED to the previous observed one: no hole longer than
// MAX_HOLE_MS and no jump between them, and the transition (not touching → touching, or one face → the other) is seen. Otherwise a contact candidate is kept as UNCERTAIN (unobservable), never
// shown as observed. A contact observed with a linked approach stays a contact even if tracking is lost later.
// Returns {status:'contact'|'near'|'miss'|'unobservable', t, distance (m), at:{x,y,n}, face (+1/-1), observed
// (fraction of 5 ms steps with a sample), hole (longest, ms), reasons}.
// eventAt (optional): when the pass was closed (return, point). 0098-G / A4: if the ball was still getting closer to
// the bed at the last observed step, the interval up to eventAt is UNKNOWN and a miss is not proven.
export function sweepContact({from,to,sample,radius,step=STEP_MS,eventAt=null}){
 const out={status:'unobservable',from,to,observed:0,hole:0,reasons:[]};
 if(!fin(from)||!fin(to)||!(to>from)||!fin(radius)){out.reasons.push('passage de balle non délimité');return out;}
 let prev=null,last=null,seen=0,n=0,holeStart=null,best=null,uncertain=null;
 for(let t=from;t<=to+1e-9;t+=step){
  n++;const s=sample(t);
  if(!s){if(holeStart===null)holeStart=t;continue;}
  const p={t,...local(s.ball,s.geo)};p.d=bedDistance(p,radius);seen++;
  const gap=holeStart===null?0:t-holeStart;if(holeStart!==null){out.hole=Math.max(out.hole,gap);holeStart=null;}
  const jump=!!prev&&Math.hypot(p.x-prev.x,p.y-prev.y,p.n-prev.n)>MAX_REL_SPEED*(p.t-prev.t)/1000,linked=!!prev&&gap<=MAX_HOLE_MS&&!jump;
  const why=!prev?'contact sans approche observée':gap>MAX_HOLE_MS?'la balle a atteint le tamis pendant une perte de suivi':'saut de la raquette entre deux mesures au passage de la balle';
  // Crossing of the face plane between two samples: tested at the crossing point (no tunnelling).
  let hit=null;
  if(prev&&Math.sign(prev.n)!==Math.sign(p.n)&&prev.n!==0){const k=prev.n/(prev.n-p.n),x=prev.x+(p.x-prev.x)*k,y=prev.y+(p.y-prev.y)*k;
   if(inside(x,y))hit={t:prev.t+(p.t-prev.t)*k,at:{x,y,n:0},face:Math.sign(prev.n)};else if(!linked)uncertain??=why;}
  // Touching counts only at its START (the previous sample was not touching): a ball already resting in the bed
  // after a hole or a jump is the same, uncertain, episode — not new evidence.
  if(!hit&&p.d<=0&&!(prev&&prev.d<=0))hit={t:p.t,at:{x:p.x,y:p.y,n:p.n},face:Math.sign(prev?.n??p.n)||1};
  if(hit){if(linked){Object.assign(out,{status:'contact',distance:0,...hit});break;}uncertain??=why;}
  if(!best||p.d<best.d)best={...p,unlinked:!linked&&!!prev};
  prev=p;last=p;
 }
 if(holeStart!==null)out.hole=Math.max(out.hole,to-holeStart);
 out.observed=n?seen/n:0;
 if(out.status==='contact')return out;
 if(!best){out.reasons.push('raquette ou balle jamais observée pendant le passage');return out;}
 if(uncertain){out.reasons.push(uncertain);return out;}
 if(out.observed<MIN_OBSERVED){out.reasons.push('suivi trop incomplet ('+Math.round(out.observed*100)+' % du passage)');return out;}
 if(best.unlinked){out.reasons.push('approche la plus proche juste après une perte de suivi');return out;}
 // 0107-G: unknown final interval (closing event after the last observed step, or a trailing hole). A miss is kept only
 // if the ball could NOT reach the bed in that time even at the maximal relative speed; otherwise it is unknown.
 const tail=fin(eventAt)?Math.max(0,eventAt-last.t):0,unknown=Math.max(tail,holeStart!==null?to-last.t:0);out.tail=tail;
 if(unknown>step&&last.d<=MAX_REL_SPEED*unknown/1000){out.reasons.push('fin du passage non observée ('+Math.round(unknown)+' ms) : contact encore possible (balle à '+Math.round(last.d*100)+' cm du tamis à la dernière mesure)');return out;}
 Object.assign(out,{status:best.d<=NEAR_M?'near':'miss',t:best.t,distance:best.d,at:{x:best.x,y:best.y,n:best.n}});
 return out;
}
// One PASS = one incoming ball near the player, from the state snapshots (server clock). Pure, testable.
// The caller feeds the swings of a snapshot BEFORE update() of that same snapshot (0096-G), so the return that
// turned the ball is counted. A return accepted by the game is never overwritten by a later refused duplicate.
// update(state, t, human, {endAt}) returns the finished pass {id,from,to,engine} once the ball is no longer
// incoming (returned, point over, or gone past the player); to = endAt (last incoming ball sample) when given.
export function createPassTracker({open=160,past=115,windowOf}){
 let pass=null,id=0;
 return {
  swing(reason,t){if(pass&&t>=pass.from&&pass.engine!=='return')pass.engine=reason;},
  current:()=>pass,
  update(state,t,human,{endAt}={}){
   const w=state?.phase==='playing'?windowOf(state,human):null,incoming=!!w?.incoming&&w.depth>=-past;
   if(!pass&&incoming&&w.depth<=open){pass={id:++id,from:t,to:null,engine:null};return null;}
   if(pass&&!incoming){const done={...pass,to:fin(endAt)&&endAt>=pass.from?endAt:t};pass=null;return done;}
   return null;}};
}
// One snapshot, in the order required by 0096-G: its new swings first, then the pass update.
export function passStep(tracker,state,human,{swings=[],endAt}={}){
 for(const w of swings)if(w.slot===human)tracker.swing(w.reason,w.arrival);
 return tracker.update(state,fin(state?.ballAt)&&state.phase==='playing'?state.ballAt:state?.t,human,{endAt});
}
// Short text for the TV. The engine verdict is shown NEXT to the geometric one, never merged with it.
const ENGINE={return:'balle renvoyée par le jeu',serve:'service',null:'aucune frappe reçue'};
export function contactLine(c,engine){
 const eng=' · '+(ENGINE[engine]??'frappe refusée ('+engine+')');
 if(c.status==='unobservable')return 'CORDAGE NON OBSERVABLE — '+(c.reasons[0]??'données manquantes')+eng;
 // « Estimé »: a geometric contact between the drawn racket and the ball, not a proof of a physical impact.
 if(c.status==='contact')return 'CORDAGE TOUCHÉ (estimé) — à '+Math.round(Math.hypot(c.at.x,c.at.y)*100)+' cm du centre du tamis'+eng;
 // Where the closest approach was, in the racket's own frame (no claim about early/late: the clock decides that).
 const cm=Math.round(c.distance*100),where=inside(c.at.x,c.at.y)?'en face du tamis mais hors de son plan':Math.abs(c.at.y)/STRING_B>Math.abs(c.at.x)/STRING_A?(c.at.y>0?'au-delà du haut du tamis':'du côté du manche'):'à côté du tamis';
 return (c.status==='near'?'CORDAGE FRÔLÉ — ':'CORDAGE RATÉ — ')+'balle passée à '+cm+' cm, '+where+eng;
}
