// Rejoue le détecteur G1 réel (motion.js swingStrength + armement de controller.js) sur les captures téléphone réelles
// et mesure l'écart entre le déclenchement et le pic de rotation qui suit (indicateur du passage avant / impact).
import {readFileSync,readdirSync} from 'node:fs';import {join} from 'node:path';import {pathToFileURL} from 'node:url';
const REPO=process.argv[2],ROOT=process.argv[3];
const {swingStrength}=await import(pathToFileURL(join(REPO,'public/motion.js')).href);
const files=[];for(const d of ['.', 's1-20261214','m11-20261215','p12-20261218'])for(const f of readdirSync(join(ROOT,d)))if(f.startsWith('play-'))files.push(join(ROOT,d,f));
const leads=[],peaks=[],per={};let trig=0,armedNoPeak=0;
for(const f of files){const d=JSON.parse(readFileSync(f));const m=d.events.filter(e=>e.kind==='motion').map(e=>({t:e.t,s:swingStrength({acceleration:e.acceleration,rotationRate:e.rotation}),rot:Math.hypot(e.rotation?.alpha??0,e.rotation?.beta??0,e.rotation?.gamma??0)}));
 let armed=true;const day=f.match(/play-(\d{8})/)[1];per[day]??={n:0,lead:[]};
 for(let i=0;i<m.length;i++){const x=m[i];if(x.s.quiet)armed=true;if(x.s.active&&armed){armed=false;trig++;per[day].n++;
  // pic de rotation dans les 900 ms suivantes
  let best=x;for(let j=i;j<m.length&&m[j].t-x.t<=900;j++)if(m[j].rot>best.rot)best=m[j];
  const lead=best.t-x.t;leads.push(lead);peaks.push(best.rot);per[day].lead.push(lead);}}}
const q=(a,p)=>{const s=[...a].sort((x,y)=>x-y);return Math.round(s[Math.floor((s.length-1)*p)]);};
console.log('fichiers',files.length,'déclenchements G1',trig);
console.log('écart déclenchement → pic de rotation (ms) : p25',q(leads,.25),'p50',q(leads,.5),'p75',q(leads,.75),'p90',q(leads,.9));
console.log('part avec pic ≥ 100 ms après le déclenchement :',Math.round(leads.filter(x=>x>=100).length/leads.length*100)+' %','· ≥ 200 ms :',Math.round(leads.filter(x=>x>=200).length/leads.length*100)+' %');
console.log('pic de rotation (°/s) p50',q(peaks,.5),'p90',q(peaks,.9));
for(const [d,v] of Object.entries(per))if(v.n)console.log(d,'déclenchements',v.n,'écart p50',q(v.lead,.5),'ms');
// cadence capteurs
const d=JSON.parse(readFileSync(files.at(-1)));const mt=d.events.filter(e=>e.kind==='motion').map(e=>e.t);const ot=d.events.filter(e=>e.kind==='orientation').map(e=>e.t);
console.log('cadence motion',Math.round(mt.length/((mt.at(-1)-mt[0])/1000)),'Hz · orientation',Math.round(ot.length/((ot.at(-1)-ot[0])/1000)),'Hz');
