// P1.6.3 lot A (0110-G, 0112-C §1 point 6, 0113-G point 3) — with « Contact tamis », the TV shows the ball, the body and
// the racket at ONE past instant T_vue = server now − D, so what the player sees meeting is what the server judges.
// Pure module (testable). The ball path comes from the server ticks; a contact decided by the server REPLACES the
// incoming path after t_c (only if the screen has not shown t_c yet — otherwise it is counted as a delivery violation and
// the jump it causes is measured: the past is never redrawn, T_vue never goes back).
// A1 (0135-C amended by 0136-G): the samples carry the full ball state (position AND velocity) and their path epoch;
// between two samples of one path the view flies the closed-form flight of ball-physics from the earlier one — the same
// source as the judge and the renderer — never a straight line through a bounce. A bounce EVENT of the server starts a
// new segment exactly at t_b and becomes a key frame (one frame shown exactly at t_b, like the impact); what cannot be
// shown is counted (bounceStats), never made up. Samples without velocity (older callers) keep the straight line.
import {flight} from './ball-physics.js';
const fin=Number.isFinite,lerp=(a,b,k)=>a+(b-a)*k;
export const VIEW_HOLD_MS=60;
export function createViewTrack({span=3000}={}){
 return {balls:[],anchors:[],poses:[],seq:null,lastT:-Infinity,violations:0,fallbacks:0,missing:{},span,surface:0,bounceKeys:[],bounceSeq:0,
  bounceStats:{presented:0,drawn:0,late:0,cancelled:0,duplicate:0,capped:0,lost:0,skipped:0,missing:0}};
}
// New training: everything (samples, keys, counters, event numbering) starts again.
export function resetViewTrack(v){for(const k of Object.keys(v))delete v[k];Object.assign(v,createViewTrack());}
const state=p=>{const o={x:p.x,y:p.y,z:p.z};if([p.vx,p.vy,p.vz].every(fin))Object.assign(o,{vx:p.vx,vy:p.vy,vz:p.vz});if(fin(p.bounces))o.bounces=p.bounces;return o;};
const trim=(a,t,span)=>{while(a.length&&a[0].t<t-span)a.shift();};
// Ball sample (game units) or a break (null: point over, new rally) at server time t; strictly increasing times.
// cappedAt (0138-G): the server's last capped tick — if it falls after the previous sample, the interval up to this one was
// only partly simulated: a hole (this sample itself is a real state).
export function pushBall(v,t,p,{epoch,cappedAt}={}){if(!fin(t))return;const last=v.balls.at(-1);if(last&&t<=last.t)return;
 v.balls.push({t,p:p?state(p):null,e:epoch,...(last&&fin(cappedAt)&&cappedAt>last.t&&cappedAt<=t?{capped:true}:{})});trim(v.balls,t,v.span);}
// One server snapshot, exactly as the page applies it (« Contact tamis »): radius of the training, contact event, bounce
// events, then the tick sample with its path epoch and capped mark.
export function ingestSnapshot(v,s,radius){const R=s.training?.contact?.radius??radius;if(fin(R))v.surface=R*40;
 if(s.contactEvent)applyContact(v,s.contactEvent);for(const e of s.bounceEvents??[])applyBounce(v,e);
 pushBall(v,s.phase==='playing'&&fin(s.ballAt)?s.ballAt:s.t,s.phase==='playing'?s.ball:null,{epoch:s.ballEpoch,cappedAt:s.ballCappedAt});}
