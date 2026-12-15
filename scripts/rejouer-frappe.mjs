// Recette G2 : rejoue le flux « motion » des captures réelles dans le détecteur de référence (G1) et le candidat (swing-gate),
// avec les mêmes règles que la manette (neutre supposé acquis, délai client 220 ms / 90 ms, une requête à la fois ignorée).
// La référence est d'abord validée contre les marqueurs « envoi » enregistrés en jeu. Agrégats seulement.
// Usage : node scripts/rejouer-frappe.mjs [dossier] [options JSON du candidat]
import {readdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {swingStrength} from '../public/motion.js';
import {createSwingGate} from '../public/swing-gate.js';

// Capture → événement au format DeviceMotionEvent (rotation enregistrée = rotationRate).
const asEvent=e=>({acceleration:e.acceleration,rotationRate:e.rotation});

export function baseline(capture){
  let armed=true,last=-Infinity;const out=[];
  for(const e of capture.events){if(e.kind!=='motion')continue;const s=swingStrength(asEvent(e));if(s.quiet)armed=true;
    if(s.active&&armed){armed=false;if(e.t-last>=220){last=e.t;out.push({t:e.t,power:s.power});}}}
  return out;}

export function candidate(capture,options={}){
  const g=createSwingGate(options);let last=-Infinity;const out=[];
  for(const e of capture.events){if(e.kind!=='motion')continue;const r=g.update(swingStrength(asEvent(e)),e.t);
    if(r&&e.t-last>=90){last=e.t;out.push({t:e.t,power:r.power});}}
  return out;}

// Marqueurs en jeu : « envoi » puis la raison du serveur.
export function envois(capture){
  const m=capture.events.filter(e=>e.kind==='marker'&&e.marker==='swing');const out=[];
  for(let i=0;i<m.length;i++)if(m[i].info==='envoi'){const next=m[i+1]&&m[i+1].info!=='envoi'?m[i+1].info:null;out.push({t:m[i].t,reason:next});}
  return out;}

const near=(list,t,before,after)=>list.find(x=>x.t>=t-before&&x.t<=t+after);

export function comparer(capture,options){
  const b=baseline(capture),c=candidate(capture,options),env=envois(capture);
  const motion=capture.events.filter(e=>e.kind==='motion'),dur=motion.length?(motion.at(-1).t-motion[0].t)/1000:0;
  const envoiRetrouve=env.filter(x=>near(b,x.t,20,20)).length;
  const gardes=[],perdus=[];
  for(const x of b){const y=near(c,x.t,0,150);if(y)gardes.push(y.t-x.t);else perdus.push(x);}
  const ajouts=c.filter(y=>!near(b,y.t,150,0)).length;
  // Coups réellement validés par le serveur (return/serve) que le candidat n'aurait pas envoyés.
  const valides=env.filter(x=>x.reason==='return'||x.reason==='serve');
  const validesPerdus=valides.filter(x=>!near(c,x.t,0,150)).length;
  return {dur,envois:env.length,envoiRetrouve,baseline:b.length,candidat:c.length,gardes,perdus:perdus.length,ajouts,valides:valides.length,validesPerdus};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const dir=process.argv[2]??fileURLToPath(new URL('../captures/',import.meta.url)),options=process.argv[3]?JSON.parse(process.argv[3]):{};
  const files=readdirSync(dir).filter(f=>/^(forehand|backhand|serve|smash|noise|rest|play)-.*\.json$/.test(f));
  const r=files.map(f=>comparer(JSON.parse(readFileSync(join(dir,f),'utf8')),options));
  const sum=k=>r.reduce((a,x)=>a+x[k],0),d=r.flatMap(x=>x.gardes).sort((a,b)=>a-b),q=p=>d.length?Math.round(d[Math.min(d.length-1,Math.floor(p*d.length))]):null,min=sum('dur')/60;
  console.log(JSON.stringify({options,segments:r.length,minutes:Math.round(min*100)/100,envoisEnregistres:sum('envois'),envoisRetrouvesParReference:sum('envoiRetrouve'),
    reference:{declenchements:sum('baseline'),parMinute:Math.round(sum('baseline')/min*10)/10},
    candidat:{declenchements:sum('candidat'),parMinute:Math.round(sum('candidat')/min*10)/10,communsAvecReference:d.length,retardAjouteMs:{p50:q(.5),p95:q(.95),max:d.length?Math.round(d.at(-1)):null},
      referenceSupprimes:sum('perdus'),ajoutsSansReference:sum('ajouts')},
    coupsValidesServeur:{total:sum('valides'),nonEnvoyesParCandidat:sum('validesPerdus')}}));
}
