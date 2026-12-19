// P1.6.3 lot A (0110-G, 0112-C §1 point 6, 0113-G point 3) — with « Contact tamis », the TV shows the ball, the body and
// the racket at ONE past instant T_vue = server now − D, so what the player sees meeting is what the server judges.
// Pure module (testable). The ball path comes from the server ticks; a contact decided by the server REPLACES the
// incoming path after t_c (only if the screen has not shown t_c yet — otherwise it is counted as a delivery violation and
// the jump it causes is measured: the past is never redrawn, T_vue never goes back).
const fin=Number.isFinite,lerp=(a,b,k)=>a+(b-a)*k;
export const VIEW_HOLD_MS=60;
export function createViewTrack({span=3000}={}){
 return {balls:[],anchors:[],poses:[],seq:null,lastT:-Infinity,violations:0,fallbacks:0,missing:{},span};
}
const trim=(a,t,span)=>{while(a.length&&a[0].t<t-span)a.shift();};
// Ball sample (game units) or a break (null: point over, new rally) at server time t; strictly increasing times.
export function pushBall(v,t,p){if(!fin(t))return;const last=v.balls.at(-1);if(last&&t<=last.t)return;v.balls.push({t,p:p?{x:p.x,y:p.y,z:p.z}:null});trim(v.balls,t,v.span);}
export function pushAnchor(v,t,paddle,depth){if(!fin(t)||!fin(paddle))return;const last=v.anchors.at(-1);if(last&&t<=last.t)return;v.anchors.push({t,paddle,depth});trim(v.anchors,t,v.span);}
export function pushPose(v,t,pose){if(!fin(t))return;const last=v.poses.at(-1);if(last&&t<=last.t)return;v.poses.push({t,pose:pose??null});trim(v.poses,t,v.span);}
// Server contact event {seq, t, x, y, z}: the outgoing path starts at the ball centre at t_c.
// 0117-G: an event received BEFORE the screen reaches t_c becomes the pending impact (one frame will be shown exactly at
// t_c); received after, it is a counted violation and no impact frame is ever shown for it.
export function applyContact(v,ev){
 if(!ev||ev.seq===v.seq||!fin(ev.t))return false;v.seq=ev.seq;v.accepted=(v.accepted??0)+1;
 if(ev.t<=v.lastT)v.violations++;else v.impact=ev;
 v.balls=v.balls.filter(b=>b.t<ev.t);v.balls.push({t:ev.t,p:{x:ev.x,y:ev.y,z:ev.z}});return true;
}
function around(list,T){let a=null,b=null;for(const s of list){if(s.t<=T)a=s;else{b=s;break;}}return {a,b};}
export function ballAt(v,T){const {a,b}=around(v.balls,T);if(!a?.p)return null;if(b?.p)return lerpP(a.p,b.p,(T-a.t)/(b.t-a.t));return T-a.t<=VIEW_HOLD_MS?{...a.p}:null;}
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
export function presentAt(v,now,D){
 const desired=Math.max(now-D,v.lastT),ev=v.impact,hit=ev&&v.lastT<ev.t&&ev.t<=desired,T=hit?ev.t:desired;
 if(ev&&!hit&&ev.t<=v.lastT){v.impact=null;v.impactMissed=(v.impactMissed??0)+1;}
 const ball=ballAt(v,T);v.lastT=T;return {T,ball,anchor:anchorAt(v,T),pose:poseAt(v,T),impact:hit?ev:null};}
