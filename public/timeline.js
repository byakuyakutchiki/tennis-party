// 0103-G / A0: timeline of the three sources, in MEMORY ONLY (no file, no REC, nothing sent). Diagnostic: it never
// changes the game. All times are on the server clock unless named otherwise. RTT/2 is only a bound on the clock
// error, never a latency; requestAnimationFrame is not a photon measurement.
const fin=Number.isFinite;
export function createStats({max=300}={}){
 const vals={},unknown={};
 const quant=(a,p)=>{const s=[...a].sort((x,y)=>x-y);return s[Math.min(s.length-1,Math.floor((s.length-1)*p))];};
 return {
  // A non-finite value is counted as UNKNOWN, never dropped silently.
  add(k,v){if(!fin(v)){unknown[k]=(unknown[k]??0)+1;return;}(vals[k]??=[]).push(v);if(vals[k].length>max)vals[k].shift();},
  unknown(k){unknown[k]=(unknown[k]??0)+1;},
  summary(k){const a=vals[k]??[];return {n:a.length,unknown:unknown[k]??0,...(a.length?{p50:quant(a,.5),p95:quant(a,.95),max:Math.max(...a)}:{})};},
  clear(){for(const k in vals)delete vals[k];for(const k in unknown)delete unknown[k];}};
}
// Presentation budgets compared by A0 (ms). 150 is a limit to test, not a goal (0105-G).
export const BUDGETS=[0,33,66,100,150];
// Would the racket be OBSERVED (camera arm and dated phone orientation, exact or interpolated, clock known) if the
// screen showed time t − D? Counted per rendered frame, for each budget D. armAt/racketAt return {provenance} or null.
export const observedProvenance=p=>p==='exact'||p==='interpolated';
export function createCoverage(budgets=BUDGETS){
 const n={},ok={};let frames=0;
 return {
  frame(t,observedAt){if(!fin(t))return;frames++;for(const d of budgets){n[d]=(n[d]??0)+1;if(observedAt(t-d))ok[d]=(ok[d]??0)+1;}},
  summary:()=>budgets.map(d=>({budget:d,frames:n[d]??0,observed:n[d]?(ok[d]??0)/n[d]:null})),
  clear(){frames=0;for(const k in n)delete n[k];for(const k in ok)delete ok[k];},frames:()=>frames};
}
// Monotonic check of one source: a timestamp not after the previous one is counted, not used.
export function createMonotonic(){let last=-Infinity,bad=0;return {check(t){if(!fin(t))return false;if(t<=last){bad++;return false;}last=t;return true;},bad:()=>bad,reset(){last=-Infinity;}};}
const ms=v=>fin(v)?Math.round(v)+'':'—';
export function statText(s){return s.n?ms(s.p50)+' / '+ms(s.p95)+' / '+ms(s.max)+' ms (n '+s.n+(s.unknown?', inconnus '+s.unknown:'')+')':'non mesuré'+(s.unknown?' (inconnus '+s.unknown+')':'');}
