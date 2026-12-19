// 0103-G / A0: timeline of the three sources, in MEMORY ONLY (no file, no REC, nothing sent). Diagnostic: it never
// changes the game. All times are on the server clock unless named otherwise. RTT/2 is only a bound on the clock
// error, never a latency; requestAnimationFrame is not a photon measurement.
const fin=Number.isFinite;
// 0107-G: CONSERVATIVE quantile (nearest rank, upper: the ceil(p·n)-th smallest value), so a rare long delay is not
// hidden by a small sample: [30, 500] → p95 = 500. Meant as a safety budget, always shown with n and max.
export function quantile(a,p){if(!a.length)return null;const s=[...a].sort((x,y)=>x-y);return s[Math.min(s.length-1,Math.max(0,Math.ceil(p*s.length)-1))];}
// Valid values, unknown ones (not measurable) and NEGATIVE ones (incoherent clocks, never a latency) share ONE window
// of the last `max` entries, so their counts have the same denominator. clear() starts a new measurement period.
export function createStats({max=3000}={}){
 const rings={};
 return {
  add(k,v){const r=(rings[k]??=[]);r.push(!fin(v)?'unknown':v<0?'negative':v);if(r.length>max)r.shift();},
  unknown(k){this.add(k,NaN);},
  summary(k){const r=rings[k]??[],a=r.filter(fin);return {n:a.length,unknown:r.filter(x=>x==='unknown').length,negative:r.filter(x=>x==='negative').length,
   ...(a.length?{p50:quantile(a,.5),p95:quantile(a,.95),max:Math.max(...a)}:{})};},
  clear(){for(const k in rings)delete rings[k];}};
}
// Presentation budgets compared by A0 (ms). 150 is a limit to test, not a goal (0105-G).
export const BUDGETS=[0,33,66,100,150];
// For each budget D, per sampled frame: what the screen would have if it showed t − D. classify(t) returns
// 'observed' or the name of the missing piece (counted apart). Client side only: it says nothing about when the
// SERVER would have the same samples (0107-G).
export const observedProvenance=p=>p==='exact'||p==='interpolated';
export function createCoverage(budgets=BUDGETS){
 let rows={};const reset=()=>{rows=Object.fromEntries(budgets.map(d=>[d,{frames:0,observed:0,missing:{}}]));};reset();
 return {
  frame(t,classify){if(!fin(t))return;for(const d of budgets){const r=rows[d],c=classify(t-d);r.frames++;if(c==='observed')r.observed++;else r.missing[c]=(r.missing[c]??0)+1;}},
  summary:()=>budgets.map(d=>({budget:d,...rows[d],missing:{...rows[d].missing}})),
  clear:reset,frames:()=>rows[budgets[0]].frames};
}
// Monotonic check of one source: a timestamp not after the previous one is counted, not used.
export function createMonotonic(){let last=-Infinity,bad=0;return {check(t){if(!fin(t))return false;if(t<=last){bad++;return false;}last=t;return true;},bad:()=>bad,reset(){last=-Infinity;bad=0;}};}
const ms=v=>fin(v)?Math.round(v)+'':'—';
export function statText(s){const extra=(s.unknown?', inconnus '+s.unknown:'')+(s.negative?', négatifs (horloge incohérente) '+s.negative:'');
 return s.n?ms(s.p50)+' / '+ms(s.p95)+' / '+ms(s.max)+' ms (n '+s.n+extra+')':'non mesuré'+(extra?' ('+extra.slice(2)+')':'');}
export function coverageText(rows){
 return rows.map(r=>r.budget+' ms : '+(r.frames?r.observed+'/'+r.frames+' ('+Math.round(100*r.observed/r.frames)+' %)'+(Object.keys(r.missing).length?' — manque '+Object.entries(r.missing).map(([k,v])=>k+' '+v).join(', '):''):'—')).join(' · ');
}
