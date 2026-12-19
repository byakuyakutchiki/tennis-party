// P1.6b (0094-G) — ball vs the MOVING string bed, DIAGNOSTIC ONLY: never an input of the engine, score or serve.
// Geometry is the renderer's own (racketGeometry: head centre, shaft axis, cross axis u, face normal v) and
// the string bed drawn by drawRacket (semi-axes STRING_A across, STRING_B along the shaft), in court metres.
// MAX_REL_SPEED: ball (≤ 30 m/s) + racket head (≤ 30 m/s). A faster change across the face plane is a measurement
// jump (orientation sample replaced, pose glitch), never a crossing.
export const STRING_A=.116,STRING_B=.166,STEP_MS=5,NEAR_M=.15,MAX_HOLE_MS=40,MIN_OBSERVED=.6,MAX_REL_SPEED=60;
const fin=Number.isFinite,sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
// Ball centre in the racket frame: x across the bed, y along the shaft, n along the face normal.
export function local(ball,geo){const d=sub(ball,geo.head);return {x:dot(d,geo.u),y:dot(d,geo.axis),n:dot(d,geo.v)};}
// Gap (m) between the ball surface and the string-bed disc; ≤ 0 means touching.
export function bedDistance({x,y,n},r){const k=Math.hypot(x/STRING_A,y/STRING_B);if(k<=1)return Math.abs(n)-r;return Math.hypot(x-x/k,y-y/k,n)-r;}
const inside=(x,y)=>(x/STRING_A)**2+(y/STRING_B)**2<=1;
// sample(t) → {ball:[x,y,z], geo:{head,u,axis,v}} or null when the ball, the wrist or a FRESH and DATED phone
// orientation is missing at t. Nothing is bridged across a hole: a crossing hidden in a hole is unobservable.
// Returns {status:'contact'|'near'|'miss'|'unobservable', t, distance (m, ≥ 0 when not touching), at:{x,y,n},
// face (+1/-1: side of the normal the ball came from), observed (fraction), hole (longest, ms), reasons}.
export function sweepContact({from,to,sample,radius,step=STEP_MS}){
 const out={status:'unobservable',from,to,observed:0,hole:0,reasons:[]};
 if(!fin(from)||!fin(to)||!(to>from)||!fin(radius)){out.reasons.push('passage de balle non délimité');return out;}
 let prev=null,seen=0,n=0,holeStart=null,best=null,hiddenCrossing=false,jump=false;
 for(let t=from;t<=to+1e-9;t+=step){
  n++;const s=sample(t);
  if(!s){if(holeStart===null)holeStart=t;continue;}
  const p={t,...local(s.ball,s.geo)};p.d=bedDistance(p,radius);seen++;
  const gap=holeStart===null?0:t-holeStart;if(holeStart!==null){out.hole=Math.max(out.hole,gap);holeStart=null;}
  // Crossing of the face plane between two consecutive observed samples: test the crossing point (no tunnelling).
  if(prev&&Math.sign(prev.n)!==Math.sign(p.n)&&prev.n!==0){
   if(gap>MAX_HOLE_MS)hiddenCrossing=true;
   else if(Math.abs(p.n-prev.n)>MAX_REL_SPEED*(p.t-prev.t)/1000)jump=true;
   else{const k=prev.n/(prev.n-p.n),x=prev.x+(p.x-prev.x)*k,y=prev.y+(p.y-prev.y)*k;
    if(inside(x,y)){Object.assign(out,{status:'contact',t:prev.t+(p.t-prev.t)*k,distance:0,at:{x,y,n:0},face:Math.sign(prev.n)});break;}}}
  if(p.d<=0){Object.assign(out,{status:'contact',t:p.t,distance:0,at:{x:p.x,y:p.y,n:p.n},face:Math.sign(p.n)||1});break;}
  if(!best||p.d<best.d)best={...p,afterHole:gap>MAX_HOLE_MS};
  prev=p;
 }
 if(holeStart!==null)out.hole=Math.max(out.hole,to-holeStart);
 out.observed=n?seen/n:0;
 if(out.status==='contact')return out;
 if(!best){out.reasons.push('raquette ou balle jamais observée pendant le passage');return out;}
 if(hiddenCrossing){out.reasons.push('la balle a traversé le plan du tamis pendant une perte de suivi');return out;}
 if(jump){out.reasons.push('saut de la raquette entre deux mesures au passage de la balle');return out;}
 if(out.observed<MIN_OBSERVED){out.reasons.push('suivi trop incomplet ('+Math.round(out.observed*100)+' % du passage)');return out;}
 if(best.afterHole){out.reasons.push('approche la plus proche juste après une perte de suivi');return out;}
 Object.assign(out,{status:best.d<=NEAR_M?'near':'miss',t:best.t,distance:best.d,at:{x:best.x,y:best.y,n:best.n}});
 return out;
}
// One PASS = one incoming ball near the player, from the state snapshots (server clock). Pure, testable.
// update(state, t) returns a finished pass {from,to,engine} once the ball is no longer incoming
// (returned, point over, or gone past the player). engine = last swing reason of the player during the pass.
export function createPassTracker({open=160,past=115,windowOf}){
 let pass=null;
 return {
  swing(reason,t){if(pass&&t>=pass.from)pass.engine=reason;},
  current:()=>pass,
  update(state,t,human){
   const w=state?.phase==='playing'?windowOf(state,human):null,incoming=!!w?.incoming&&w.depth>=-past;
   if(!pass&&incoming&&w.depth<=open){pass={from:t,to:null,engine:null};return null;}
   if(pass&&!incoming){const done={...pass,to:t};pass=null;return done;}
   return null;}};
}
// Short text for the TV. The engine verdict is shown NEXT to the geometric one, never merged with it.
const ENGINE={return:'balle renvoyée par le jeu',serve:'service',null:'aucune frappe reçue'};
export function contactLine(c,engine){
 const eng=' · '+(ENGINE[engine]??'frappe refusée ('+engine+')');
 if(c.status==='unobservable')return 'CORDAGE NON OBSERVABLE — '+(c.reasons[0]??'données manquantes')+eng;
 if(c.status==='contact')return 'CORDAGE TOUCHÉ — à '+Math.round(Math.hypot(c.at.x,c.at.y)*100)+' cm du centre du tamis'+eng;
 // Where the closest approach was, in the racket's own frame (no claim about early/late: the clock decides that).
 const cm=Math.round(c.distance*100),where=inside(c.at.x,c.at.y)?'en face du tamis mais hors de son plan':Math.abs(c.at.y)/STRING_B>Math.abs(c.at.x)/STRING_A?(c.at.y>0?'au-delà du haut du tamis':'du côté du manche'):'à côté du tamis';
 return (c.status==='near'?'CORDAGE FRÔLÉ — ':'CORDAGE RATÉ — ')+'balle passée à '+cm+' cm, '+where+eng;
}
