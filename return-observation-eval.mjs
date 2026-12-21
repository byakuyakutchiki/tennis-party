import {inferReturnIntent} from './public/return-intent.js';
import {armCaptureQuality} from './return-observation.mjs';
import {positionEvidence,faceEvidence,classifyPosition,classifyFace} from './public/intent-early.js';

const fin=Number.isFinite;
// Evaluate only after the old physics has already launched the ball. A caller
// can pass a history received later, but the decision cutoff is immutable.
// No result from here is sent back to engine.mjs.
export function evaluateObservedReturn(event,history,features){
 const t=event?.ticket;
 if(!t||!fin(event.at)||event.passSeq!==t.passSeq||event.acceptedSeq!==event.passSeq+1)
  return {intent:null,reason:'unlinked_return',quality:null};
 const decision={...t,at:event.at,kind:'return'};
 const result=inferReturnIntent({ticket:t,decision,features,history,ball:event.incoming});
 const same=history&&['sessionId','matchId','gripId','slot'].every(k=>history[k]===t[k])&&
   features&&['sessionId','matchId','gripId','slot','requestId','passSeq'].every(k=>features[k]===t[k]);
 const quality=same&&fin(features.received)&&features.received<=event.at&&fin(features.throughAt)&&features.throughAt<=event.at?
  armCaptureQuality(history.arm,features.peakAt,event.at):null;
 return {...result,quality,early:earlyEvidence({ticket:t,decision,history,ball:event.incoming})};
}
// 0172-C (Claude) : les deux indices disponibles à l'instant même de la décision, journalisés À CÔTÉ de B1a, jamais utilisés.
// Résumé scalaire arrondi seulement (pas de trajectoire, pas de quaternion, pas d'identité) ; une erreur reste locale.
const r2=v=>Math.round(v*100)/100;
export function earlyEvidence(input){
 try{const p=positionEvidence(input),f=faceEvidence(input);
  return {position:p.metrics?{reason:p.reason,candidate:classifyPosition(p.metrics),headHeight:r2(p.metrics.headHeight),headMinusBall:r2(p.metrics.headMinusBall),ageMs:Math.round(p.metrics.cameraAgeMs)}:{reason:p.reason,candidate:null},
   face:f.metrics?{reason:f.reason,candidate:classifyFace(f.metrics),faceDeg:Math.round(f.metrics.faceDeg),ageMs:Math.round(f.metrics.phoneAgeMs)}:{reason:f.reason,candidate:null}};}
 catch{return {position:{reason:'early_error',candidate:null},face:{reason:'early_error',candidate:null}};}
}
