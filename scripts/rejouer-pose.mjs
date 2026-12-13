// Rejoue localement les captures réelles dans un suivi de pose et compte les sauts de la raquette affichée.
// Sert de référence avant/après G1 : seuls les agrégats sortent du PC.
// Usage : node scripts/rejouer-pose.mjs [dossier] [module]
//   module (défaut : la v0.2.0 actuelle) doit exporter createPoseTracker() → {orientation(e) → {position,angle}|null,
//   motion?(e)} où e est un événement de capture G0 (champs alpha/beta/gamma, t en ms). C'est le contrat proposé pour G1.
import {readdirSync,readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {validate} from '../public/capture.js';
import {relativePose,postureOk} from '../public/motion.js';

// Référence v0.2.0 : centrage sur la première orientation acceptable (C4), puis relativePose comme controller.js.
export function createPoseTracker(){let neutral=null;return {orientation(e){const cur={beta:e.beta,gamma:e.gamma};if(!neutral){if(!postureOk(cur))return null;neutral=cur;}const p=relativePose(neutral,cur);return p&&{position:p.position,angle:p.angle};}};}

// Saut = changement de la pose affichée en moins de 50 ms que la main ne peut pas produire : angle > 20° ou position > 0,5 (sur ±1).
export function rejouer(capture,make){validate(capture);const tr=make();let prev=null,sauts=0,poses=0,amplitude=0;
  for(const e of capture.events){if(e.kind==='motion')tr.motion?.(e);if(e.kind!=='orientation')continue;const p=tr.orientation(e);if(!p)continue;poses++;
    if(prev&&e.t-prev.t<50){const da=Math.abs(p.angle-prev.p.angle),dp=Math.abs(p.position-prev.p.position);amplitude=Math.max(amplitude,da);if(da>20||dp>.5)sauts++;}prev={t:e.t,p};}
  return {poses,sauts,amplitude};}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const dir=process.argv[2]??fileURLToPath(new URL('../captures/',import.meta.url));
  const make=process.argv[3]?(await import(pathToFileURL(resolve(process.argv[3])).href)).createPoseTracker:createPoseTracker;
  let n=0,poses=0,sauts=0,duree=0;
  for(const f of readdirSync(dir).filter(f=>/^(forehand|backhand|serve|noise|rest|play)-.*\.json$/.test(f))){const c=JSON.parse(readFileSync(join(dir,f),'utf8'));const r=rejouer(c,make);n++;poses+=r.poses;sauts+=r.sauts;duree+=c.events.at(-1).t;}
  console.log(`Suivi : ${process.argv[3]??'v0.2.0 (relativePose)'} | segments ${n} | durée ${(duree/1000).toFixed(0)} s | poses ${poses} | sauts de raquette ${sauts} (${(sauts/(duree/60000)).toFixed(1)} par minute)`);
}
