// P1.4.1 guided drill on the court. Trial windows, ids and requested labels come from the
// server trial (M1 protocol); detections only FILL a trial, they never open, advance or close it.
// Pure module shared by /play (live tally) and scripts/audit/pilot-report.mjs (files).
export const DRILL_PHASES=[['countdown',2000],['neutral',800],['prepare',1500],['hit',1000],['recover',1500]];
// Pilot of 0070-G/0072-G: 10 forehands, 10 backhands, 5 serves, 5 smashes in rally, 10 non-strokes.
export const PILOT=[...Array(5).fill('forehand'),...Array(5).fill('backhand'),...Array(5).fill('serve'),...Array(5).fill('forehand'),...Array(5).fill('backhand'),...Array(5).fill('smash'),...Array(10).fill('noise')];
export const DRILL_CUES={forehand:'COUP DROIT',backhand:'REVERS',serve:'SERVICE',smash:'SMASH',noise:'BOUGE SANS FRAPPER'};
export const FED=['forehand','backhand','smash'],STROKE_LABELS=['forehand','backhand','serve','smash'];
const fin=Number.isFinite;
// Phase boundaries on the server clock from the trial start; the gesture window spans prepare → recover.
export function drillWindow(started,phases=DRILL_PHASES){
 if(!fin(started))return null;let t=started;const w={};
 for(const [p,ms] of phases){w[p]=[t,t+ms];t+=ms;}
 return {...w,gesture:[w.prepare[0],w.recover[1]],end:t};
}
export function drillPhase(window,now){if(!window||!fin(now))return null;for(const p of DRILL_PHASES.map(x=>x[0]))if(now<window[p][1])return now<window[p][0]?null:p;return 'done';}
// Fed ball launched so that it reaches the player's line in the middle of the hit phase.
export const FLIGHT_MS=1600;
export const feedAt=window=>window?(window.hit[0]+window.hit[1])/2-FLIGHT_MS:null;
const inside=(t,[a,b])=>fin(t)&&t>=a&&t<=b;
// Swing reasons that changed the rally (the engine accepted the hit); any other reason is a refusal.
export const ACCEPTED=['serve','return'];
// One trial outcome, shared by the TV and the file report so both apply the SAME rules.
// gestures: [{peak, predicted, confidence, rotation, requestId, knownAt}] (server clock);
// swings: [{t, reason, requestId, knownAt}]; unattributed: gestures whose peak is unknown (phone clock absent);
// closedAt: server time at which the trial result was written. An event known after it is LATE:
// counted apart, never used for the outcome (the TV had already shown the verdict).
// unclassified: dated gestures of the window that never got a classification (report only; the TV
// classifies every gesture it shows). They block a classification verdict, never a server fact.
export function trialOutcome({label,status,window,gestures=[],swings=[],unattributed=0,unclassified=0,closedAt=null}){
 // correct = CLASSIFICATION verdict, independent of G1; jointCorrect = classification AND game effect
 // (stroke: a G1 hit accepted by the engine; non-stroke: no G1 hit at all). 0079-G: never mix the two.
 const out={label,status,predicted:'none',classification:'no_episode',correct:false,jointCorrect:false,validable:true,noTrigger:false,gestures:0,strokeGestures:0,swings:0,swingRequests:0,swingsAccepted:0,swingsRefused:{},duplicate:false,falseTriggers:0,missedSwing:false,missedServe:false,clockMissing:unattributed>0,late:0};
 if(!window)return out;
 const late=x=>fin(closedAt)&&fin(x.knownAt)&&x.knownAt>closedAt;
 const gIn=gestures.filter(x=>inside(x.peak,window.gesture)),sIn=swings.filter(x=>inside(x.t,window.gesture)),g=gIn.filter(x=>!late(x)),s=sIn.filter(x=>!late(x));
 out.late=gIn.length-g.length+sIn.length-s.length;
 // Gestures (phone segments), G1 requests (one per requestId), and what the engine did with them.
 out.gestures=g.length;out.swings=s.length;out.swingRequests=new Set(s.map((x,i)=>x.requestId??'#'+i)).size;
 out.swingsAccepted=s.filter(x=>ACCEPTED.includes(x.reason)).length;for(const x of s)if(!ACCEPTED.includes(x.reason))out.swingsRefused[x.reason??'?']=(out.swingsRefused[x.reason??'?']??0)+1;
 const strokes=g.filter(x=>STROKE_LABELS.includes(x.predicted));out.strokeGestures=strokes.length;
 // A gesture without a phone clock cannot be placed in time: the trial cannot be scored either way.
 // Non-stroke: "no G1 hit" (server fact, game side) and "classified as no stroke" are two metrics.
 // Non-stroke classification: a stroke wins, then 'unknown' (« geste indéterminé », never credited), then an
 // explicit 'no_stroke'; no classified gesture at all is 'no_episode' (nothing to recognise), reported apart.
 if(label==='noise'){
  out.falseTriggers=s.length;out.noTrigger=s.length===0;
  out.classification=strokes.length?strokes[0].predicted:g.some(x=>x.predicted==='unknown')?'unknown':g.length?'no_stroke':'no_episode';
  out.predicted=out.classification==='no_episode'?'none':out.classification;
  if((unattributed>0||unclassified>0)&&!strokes.length&&out.classification!=='unknown'){out.validable=false;return out;}
  out.correct=['no_stroke','no_episode'].includes(out.classification);out.jointCorrect=out.correct&&out.noTrigger;
  return out;
 }
 // Main gesture: the one that carried a G1 hit, else the largest rotation in the window.
 const linked=g.find(x=>x.requestId&&s.some(y=>y.requestId===x.requestId)),main=linked??[...g].sort((a,b)=>(b.rotation??0)-(a.rotation??0))[0];
 out.predicted=main?main.predicted:'none';out.classification=main?main.predicted:'no_episode';out.duplicate=strokes.length>1;
 out.missedSwing=s.length===0;if(label==='serve')out.missedServe=!s.some(x=>x.reason==='serve');
 if((unattributed>0||unclassified>0)&&!g.length){out.validable=false;return out;}
 // Joint verdict on the SAME episode (0085-G): the G1 request carried by the chosen gesture must be the
 // one the engine accepted, with a serve for a serve trial. An unrelated accepted hit does not count.
 const own=main?.requestId?s.filter(y=>y.requestId===main.requestId):[];
 out.ownReason=own.find(y=>ACCEPTED.includes(y.reason))?.reason??own[0]?.reason??null;
 out.correct=out.predicted===label;out.jointCorrect=out.correct&&own.some(y=>y.reason===(label==='serve'?'serve':'return'));
 return out;
}
// Wilson 95 % interval for k successes out of n.
export function wilson(k,n){if(!n)return null;const z=1.96,p=k/n,d=1+z*z/n,c=p+z*z/(2*n),m=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n));return [Math.max(0,(c-m)/d),Math.min(1,(c+m)/d)];}
export function summarizeDrill(results){
 // Scored = complete AND validable; a trial without a phone clock is kept apart, never credited.
 // Server facts (G1 requests, phantom hits, missed serves) need no phone clock: counted on every complete trial.
 const done=results.filter(r=>r.status==='complete'),complete=results.filter(r=>r.status==='complete'&&r.validable!==false),labels=[...new Set(results.map(r=>r.label))],matrix={},per={};
 for(const r of complete){matrix[r.label]??={};matrix[r.label][r.predicted]=(matrix[r.label][r.predicted]??0)+1;}
 for(const l of labels){const rs=complete.filter(r=>r.label===l),k=rs.filter(r=>r.correct).length;per[l]={n:rs.length,correct:k,joint:rs.filter(r=>r.jointCorrect).length,rate:rs.length?k/rs.length:null,ci:wilson(k,rs.length),planned:results.filter(r=>r.label===l).length,rateOfPlanned:results.filter(r=>r.label===l).length?k/results.filter(r=>r.label===l).length:null,
  notComplete:results.filter(r=>r.label===l&&r.status!=='complete').length,unverifiable:results.filter(r=>r.label===l&&r.status==='complete'&&r.validable===false).length};}
 const predictedAs=l=>complete.filter(r=>r.predicted===l&&STROKE_LABELS.includes(l)),precision={};
 for(const l of STROKE_LABELS){const p=predictedAs(l);if(p.length)precision[l]={n:p.length,correct:p.filter(r=>r.label===l).length};}
 return {trials:results.length,complete:complete.length,matrix,per,precision,
  swaps:complete.filter(r=>r.label==='forehand'&&r.predicted==='backhand'||r.label==='backhand'&&r.predicted==='forehand').length,
  falseTriggers:done.filter(r=>r.label==='noise').reduce((s,r)=>s+r.falseTriggers,0),
  // Game side of the non-stroke trials, scored on every complete one (no phone clock needed).
  noTrigger:{n:done.filter(r=>r.label==='noise').length,ok:done.filter(r=>r.label==='noise'&&r.noTrigger).length},
  noiseClasses:complete.filter(r=>r.label==='noise').reduce((o,r)=>{const k=STROKE_LABELS.includes(r.classification)?'stroke':r.classification;o[k]=(o[k]??0)+1;return o;},{}),
  missedServes:done.filter(r=>r.label==='serve'&&r.missedServe).length,missedSwings:done.filter(r=>r.label!=='noise'&&r.missedSwing).length,
  duplicates:complete.filter(r=>r.duplicate).length,clockMissing:results.filter(r=>r.clockMissing).length,unverifiable:results.filter(r=>r.status==='complete'&&r.validable===false).length,late:results.reduce((s,r)=>s+(r.late??0),0),
  swingRequests:done.reduce((s,r)=>s+(r.swingRequests??0),0),swingsAccepted:done.reduce((s,r)=>s+(r.swingsAccepted??0),0),
  swingsRefused:done.reduce((o,r)=>{for(const [k,v] of Object.entries(r.swingsRefused??{}))o[k]=(o[k]??0)+v;return o;},{})};
}
