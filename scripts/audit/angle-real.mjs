// Vitesse réelle de l'angle « raquette » (pose.js) dans les captures téléphone, et effet du limiteur 380 °/s.
import {readFileSync,readdirSync} from 'node:fs';import {join} from 'node:path';import {pathToFileURL} from 'node:url';
const REPO=process.argv[2],ROOT=process.argv[3];
const {createPoseTracker,orientationQuaternion,projectRelative}=await import(pathToFileURL(join(REPO,'public/pose.js')).href);
const files=[];for(const d of ['.', 's1-20261214','m11-20261215','p12-20261218'])for(const f of readdirSync(join(ROOT,d)))if(f.startsWith('play-'))files.push(join(ROOT,d,f));
const rates=[],lag=[];let n=0,clamped=0;
for(const f of files){const ev=JSON.parse(readFileSync(f)).events.filter(e=>e.kind==='orientation');
 const def=createPoseTracker(),free=createPoseTracker({maxAngleSpeed:1e6,minCutoff:1e6});let prev=null;
 for(const e of ev){const a=def.orientation(e),b=free.orientation(e);if(!a||!b)continue;
  if(prev&&e.t-prev.t>0&&e.t-prev.t<100){const r=Math.abs(b.angle-prev.b)/((e.t-prev.t)/1000);rates.push(r);n++;if(r>380)clamped++;}
  lag.push(Math.abs(b.angle-a.angle));prev={t:e.t,b:b.angle};}}
const q=(a,p)=>{const s=[...a].sort((x,y)=>x-y);return Math.round(s[Math.floor((s.length-1)*p)]);};
console.log('vitesse de l\'angle projeté (°/s) p50',q(rates,.5),'p90',q(rates,.9),'p99',q(rates,.99),'· échantillons > 380 °/s :',(clamped/n*100).toFixed(1)+' %');
console.log('écart affiché vs brut (°) p50',q(lag,.5),'p90',q(lag,.9),'p99',q(lag,.99),'max',q(lag,1));
