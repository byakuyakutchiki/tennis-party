// B1b.3 — opt-in memory-only passive transport. Never authorizes a stroke.
import {randomBytes} from 'node:crypto';
import {enableReturnObservation} from './return-observation.mjs';
import {evaluateObservedReturn} from './return-observation-eval.mjs';
import {courtPoint} from './public/court3d.js';
import {roomLine,roomFresh} from './public/room-rules.js';
import {validFeatures} from './public/stroke-features.js';
const fin=Number.isFinite,WINDOW=2500,MAX=128,MAX_REQ=32,MAX_FEATURES=32;
const validId=s=>typeof s==='string'&&/^[0-9a-f]{16}$/.test(s);
const vec=(v,n,lim)=>Array.isArray(v)&&v.length===n&&v.every(x=>fin(x)&&Math.abs(x)<=lim);
const fresh=(t,now)=>fin(t)&&t>=now-WINDOW&&t<=now+5;
const uncertainty=u=>fin(u)&&u>=0&&u<=40;
const clock=d=>d&&fin(d.offset)&&fin(d.rtt)&&d.rtt>=0&&d.rtt<=80?d:null;
const same=(a,b)=>a&&b&&['sessionId','matchId','gripId','slot'].every(k=>a[k]===b[k]);
const equalVec=(a,b,sign=1)=>a.length===b.length&&a.every((x,i)=>x===sign*b[i]);
function equalSample(name,a,b){
 if(name==='anchor')return equalVec(a.a,b.a);
 if(a.uncertainty!==b.uncertainty||a.timed!==b.timed)return false;
 if(name==='arm')return a.source===b.source&&equalVec(a.wrist,b.wrist)&&equalVec(a.elbow,b.elbow);
 // q and -q represent the same orientation.
 return equalVec(a.q,b.q)||equalVec(a.q,b.q,-1);
}
const equalFeatures=(a,b)=>['startAt','peakAt','throughAt','uncertainty','peakAccel','peakRotation','partial','cut'].every(k=>a[k]===b[k]);
const duration=(end,start)=>fin(end)&&fin(start)?Math.round((end-start)*1000)/1000:null;
export function createIntentTransport(g,{eligible=()=>true}={}){
 let epoch,scope=null,grip=null,bodyKey=null,hand=null,history,requests,observer,scheduled=false,closed=false;
 const pending=[],earlyTally=()=>({measured:0,unknown:0,candidates:{lob:0,drive:0,smash:0},reasons:{}}),tally3=()=>({lob:0,drive:0,smash:0,unknown:0}),warm=l=>stats.warmup[l]??={n:0,b1a:tally3(),position:tally3(),face:tally3()},stats={warmup:{},early:{position:earlyTally(),face:earlyTally()},returns:0,unlinked:0,known:0,captureBacked:0,unknown:0,dropped:0,conflicts:{arm:0,racket:0,anchor:0,features:0},reasons:{},last:null};
 // Seal evidence immediately after launch, BEFORE later packets (even at equal clocks).
 function collect(){
  if(!observer)return;
  const {events,dropped}=observer.drain();
  stats.dropped+=dropped;stats.returns+=dropped;stats.unknown+=dropped;
  for(const e of events){
   stats.returns++;
   const req=e.ticket&&requests.get(e.ticket.requestId);
   if(pending.length>=MAX_REQ){stats.dropped++;stats.unknown++;continue;}
   if(!req||!same(req.ticket,scope)||!same(e.ticket,scope)){pending.push({e,label:g.training?.warmup??null});continue;}
   const f=req.features.findLast(x=>x.received<=e.at&&x.throughAt<=e.at);
   const sealed={...history,arm:history.arm.slice(),racket:history.racket.slice(),anchor:history.anchor.slice()};
   pending.push({e,sealed,f,label:g.training?.warmup??null});
  }
 }
 function flush(){
  collect();
  for(const {e,sealed,f,label} of pending.splice(0)){
   if(!sealed){if(label){const w=warm(label);w.n++;w.b1a.unknown++;w.position.unknown++;w.face.unknown++;}stats.unlinked++;stats.unknown++;stats.last={kind:e.kind,intent:null,reason:'unlinked_return',featureStage:'missing',featureSpanMs:null,peakSpanMs:null,quality:null};continue;}
   let r;try{r=f?.lost?{intent:null,reason:'conflicting_features_at_decision',quality:null}:evaluateObservedReturn(e,sealed,f);}catch{r={intent:null,reason:'observer_error',quality:null};}
   if(r.intent){stats.known++;if(r.quality?.status==='bracketed'&&r.quality.last!==null)stats.captureBacked++;}
   else stats.unknown++;
   stats.reasons[r.reason]=(stats.reasons[r.reason]??0)+1;
   // 0172-C : comptage passif des deux indices précoces, à côté de B1a (hypothèses non validées, aucun effet sur le jeu).
   for(const k of ['position','face']){const x=r.early?.[k],t=stats.early[k];if(!x)continue;if(x.candidate){t.measured++;t.candidates[x.candidate]++;}else{t.unknown++;t.reasons[x.reason]=(t.reasons[x.reason]??0)+1;}}
   // Aggregate and timing-only summary. No request/identity/raw camera/quaternion data.
   // Échauffement (0174-C) : le coup DEMANDÉ par le coach sert d'étiquette ; chaque méthode est comptée sous cette étiquette.
   if(label){const w=warm(label);w.n++;w.b1a[r.intent??'unknown']++;
    for(const k of ['position','face'])w[k][r.early?.[k]?.candidate??'unknown']++;}
   stats.last={kind:e.kind,intent:r.intent,reason:r.reason,early:r.early??null,
    featureStage:!f?'missing':f.lost?'conflict':f.partial?'partial':f.provisional?'provisional':'final',
    featureSpanMs:duration(f?.throughAt,f?.startAt),peakSpanMs:duration(f?.peakAt,f?.startAt),quality:r.quality?{
    status:r.quality.status,bracketMs:r.quality.bracketMs,exactPeak:r.quality.exactPeak,lastAgeMs:r.quality.lastAgeMs,lastReceiveAgeMs:r.quality.lastReceiveAgeMs}:null};
  }
 }
 function reset(){
  if(observer){collect();observer.disable();observer=null;}
  epoch=randomBytes(8).toString('hex');scope=null;grip=null;bodyKey=null;hand=null;history=null;requests=new Map();
 }
 reset();
 function active(i){
  if(closed)return false;
  if(!eligible(i)){if(scope||observer)reset();return false;}
  if(!observer)observer=enableReturnObservation(g);
  return true;
 }
 function matches(d,i,serial){
  return active(i)&&d?.intentEpoch===epoch&&scope?.slot===i&&scope.sessionId===String(serial);
 }
 function trim(now){
  if(!history)return;
  for(const name of ['arm','racket','anchor']){
   const a=history[name];while(a.length&&(a[0].t<now-WINDOW||a.length>MAX))a.shift();
  }
  for(const [id,r] of requests){if(r.ticket.arrival<now-WINDOW)requests.delete(id);}
  while(requests.size>MAX_REQ)requests.delete(requests.keys().next().value);
 }
 function push(name,s,now){
  const a=history[name],last=a.at(-1);
  // Never interpolate across invalid or reordered evidence.
  if(!fresh(s.t,now)||last&&s.t<last.t){history[name]=[{t:now,received:now,lost:true}];return;}
  if(last&&s.t===last.t){
   // Exact duplicate: retain first reception. Contradiction: sticky loss,
   // independent of arrival order. Never let a third copy heal the conflict.
   if(last.lost)return;
   if(s.lost||!equalSample(name,last,s)){
    if(!s.lost)stats.conflicts[name]++;
    a[a.length-1]={t:s.t,received:now,lost:true};
   }
   return;
  }
  a.push(s);trim(now);
 }
 function loss(name,now){push(name,{t:now,received:now,lost:true},now);}
 function anchor(now){
  const i=g.aiSlot===0?1:0;if(!active(i)||!scope)return;
  if(!roomFresh(g,now)){loss('anchor',now);return;}
  const a=courtPoint(roomLine(g,scope.slot),g.paddles[scope.slot]);
  push('anchor',{t:now,received:now,a:[a[0],0,a[2]]},now);
 }
 function pose(d,i,serial,now,q){
  if(!active(i)||d.intentEpoch!==epoch)return;
  const k=d.grip;
  if(!Number.isSafeInteger(k)||k<0||!q){if(scope)loss('racket',now);return;}
  if(scope&&(scope.slot!==i||scope.sessionId!==String(serial)))return;
  if(grip!==null&&k<grip)return;
  if(!scope||k!==grip){
   reset();observer=enableReturnObservation(g);grip=k;scope={sessionId:String(serial),matchId:epoch,gripId:epoch+':'+k,slot:i};
   history={...scope,arm:[],racket:[],anchor:[]};
  }
  const c=clock(d.clock),t=c&&fin(d.intentAt)?d.intentAt+c.offset:null;
  if(!vec(q,4,1.1)||!fresh(t,now)){loss('racket',now);return;}
  push('racket',{t,received:now,q:[...q],timed:true,uncertainty:c.rtt/2},now);
  anchor(now);
 }
 function body(d,now){
  if(!scope||!active(scope.slot)||d.intentEpoch!==epoch)return;
  if(d.lost){reset();return;}
  if(!validId(d.intentBodyKey)){loss('arm',now);return;}
  if(bodyKey!==null&&(bodyKey!==d.intentBodyKey||hand!==d.hand)){reset();return;}
  bodyKey=d.intentBodyKey;hand=d.hand;
  if(!Array.isArray(d.intentArm)||d.intentArm.length>6){loss('arm',now);anchor(now);return;}
  for(const s of d.intentArm){
   if(!s||!fresh(s.t,now)){loss('arm',now);continue;}
   if(s.lost===true||s.source!=='capture'||!uncertainty(s.uncertainty)||!vec(s.wrist,3,4)||!vec(s.elbow,3,4)){
    push('arm',{t:s.t,received:now,lost:true},now);continue;
   }
   push('arm',{t:s.t,received:now,source:'capture',timed:true,uncertainty:s.uncertainty,wrist:[...s.wrist],elbow:[...s.elbow]},now);
  }
  anchor(now);
 }
 function ingest(d,i,serial,now,raw=d.features,id=d.requestId){
  if(!matches(d,i,serial)||d.intentGrip!==grip||!validId(id)||d.intentTimed!==true)return;
  const req=requests.get(id);if(!req||!same(req.ticket,scope))return;
  const f=validFeatures(raw),c=clock(d.clock);
  if(!f||!c)return;
  // validFeatures rounds for the old display/trace. Keep the validated
  // raw event time here: G1 and its first sample can be the EXACT same time.
  const startAt=raw.start+c.offset,throughAt=raw.end+c.offset,peakAt=raw.peak==null?null:raw.peak+c.offset;
  if(!fresh(startAt,now)||!fresh(throughAt,now)||throughAt<startAt||throughAt>now+5||raw.end-raw.start>1200||
     peakAt!==null&&(!fin(peakAt)||peakAt<startAt||peakAt>throughAt))return;
  const previous=req.features.at(-1);
  if(previous&&(throughAt<previous.throughAt||now<previous.received))return;
  const next={...req.ticket,startAt,peakAt,throughAt,received:now,uncertainty:c.rtt/2,
   peakAccel:f.peakAccel,peakRotation:f.peakRotation,partial:f.partial,cut:f.cut,provisional:raw.provisional===true};
  if(previous&&throughAt===previous.throughAt){
   if(previous.lost)return;
   if(!equalFeatures(previous,next)){
    stats.conflicts.features++;
    req.features[req.features.length-1]={...next,lost:true};
   }else if(previous.provisional&&!next.provisional)req.features[req.features.length-1]=next;
   return;
  }
  if(req.features.length>=MAX_FEATURES)req.features.shift();
  req.features.push(next);
 }
 function ticket(d,i,serial,now,detect){
  if(!matches(d,i,serial)||d.intentGrip!==grip||!validId(d.requestId)||d.intentDetectTimed!==true||!clock(d.clock)||!fresh(detect,now)||detect>now)return null;
  trim(now);if(requests.has(d.requestId))return null;
  const t={...scope,requestId:d.requestId,passSeq:g.strokeSeq,detectAt:detect,arrival:now};
  requests.set(t.requestId,{ticket:t,features:[]});trim(now);
  ingest(d,i,serial,now,d.intentFeatures,d.requestId);
  anchor(now);return t;
 }
 function schedule(){
  if(closed)return;collect();if(scheduled||!pending.length)return;scheduled=true;
  setImmediate(()=>{scheduled=false;if(!closed)try{flush();}catch{stats.dropped++;reset();}});
 }
 return {meta(){const i=g.aiSlot===0?1:0;return {enabled:active(i),epoch};},reset,pose,body,anchor,ticket,ingest,schedule,
  invalidate(d,i,serial){if(matches(d,i,serial)&&d.intentGrip===grip)reset();},
  stats(){flush();return structuredClone(stats);},
  close(){flush();closed=true;observer?.disable();observer=null;history=null;requests.clear();}
 };
}
