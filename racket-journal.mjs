// P2.0 (Claude, 0175-C — « raquette emblématique ») : journal PASSIF des rapports de pic de la raquette (public/racket-peak.js).
// Il n'agit sur rien : ni la balle, ni le score, ni le moment de la frappe. Il répond à la question de P2.1 : au VRAI pic du geste,
// où était la balle (dans la fenêtre ?) et combien de temps après le départ réel de la balle ce pic arrive-t-il ?
// Mémoire bornée, rien sur disque, aucun identifiant dans le bilan.
import {strikeWindow} from './public/strike-window.js';
export const RACKET_CLASS=Object.freeze({yawMin:60,vertical:1.5});
const fin=Number.isFinite,validRid=r=>typeof r==='string'&&/^[0-9a-f]{16}$/.test(r),RING_MS=2000,MAX=64;
// Coup droit d'un droitier : rotation anti-horaire vue de haut, écran vers le mouvement ; revers : l'inverse (mesures du 21/12).
export function sideOf(r,hand='right'){const y=hand==='left'?-r.yawDeg:r.yawDeg;if(Math.abs(y)<RACKET_CLASS.yawMin)return 'indécis';return r.screen>0&&y>0?'coup droit':r.screen<0&&y<0?'revers':'incohérent';}
export const pathOf=r=>r.vUp>RACKET_CLASS.vertical?'monte':r.vUp<-RACKET_CLASS.vertical?'descend':'à plat';
export function validReport(r){
 return !!r&&validRid(r.requestId)&&Number.isSafeInteger(r.seq)&&r.seq>=1&&r.seq<=50&&['peak','timeout'].includes(r.reason)&&
  [r.armedAt,r.peakAt,r.confirmedAt,r.rotDeg,r.yawDeg,r.vUp,r.vH,r.headSpeed].every(fin)&&[1,-1].includes(r.screen)&&
  r.armedAt<=r.peakAt&&r.peakAt<=r.confirmedAt&&r.confirmedAt-r.armedAt<=2000&&r.rotDeg>=0&&r.rotDeg<5000&&r.headSpeed>=0&&r.headSpeed<100;
}
const count=(a,f)=>a.reduce((o,x)=>{const k=f(x);o[k]=(o[k]??0)+1;return o;},{});
const median=a=>{const v=a.filter(fin).sort((x,y)=>x-y);return v.length?Math.round(v[Math.floor(v.length/2)]):null;};
export function createRacketJournal(){
 const ring=[],swings=new Map(),finals=new Map(),counters={reports:0,invalid:0,unlinked:0};
 const keep=(m,k,v)=>{m.delete(k);m.set(k,v);if(m.size>MAX)m.delete(m.keys().next().value);};
 return {
  // Ball and lines after each tick (room only), to read the window at the peak instant afterwards.
  tick(now,g){if(g.placement!=='room')return;ring.push({t:now,placement:g.placement,phase:g.phase,ball:{...g.ball},depths:g.depths?[...g.depths]:undefined,paddles:[...g.paddles]});while(ring.length&&ring[0].t<now-RING_MS)ring.shift();},
  swing(slot,requestId,arrival,reason){if(validRid(requestId)&&fin(arrival))keep(swings,requestId,{slot,arrival,reason});},
  peak({slot,requestId,report,offset,hand,g,now}){
   counters.reports++;
   if(!validReport(report)||report.requestId!==requestId){counters.invalid++;return;}
   const sw=swings.get(requestId);if(!sw||sw.slot!==slot||!fin(offset)){counters.unlinked++;return;}
   const peakAt=report.peakAt+offset,st=ring.findLast(s=>s.t<=peakAt),w=st?.phase==='playing'?strikeWindow(st,slot):null;
   const stroke=g.strokes?.[slot],releaseAt=stroke&&fin(stroke.at)&&stroke.at>=sw.arrival-1?stroke.at:null;
   // A stronger later peak of the same gesture (seq 2, 3…) replaces the earlier one: the preparation gives way to the stroke.
   keep(finals,requestId,{label:g.training?.warmup??null,swing:sw.reason,side:sideOf(report,hand),path:pathOf(report),headKmh:report.headSpeed*3.6,
    arrivalToPeakMs:peakAt-sw.arrival,peakToReceiveMs:now-peakAt,windowAtPeak:w?.status??(st?st.phase:'inconnu'),releaseToPeakMs:releaseAt===null?null:peakAt-releaseAt,seq:report.seq});
  },
  stats(){const f=[...finals.values()],byLabel={};
   for(const x of f.filter(x=>x.label)){const b=byLabel[x.label]??={n:0,side:{},path:{}};b.n++;b.side[x.side]=(b.side[x.side]??0)+1;b.path[x.path]=(b.path[x.path]??0)+1;}
   return {...counters,gestures:f.length,side:count(f,x=>x.side),path:count(f,x=>x.path),windowAtPeak:count(f,x=>x.windowAtPeak),swing:count(f,x=>x.swing),
    medianMs:{arrivalToPeak:median(f.map(x=>x.arrivalToPeakMs)),peakToReceive:median(f.map(x=>x.peakToReceiveMs)),releaseToPeak:median(f.map(x=>x.releaseToPeakMs))},
    headKmh:{min:f.length?Math.round(Math.min(...f.map(x=>x.headKmh))):null,median:median(f.map(x=>x.headKmh)),max:f.length?Math.round(Math.max(...f.map(x=>x.headKmh))):null},byLabel};},
 };
}