export function pushAnchor(v,t,paddle,depth){if(!fin(t)||!fin(paddle))return;const last=v.anchors.at(-1);if(last&&t<=last.t)return;v.anchors.push({t,paddle,depth});trim(v.anchors,t,v.span);}
export function pushPose(v,t,pose){if(!fin(t))return;const last=v.poses.at(-1);if(last&&t<=last.t)return;v.poses.push({t,pose:pose??null});trim(v.poses,t,v.span);}
// Server contact event {seq, t, x, y, z}: the outgoing path starts at the ball centre at t_c.
// 0117-G: an event received BEFORE the screen reaches t_c becomes the pending impact (one frame will be shown exactly at
// t_c); received after, it is a counted violation and no impact frame is ever shown for it.
// A1: the event carries the outgoing velocities and the new path epoch; a pending bounce of the old path after t_c (a
// volley) is cancelled — never shown, counted.
export function applyContact(v,ev){
 if(!ev||ev.seq===v.seq||!fin(ev.t))return false;v.seq=ev.seq;v.accepted=(v.accepted??0)+1;
 if(ev.t<=v.lastT)v.violations++;else v.impact=ev;v.cut={t:ev.t,epoch:ev.epoch};
 const keep=(v.bounceKeys??[]).filter(k=>k.t<=ev.t);if(v.bounceStats)v.bounceStats.cancelled+=(v.bounceKeys??[]).length-keep.length;v.bounceKeys=keep;
 v.balls=v.balls.filter(b=>b.t<ev.t);v.balls.push({t:ev.t,p:state(ev),e:ev.epoch,cut:true});return true;
}
// Server bounce event {seq, epoch, t, x, y, z, vBefore, vAfter, end, capped}: numbered (duplicates and gaps counted); a
// capped one is only counted (its interval is a hole: the samples around it differ in bounces); one of the old path after
// an accepted contact is cancelled; otherwise it starts a segment at t_b (end: the path stops there) and, if the screen
// has not reached t_b yet, becomes a key frame — else it is counted late, never drawn in the past.
export function applyBounce(v,ev){
 if(!ev||!fin(ev.seq)||!fin(ev.t))return false;const st=v.bounceStats;
 if(ev.seq<=v.bounceSeq){st.duplicate++;return false;}
 if(v.bounceSeq&&ev.seq>v.bounceSeq+1)st.lost+=ev.seq-v.bounceSeq-1;v.bounceSeq=ev.seq;
 if(ev.capped){st.capped++;return false;}
 // Only the path REPLACED by the contact (an older epoch) is cancelled after t_c — never a later rally (0138-G).
 if(v.cut&&ev.t>v.cut.t&&fin(ev.epoch)&&fin(v.cut.epoch)&&ev.epoch<v.cut.epoch){st.cancelled++;return false;}
 const s={t:ev.t,p:state({x:ev.x,y:ev.y,z:ev.z,...(ev.end?ev.vBefore:ev.vAfter),bounces:ev.bounces}),e:ev.epoch,bounce:true,...(ev.end?{end:true}:{})};
 const i=v.balls.findIndex(b=>b.t>=ev.t);if(i<0)v.balls.push(s);else v.balls.splice(i,v.balls[i].t===ev.t?1:0,s);
 if(ev.t<=v.lastT)st.late++;else{v.bounceKeys.push({seq:ev.seq,t:ev.t,ev});v.bounceKeys.sort((a,b)=>a.t-b.t);}
 return true;
}
function around(list,T){let a=null,b=null;for(const s of list){if(s.t<=T)a=s;else{b=s;break;}}return {a,b};}
export function ballAt(v,T){const {a,b}=around(v.balls,T);if(!a?.p)return null;if(a.end)return T===a.t?{x:a.p.x,y:a.p.y,z:a.p.z}:null;
 if(!fin(a.p.vx)){if(b?.p)return lerpP(a.p,b.p,(T-a.t)/(b.t-a.t));return T-a.t<=VIEW_HOLD_MS?{x:a.p.x,y:a.p.y,z:a.p.z}:null;}
 // Flown from `a` only: valid until the next sample when that one starts the path of an accepted contact (cut); never
 // across a capped interval, another path without contact (0138-G), nor a bounce of the same path the view has no event
 // for (bounces differ without a bounce sample).
 // 0140-G: the sample itself is a known state — at ITS exact instant it is shown even right before a hole; nothing after.
 const here=()=>T===a.t?{x:a.p.x,y:a.p.y,z:a.p.z}:null;
 if(b&&b.capped)return here();
 if(b?.p&&(b.e!==a.e&&!b.cut||b.e===a.e&&!b.bounce&&fin(a.p.bounces)&&fin(b.p.bounces)&&b.p.bounces!==a.p.bounces))return here();
 if(!b?.p&&T-a.t>VIEW_HOLD_MS)return null;
 const f=flight(a.p,(T-a.t)/1000);return v.surface>0&&f.z<v.surface-1e-6?null:{x:f.x,y:f.y,z:f.z};}
