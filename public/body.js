// Image-space hips; raw camera x is never interpreted as player left/right without calibration.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function pelvis(landmarks,min=.65){
 const l=landmarks?.[23],r=landmarks?.[24];
 if(![l,r].every(p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.visibility)&&p.visibility>=min&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1))return null;
 return {x:(l.x+r.x)/2,y:(l.y+r.y)/2,confidence:Math.min(l.visibility,r.visibility)};
}
export function calibrateAxis(center,left,right){
 if(![center,left,right].every(x=>Number.isFinite(x)&&x>=0&&x<=1))throw Error('Repères invalides');
 const l=left-center,r=right-center;
 if(l*r>=0||Math.min(Math.abs(l),Math.abs(r))<.035)throw Error('Pas opposés trop petits : recommence la calibration.');
 return {center,left,right};
}
export function bodyAxis(x,cal,dead=.08){
 if(!cal||!Number.isFinite(x))return null;
 const d=x-cal.center,r=cal.right-cal.center;
 const v=d*r>=0?Math.abs(d/r):-Math.abs(d/(cal.left-cal.center));
 return Math.abs(v)<=dead?0:Math.sign(v)*clamp((Math.abs(v)-dead)/(1-dead),0,1);
}
// Repère de calibration : médiane du bassin sur la dernière demi-seconde, refusée si le joueur bougeait ou était mal suivi.
export function stableSample(samples,now,{windowMs=500,minCount=8,maxSpread=.02}={}){
 const xs=samples.filter(s=>now-s.t>=0&&now-s.t<=windowMs&&Number.isFinite(s.x)).map(s=>s.x).sort((a,b)=>a-b);
 if(xs.length<minCount)return {error:'Bassin pas assez suivi : reste visible en entier et recommence.'};
 if(xs.at(-1)-xs[0]>maxSpread)return {error:'Tu bougeais : reste immobile et recommence.'};
 return {x:xs[xs.length>>1]};
}
export function createBodyTracker({tauMs=45,maxGapMs=350}={}){
 let cal=null,last=null,t0=null;
 return {calibrate(c,l,r){cal=calibrateAxis(c,l,r);last=null;t0=null;return cal;},reset(){cal=null;last=null;t0=null;},
  update(points,t){const p=pelvis(points);if(!cal){last=null;t0=null;return null;}if(!p||!Number.isFinite(t)||t0!==null&&t<=t0)return null; // une image perdue garde le filtre ; au-delà de maxGapMs il repart de la mesure
   const value=bodyAxis(p.x,cal),dt=t0===null?Infinity:t-t0;
   last=last===null||dt>maxGapMs?value:last+(1-Math.exp(-dt/tauMs))*(value-last);t0=t;
   return {...p,raw:value,position:last};}};
}

// Player-relative lateral reach of the dominant wrist, not a stroke classifier.
export function armCue(points,cal,hand='right'){
 if(!cal)return null;const a=points?.[11],b=points?.[12],w=points?.[hand==='left'?15:16];
 if(![a,b,w].every(p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.visibility>=.65&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1))return null;
 const width=Math.abs(a.x-b.x);if(width<.045)return null;
 return clamp((w.x-(a.x+b.x)/2)/width*Math.sign(cal.right-cal.center),-1,1);
}
