import {inferReturnIntent} from './public/return-intent.js';
import {armCaptureQuality} from './return-observation.mjs';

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
 return {...result,quality};
}