const lerpP=(a,b,k)=>({x:lerp(a.x,b.x,k),y:lerp(a.y,b.y,k),z:lerp(a.z,b.z,k)});
export function anchorAt(v,T){const {a,b}=around(v.anchors,T);if(!a)return null;if(!b)return T-a.t<=VIEW_HOLD_MS*2?{paddle:a.paddle,depth:a.depth}:null;const k=(T-a.t)/(b.t-a.t);return {paddle:lerp(a.paddle,b.paddle,k),depth:fin(a.depth)&&fin(b.depth)?lerp(a.depth,b.depth,k):a.depth};}
// Landmarks interpolated joint by joint between the two camera frames around T (only joints present in both).
export function poseAt(v,T){const {a,b}=around(v.poses,T);if(!a?.pose)return null;if(!b?.pose)return T-a.t<=VIEW_HOLD_MS?a.pose:null;const k=(T-a.t)/(b.t-a.t),out={};
 for(const [j,p] of Object.entries(a.pose)){const q=b.pose[j];out[j]=q&&[p.x,p.y,q.x,q.y].every(fin)?{...p,x:lerp(p.x,q.x,k),y:lerp(p.y,q.y,k),...(fin(p.z)&&fin(q.z)?{z:lerp(p.z,q.z,k)}:{}),visibility:Math.min(p.visibility??1,q.visibility??1)}:p;}
 return out;}
// One displayed frame: T_vue never goes back; the ball shown and the distance from the previous frame (the per-frame
// displacement is compared by the caller to the authoritative trajectory, not to a raw threshold).
// When the display time crosses a pending impact, THIS frame is taken exactly at t_c (everything at the same instant);
// the next frame resumes at now − D. The caller clears v.impact once the frame is really drawn (or counts it as missing).
// A1: a bounce key frame crossed by the display time is shown the same way, exactly at t_b. An impact already promised
// has priority (0136-G §3): a bounce due in the same frame BEFORE it is counted « skipped », never shown afterwards (the
// past is not replayed and no delay is added); one after it stays pending for the next frame.
export function presentAt(v,now,D){
 const desired=Math.max(now-D,v.lastT),ev=v.impact,hit=ev&&v.lastT<ev.t&&ev.t<=desired,st=v.bounceStats;
 if(ev&&!hit&&ev.t<=v.lastT){v.impact=null;v.impactMissed=(v.impactMissed??0)+1;}
 let key=null;const keys=v.bounceKeys??[];
 for(const k of keys.filter(k=>k.t<=v.lastT)){keys.splice(keys.indexOf(k),1);st.late++;}
 const due=keys.filter(k=>k.t<=desired);
 if(hit){for(const k of due.filter(k=>k.t<ev.t)){keys.splice(keys.indexOf(k),1);st.skipped++;}}
 else if(due.length){key=due[0];keys.splice(keys.indexOf(key),1);}
 const T=hit?ev.t:key?key.t:desired,ball=ballAt(v,T);v.lastT=T;
 if(key){if(ball)st.presented++;else st.missing++;}
 return {T,ball,anchor:anchorAt(v,T),pose:poseAt(v,T),impact:hit?ev:null,bounce:key&&ball?key.ev:null};}
