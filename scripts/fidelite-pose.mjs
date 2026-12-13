// Recette G1 : « zéro saut » ne suffit pas (l'enveloppe de vitesse borne les pas par construction).
// Compare, sur les captures réelles, la pose filtrée G1 à la projection brute du même quaternion (même neutre) :
// amplitude conservée, retard, erreur, temps passé contre l'enveloppe. Agrégats seulement.
// Usage : node scripts/fidelite-pose.mjs [dossier] [options JSON du tracker, ex. '{"maxAngleSpeed":900}']
import {readdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createPoseTracker,orientationQuaternion,projectRelative,DEFAULTS} from '../public/pose.js';

const pct=(a,p)=>{if(!a.length)return null;const s=[...a].sort((x,y)=>x-y);return s[Math.min(s.length-1,Math.floor(p*s.length))];};

// Une capture → séries alignées brute/filtrée (angle en °, position en unités ±1 comme le tracker).
export function series(capture,options={}){
  const o={...DEFAULTS,...options},tr=createPoseTracker(options);let neutral=null;const out=[];
  for(const e of capture.events){if(e.kind!=='orientation')continue;const p=tr.orientation(e);if(!p)continue;const q=orientationQuaternion(e);
    if(!neutral)neutral=q;const r=projectRelative(neutral,q);out.push({t:e.t,rawA:Math.max(-90,Math.min(90,r.angle)),rawP:Math.max(-1,Math.min(1,r.tilt/o.tiltRange)),a:p.angle,p:p.position});}
  return out;}

// Retard = décalage (en échantillons → ms) qui minimise l'écart entre filtré et brut décalé, cherché jusqu'à 400 ms.
export function mesurer(s){
  if(s.length<20)return null;const dt=pct(s.slice(1).map((x,i)=>x.t-s[i].t),.5);
  const err=k=>{let e=0,n=0;for(let i=k;i<s.length;i++){e+=(s[i].a-s[i-k].rawA)**2;n++;}return Math.sqrt(e/n);};
  let best=0,bestE=Infinity;for(let k=0;k*dt<=400&&k<s.length-10;k++){const v=err(k);if(v<bestE){bestE=v;best=k;}}
  const ptp=(k)=>Math.max(...s.map(x=>x[k]))-Math.min(...s.map(x=>x[k]));
  const sat=s.slice(1).filter((x,i)=>Math.abs(x.a-s[i].a)>=DEFAULTS.maxAngleSpeed*(x.t-s[i].t)/1000*.98).length/s.length;
  return {retardMs:best*dt,rmseA:err(0),rmseAligne:bestE,amplitudeA:ptp('a')/Math.max(1e-9,ptp('rawA')),amplitudeP:ptp('p')/Math.max(1e-9,ptp('rawP')),
    p95BrutA:pct(s.map(x=>Math.abs(x.rawA)),.95),p95FiltreA:pct(s.map(x=>Math.abs(x.a)),.95),saturation:sat};}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const dir=process.argv[2]??fileURLToPath(new URL('../captures/',import.meta.url)),options=process.argv[3]?JSON.parse(process.argv[3]):{};
  const m=readdirSync(dir).filter(f=>/^(forehand|backhand|serve|noise|rest|play)-.*\.json$/.test(f)).map(f=>mesurer(series(JSON.parse(readFileSync(join(dir,f),'utf8')),options))).filter(Boolean);
  const med=k=>pct(m.map(x=>x[k]),.5),r=x=>Math.round(x*100)/100;
  console.log(JSON.stringify({options:{...DEFAULTS,...options},segments:m.length,retardMs_median:r(med('retardMs')),retardMs_max:r(Math.max(...m.map(x=>x.retardMs))),
    rmseAngle_median:r(med('rmseA')),rmseAngleRecale_median:r(med('rmseAligne')),amplitudeAngle_conservee_median:r(med('amplitudeA')),amplitudePosition_conservee_median:r(med('amplitudeP')),
    p95AngleBrut_median:r(med('p95BrutA')),p95AngleFiltre_median:r(med('p95FiltreA')),tempsContreEnveloppe_median:r(med('saturation'))}));
}
