// B1a.1 — pure, passive candidate recognizer. Not imported by the game.
// No recording, no transport, no score or launch side effects. Thresholds
// below are hypotheses to validate on replay, NOT human recognition rates.
// Uses the same wrist/elbow + phone quaternion + anchor geometry as rendering.
import { racketAt, CONTACT_DEFAULTS } from './contact-resolver.js';
import { UNITS_PER_M } from './ball-physics.js';

export const INTENT_LIMITS = Object.freeze({
  maxEpisodeMs:1200, maxDecisionMs:1500, maxClockMs:40,
  windowMs:80, minWindowMs:40, minSpeed:1.5, maxSpeed:45, minForward:.6,
  minNormalForward:.3, minIncomingAlignment:.2,
  loftAngle:30, flatAngle:20, loftNormal:.18, flatNormal:.4,
  terminalWindowMs:40, terminalMinMs:8, terminalRecede:.6, angleRoundoff:1e-8,
  smashNormal:-.15, smashHeadM:1.8, smashBallM:2.2,
});
const L=INTENT_LIMITS, fin=Number.isFinite, clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0), sub=(a,b)=>a.map((x,i)=>x-b[i]);
const norm=a=>Math.hypot(...a), unit=a=>a.map(x=>x/norm(a));
const deg=x=>x*180/Math.PI;
const bounded=(a,n,lim)=>Array.isArray(a)&&a.length===n&&a.every(x=>fin(x)&&Math.abs(x)<=lim);
const vec3=(a,lim)=>bounded(a,3,lim);
const validKey=x=>typeof x==='string'&&x.length>0&&x.length<=128;

// The future transport must stamp these from trusted server state, not accept
// client-provided slot/pass/session as authoritative. No raw tokens are needed.
const scopeKeys=['sessionId','matchId','gripId','slot'];
const ticketKeys=[...scopeKeys,'requestId','passSeq'];
const scopeValid=s=>s&&['sessionId','matchId','gripId'].every(k=>validKey(s[k]))&&(s.slot===0||s.slot===1);
const same=(a,b,keys)=>!!a&&!!b&&keys.every(k=>a[k]===b[k]);
const ticketValid=s=>scopeValid(s)&&validKey(s.requestId)&&Number.isSafeInteger(s.passSeq)&&s.passSeq>=0;
const unknown=(reason,metrics=null,powerCandidate=null)=>({intent:null,reason,metrics,powerCandidate});

// Build an as-of-decision history segment containing ref. A loss/unusable
// frame is a boundary, not a row to filter away and interpolate across.
// The legacy racketAt bracket treats missing received as known in some cases;
// here finite, causal reception is mandatory for ALL THREE sources.
function observedSegment(list,at,ref,valid){
 if(!Array.isArray(list)||list.length>256)return null;
 // Never discard an undated loss (or unusable timestamp) then bridge it.
 // A packet known to arrive later cannot affect an earlier decision.
 const known=[];
 for(const s of list){
   if(s&&fin(s.received)&&s.received>at)continue;
   if(!s||!fin(s.t)||!fin(s.received)||s.t>s.received+L.maxClockMs)return null;
   if(s.t<=at)known.push(s);
 }
 if(known.some((s,i)=>i>0&&s.t<=known[i-1].t))return null;
 let lo=-Infinity,hi=Infinity;
 for(const s of known)if(s.lost===true||!valid(s)){
   if(s.t<=ref)lo=Math.max(lo,s.t);
   else hi=Math.min(hi,s.t);
 }
 return known.filter(s=>s.t>lo&&s.t<hi&&s.lost!==true&&valid(s));
}
const armOk=s=>s.timed===true&&fin(s.uncertainty)&&s.uncertainty>=0&&s.uncertainty<=L.maxClockMs&&vec3(s.wrist,4)&&vec3(s.elbow,4);
const phoneOk=s=>s.timed===true&&fin(s.uncertainty)&&s.uncertainty>=0&&s.uncertainty<=L.maxClockMs&&
  bounded(s.q,4,1.1)&&Math.abs(norm(s.q)-1)<=.05;
const anchorOk=s=>vec3(s.a,50);
const speed=(a,b,dt)=>sub(b,a).map(x=>x*1000/dt);
const angles=(v,dir)=>{
 const [x,y,z]=v,forward=-dir*z,right=dir*x;
 return {speed:norm(v),forward,right,up:y,slope:deg(Math.atan2(y,Math.hypot(forward,right))),heading:deg(Math.atan2(right,forward))};
};

