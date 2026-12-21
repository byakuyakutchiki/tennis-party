// B1b.1 — opt-in, server-side observation of the unchanged room engine.
// Disabled by default; no browser endpoint, storage, camera permission or new
// hit rule. The future transport will supply trusted scope and raw timestamps.
const observers=new WeakMap(), MAX_EVENTS=32;
const fin=Number.isFinite, key=s=>typeof s==='string'&&s.length>0&&s.length<=128;

// The observer is not stored in g and never enters snapshot(g).
// Only a detached synthetic bench currently enables it.
export function enableReturnObservation(g){
 const state={events:[],held:new WeakMap(),dropped:0};
 observers.set(g,state);
 return Object.freeze({
  drain(){
   const out={events:state.events.splice(0),dropped:state.dropped};
   state.dropped=0;return out;
  },
  disable(){if(observers.get(g)===state)observers.delete(g);state.events.length=0;state.dropped=0;state.held=new WeakMap();},
 });
}
function humanRoom(g,i){
 return g.placement==='room'&&g.mode==='solo'&&g.aiSlot===1-i&&!g.training?.contact;
}
function scopedTicket(g,i,now,t){
 if(!t||t.slot!==i||t.passSeq!==g.strokeSeq||!['sessionId','matchId','gripId','requestId'].every(k=>key(t[k]))||
    !fin(t.detectAt)||!fin(t.arrival)||t.detectAt>now||t.arrival>now||t.detectAt>t.arrival+40)return null;
 return {sessionId:t.sessionId,matchId:t.matchId,gripId:t.gripId,requestId:t.requestId,
  slot:i,passSeq:t.passSeq,detectAt:t.detectAt,arrival:t.arrival};
}
// Store the same immutable ticket against the actual held-object identity,
// outside the engine state. A discarded or reset held object cannot be reused.
export function observeHeld(g,i,now,h,ticket){
 const s=observers.get(g);if(!s||!humanRoom(g,i))return;
 s.held.set(h,scopedTicket(g,i,now,ticket));
}
// Called immediately BEFORE the existing launch. No classification or callback
// on the critical path. Only scalar copies when explicitly opted in.
export function beforeObservedReturn(g,i,now,aim,power,ticket,held=null){
 const s=observers.get(g);if(!s||!humanRoom(g,i))return null;
 const t=held?s.held.get(held):scopedTicket(g,i,now,ticket);
 const b=g.ball;
 return {slot:i,kind:held?'held':'direct',at:now,passSeq:g.strokeSeq,
  ticket:t&&t.passSeq===g.strokeSeq?{...t}:null,
  incoming:{x:b.x,y:b.y,z:b.z,vx:b.vx,vy:b.vy,vz:b.vz,bounces:b.bounces,hitter:b.hitter},
  aim,power};
}
// Called only AFTER the unchanged launch/acceptedStroke. Not a source of
// authority, no callbacks, no access to the game from the consumer.
export function afterObservedReturn(g,e){
 if(!e)return;const s=observers.get(g);if(!s)return;
 const b=g.ball;
 s.events.push({...e,acceptedSeq:g.strokeSeq,outgoing:{x:b.x,y:b.y,z:b.z,vx:b.vx,vy:b.vy,vz:b.vz,bounces:b.bounces,hitter:b.hitter}});
 if(s.events.length>MAX_EVENTS){s.events.shift();s.dropped++;}
}

// Camera-only quality: report REAL capture timestamps and their reception,
// never timestamps of interpolated racket geometry. Capture provenance must
// be supplied by the future transport; inference-time fallbacks are not frames.
// Each pair is descriptive, not a certificate that a reversal was observed.
const validFrame=s=>s.lost!==true&&s.source==='capture'&&s.timed===true&&fin(s.uncertainty)&&s.uncertainty>=0&&s.uncertainty<=40&&
 ['wrist','elbow'].every(k=>Array.isArray(s[k])&&s[k].length===3&&s[k].every(fin));
const frame=s=>s?{t:s.t,received:s.received,uncertainty:s.uncertainty}:null;
export function armCaptureQuality(list,peakAt,decisionAt){
 const empty=status=>({status,before:null,atOrAfter:null,bracketMs:null,exactPeak:false,last:null,lastAgeMs:null,lastReceiveAgeMs:null});
 if(!Array.isArray(list)||list.length>256||!fin(peakAt)||!fin(decisionAt)||peakAt>decisionAt)return empty('invalid');
 const known=[];
 for(const s of list){
  if(s&&fin(s.received)&&s.received>decisionAt)continue;
  if(!s||!fin(s.t)||!fin(s.received)||s.t>s.received+40)return empty('invalid');
  if(s.t<=decisionAt)known.push(s);
 }
 if(known.some((s,i)=>i>0&&s.t<=known[i-1].t))return empty('invalid');
 const last=known.at(-1),usable=last&&validFrame(last)?last:null;
 const ages=usable?{last:frame(usable),lastAgeMs:decisionAt-usable.t,lastReceiveAgeMs:decisionAt-usable.received}:{};
 // Strictly earlier sample required, even when peak lies on a frame:
 // report the preceding interval rather than an artificial zero ms gap.
 const before=known.findLast(s=>s.t<peakAt),after=known.find(s=>s.t>=peakAt);
 if(!before||!after||!validFrame(before)||!validFrame(after))return {...empty('unbracketed_or_lost'),...ages};
 const bracketMs=after.t-before.t;
 return {status:'bracketed',before:frame(before),atOrAfter:frame(after),bracketMs,exactPeak:after.t===peakAt,
  last:null,lastAgeMs:null,lastReceiveAgeMs:null,...ages};
}
