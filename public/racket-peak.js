// P2.0 (Claude, 0175-C — « raquette emblématique ») : rapport de pic de la raquette, calculé SUR LE TÉLÉPHONE au vrai pic du geste.
// G1 envoie la frappe au DÉBUT du geste (médiane 228 ms avant le pic sur les 50 frappes réelles du 21/12). À partir de cet envoi,
// on suit |ω| ; chaque fois qu'un maximum PLUS FORT que le précédent est confirmé (rotation redescendue sous dropRatio × max),
// un rapport est rendu (seq 1, 2…) : la préparation (bras qui arme) est ainsi remplacée par la vraie frappe. Fin à maxMs.
//  - yawDeg : rotation autour de la verticale (pesanteur) — anti-horaire vu de haut > 0 (coup droit d'un droitier) ;
//  - screen : face qui frappe, +1 si l'écran est tourné vers le mouvement de la tête de raquette, −1 sinon ;
//  - vUp / vH : vitesse verticale / horizontale de la tête (m/s), headSpeed : sa norme — l'INTENSITÉ ;
// Repère du téléphone : x droite, y haut de l'écran (vers la tête de raquette, hypothèse « téléphone tenu comme un manche »),
// z sortant de l'écran ; rotationRate : alpha autour de z, beta autour de x, gamma autour de y (°/s).
// Le HAUT vient de l'orientation fusionnée (deviceorientation beta/gamma), PAS de accelerationIncludingGravity − acceleration :
// pendant une frappe, ce dernier vaut 17 à 173 m/s² sur les vraies frappes du 21/12 (mélange pesanteur + mouvement), inutilisable.
// Lecture seule : ne déclenche rien, ne change pas la frappe ; le rapport est seulement envoyé au journal passif.
export const PEAK_LIMITS=Object.freeze({lever:.6,maxMs:700,dropRatio:.85,minRotation:150});
const fin=Number.isFinite;
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
// One motion sample → racket state, or null when gravity or rotation is missing (never guessed).
export function racketSample(s,L=PEAK_LIMITS){
 const r=s?.rotationRate,o=s?.orientation;
 if(!r||![r.alpha,r.beta,r.gamma].every(fin)||!o||![o.beta,o.gamma].every(fin))return null;
 // Verticale (vers le haut) dans le repère du téléphone, depuis beta/gamma (W3C : R = Rz(α)·Rx(β)·Ry(γ), indépendante de α).
 const b=o.beta*Math.PI/180,c=o.gamma*Math.PI/180,up=[-Math.cos(b)*Math.sin(c),Math.sin(b),Math.cos(b)*Math.cos(c)],w=[r.beta,r.gamma,r.alpha].map(v=>v*Math.PI/180),v=cross(w,[0,L.lever,0]),vUp=dot(v,up),head=Math.hypot(...v);
 return {rotDeg:Math.hypot(r.alpha,r.beta,r.gamma),yawDeg:dot(w,up)*180/Math.PI,vUp,vH:Math.sqrt(Math.max(0,head*head-vUp*vUp)),headSpeed:head,screen:v[2]>=0?1:-1};
}
export function createRacketPeak(L=PEAK_LIMITS){
 // P0 (G du 21/12) : chaque maillon compté, pour voir sur le VRAI téléphone où la chaîne casse (jamais de silence).
 let ep=null;const n={armed:0,samples:0,noOrientation:0,noRotation:0,peaks:0,timeouts:0};
 const report=(reason,t)=>{const b=ep.best;ep.sent=b;ep.seq++;return {requestId:ep.requestId,seq:ep.seq,reason,armedAt:ep.start,peakAt:b.t,confirmedAt:t,
  rotDeg:b.rotDeg,yawDeg:b.yawDeg,vUp:b.vUp,vH:b.vH,headSpeed:b.headSpeed,screen:b.screen,timed:ep.timed};};
 return {
  // At the G1 hit, with its requestId: a new gesture replaces any previous one (which then reports nothing).
  arm(requestId,at,timed=true){ep=fin(at)&&typeof requestId==='string'?{requestId,start:at,best:null,sent:null,seq:0,timed:timed===true}:null;if(ep)n.armed++;},
  update(s){
   if(!ep||!fin(s?.t)||s.t<ep.start)return null;
   if(s.timed!==true)ep.timed=false;
   if(s.t-ep.start>L.maxMs){const out=ep.best&&ep.best!==ep.sent?report('timeout',s.t):null;if(out)n.timeouts++;ep=null;return out;}
   const k=racketSample(s,L);if(!k){n[s?.orientation?'noRotation':'noOrientation']++;return null;}n.samples++;
   if(!ep.best||k.rotDeg>ep.best.rotDeg){ep.best={t:s.t,...k};return null;}
   const out=ep.best!==ep.sent&&ep.best.rotDeg>=L.minRotation&&k.rotDeg<=ep.best.rotDeg*L.dropRatio?report('peak',s.t):null;if(out)n.peaks++;return out;
  },
  reset(){ep=null;},
  armed:()=>ep?.requestId??null,
  stats:()=>({...n}),
 };
}