/**
 * Consumes only measurements already received at decision.at.
 * ticket: scope + requestId, passSeq, detectAt, arrival
 * decision: same scope + requestId, passSeq, at, kind ('return' only)
 * features: same ticket identity + startAt, peakAt, throughAt, received,
 *           uncertainty, peakAccel, peakRotation, partial/cut/lost
 * history: scope + arm/racket/anchor arrays (server-clock t AND received)
 * ball: incoming game state at decision (not the outgoing state)
 * Results are candidates; nothing in this module accepts/rejects a hit.
 */
export function inferReturnIntent(input){
 if(!input||typeof input!=='object')return unknown('invalid_input');
 const {ticket,decision,features,history,ball}=input;
 if(!ticketValid(ticket)||!ticketValid(decision)||!same(ticket,decision,ticketKeys)||decision.kind!=='return')
   return unknown('wrong_ticket_or_context');
 const at=decision.at;
 if(![at,ticket.detectAt,ticket.arrival].every(fin)||ticket.detectAt>ticket.arrival+L.maxClockMs||
    ticket.detectAt>at||ticket.arrival>at||at-ticket.detectAt>L.maxDecisionMs)
   return unknown('decision_clock');
 if(!ticketValid(features)||!same(ticket,features,ticketKeys))
   return unknown('wrong_features_ticket');
 const {startAt,peakAt,throughAt,received,uncertainty,peakAccel,peakRotation}=features;
 if(features.partial!==false||features.cut===true||features.lost===true||
    ![startAt,peakAt,throughAt,received,uncertainty,peakAccel,peakRotation].every(fin)||
    uncertainty<0||uncertainty>L.maxClockMs||startAt>peakAt||peakAt>throughAt||
    throughAt>at||received>at||throughAt>received+uncertainty||
    startAt>ticket.detectAt||ticket.detectAt>throughAt||
    throughAt-startAt>L.maxEpisodeMs||peakAccel<0||peakAccel>300||peakRotation<0||peakRotation>5000)
   return unknown('features_unavailable_at_decision');
 const powerCandidate=clamp(Math.max(peakAccel/28,peakRotation/650),0,1);
 if(!scopeValid(history)||!same(ticket,history,scopeKeys))
   return unknown('wrong_history_scope',null,powerCandidate);
 const from=Math.max(startAt,peakAt-L.windowMs),span=peakAt-from;
 if(span<L.minWindowMs)return unknown('too_early_for_geometry',null,powerCandidate);
 const dir=ticket.slot===0?1:-1;
 if(!ball||![ball.vx,ball.vy,ball.vz,ball.z].every(fin)||ball.z<=0||dir*ball.vx>=0)
   return unknown('not_incoming_ball',null,powerCandidate);
 const arm=observedSegment(history.arm,at,peakAt,armOk);
 const racket=observedSegment(history.racket,at,peakAt,phoneOk);
 const anchor=observedSegment(history.anchor,at,peakAt,anchorOk);
 if(!arm||!racket||!anchor)return unknown('invalid_history',null,powerCandidate);
 if(!arm.length||!racket.length||!anchor.length)return unknown('missing_geometry_stream',null,powerCandidate);
 // Use a conservative combined bound for the camera-to-phone clock error.
 const relevant=(s,link)=>s.t>=from-link&&s.t<=peakAt+link;
 const maxU=(ss,link)=>Math.max(0,...ss.filter(s=>relevant(s,link)).map(s=>s.uncertainty));
 if(maxU(arm,CONTACT_DEFAULTS.armLink)+maxU(racket,CONTACT_DEFAULTS.racketLink)>L.maxClockMs)
   return unknown('combined_clock_uncertainty',null,powerCandidate);
 const times=[from,from+span/2,peakAt];
 const sample=(anchors,ts=times)=>ts.map(t=>racketAt(t,{arm,racket,anchor:anchors,side:dir,now:at,
    params:{...CONTACT_DEFAULTS,clockMax:L.maxClockMs}}));
 const samples=sample(anchor);
 // Same geometry in the body-relative frame. Locomotion alone must never
 // be labeled as a swing, even when the real head travels across the court.
 const relativeAnchor=anchor.map(s=>({...s,a:[0,0,0]}));
 const relative=sample(relativeAnchor);
 if([...samples,...relative].some(s=>s.missing||!s.geo||!vec3(s.geo.head,60)||!vec3(s.geo.v,1.1)))
   return unknown('geometry_not_observed',null,powerCandidate);
 const [a,b,c]=samples.map(s=>s.geo);
 const v0=speed(a.head,b.head,span/2),v1=speed(b.head,c.head,span/2),v=speed(a.head,c.head,span);
 const m=angles(v,dir),m0=angles(v0,dir),m1=angles(v1,dir);
 const [ra,rb,rc]=relative.map(s=>s.geo);
 const r0=angles(speed(ra.head,rb.head,span/2),dir),r1=angles(speed(rb.head,rc.head,span/2),dir);
 const incoming=[ball.vy/UNITS_PER_M,ball.vz/UNITS_PER_M,-ball.vx/UNITS_PER_M];
 if(norm(incoming)<.1||norm(c.v)<.5)return unknown('incoming_or_face_invalid',null,powerCandidate);
 const incomingUnit=unit(incoming),face=unit(c.v);
 // Both string-bed faces are legal. Choose the surface facing the incoming
 // ball, not the phone's screen/back label or the player's handedness.
 const signed=dot(face,incomingUnit),normal=face.map(x=>x*(signed>0?-1:1));
 const metrics={...m,normalUp:normal[1],normalForward:-dir*normal[2],
   incomingAlignment:Math.abs(signed),headHeight:c.head[1],windowMs:span,peakAt,
   halfSlopes:[m0.slope,m1.slope],relativeSpeeds:[r0.speed,r1.speed],relativeSlopes:[r0.slope,r1.slope]};
 if([m,m0,m1,r0,r1].some(q=>q.speed<L.minSpeed||q.speed>L.maxSpeed||q.forward<L.minForward))
   return unknown('insufficient_or_receding_motion',metrics,powerCandidate);
 // The two broad averages may hide a reversal just before the peak.
 // Inspect the short intervals ending at peak, anchored on available source
 // timestamps. Do not invent extra camera frames or claim contact-time speed.
 // The lower bound (8ms) avoids magnifying near-coincident sample times.
 const terminalTimes=[...new Set([...arm,...racket,...anchor].map(s=>s.t)
    .filter(t=>t>=from&&peakAt-t>=L.terminalMinMs&&peakAt-t<=L.terminalWindowMs))].sort((a,b)=>a-b);
 if(!terminalTimes.length)return unknown('terminal_geometry_unavailable',metrics,powerCandidate);
 const terminal=sample(anchor,terminalTimes),terminalRelative=sample(relativeAnchor,terminalTimes);
 if([...terminal,...terminalRelative].some(s=>s.missing||!s.geo||!vec3(s.geo.head,60)))
   return unknown('terminal_geometry_unavailable',metrics,powerCandidate);
 const terminalMotion=(ss,end)=>ss.map((s,i)=>angles(speed(s.geo.head,end.head,peakAt-terminalTimes[i]),dir));
 const tm=terminalMotion(terminal,c),tr=terminalMotion(terminalRelative,rc);
 Object.assign(metrics,{terminalForward:Math.min(...tm.map(q=>q.forward)),
   terminalRelativeForward:Math.min(...tr.map(q=>q.forward)),terminalWindowsMs:terminalTimes.map(t=>peakAt-t)});
 if([...tm,...tr].some(q=>q.forward<=-L.terminalRecede))
   return unknown('terminal_reversal',metrics,powerCandidate);
 if([...tm,...tr].some(q=>q.speed>L.maxSpeed))
   return unknown('terminal_motion_implausible',metrics,powerCandidate);
 if(metrics.normalForward<L.minNormalForward||metrics.incomingAlignment<L.minIncomingAlignment)
   return unknown('face_tangent_or_away',metrics,powerCandidate);
 if([m0,m1,r0,r1].every(q=>q.slope>=L.loftAngle-L.angleRoundoff)&&metrics.normalUp>=L.loftNormal)
   return {intent:'lob',reason:'rising_open_face',metrics,powerCandidate};
 if([m0,m1,r0,r1].every(q=>Math.abs(q.slope)<=L.flatAngle+L.angleRoundoff)&&Math.abs(metrics.normalUp)<=L.flatNormal)
   return {intent:'drive',reason:'forward_near_flat',metrics,powerCandidate};
 if([m0,m1,r0,r1].every(q=>q.slope<=-L.loftAngle+L.angleRoundoff)&&metrics.normalUp<=L.smashNormal&&
    c.head[1]>=L.smashHeadM&&ball.z/UNITS_PER_M>=L.smashBallM)
   return {intent:'smash',reason:'high_descending_closed_face',metrics,powerCandidate};
 return unknown('ambiguous_motion_or_face',metrics,powerCandidate);
}
