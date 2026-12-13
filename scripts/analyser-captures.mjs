// Résumé chiffré des captures G0 réelles, sans aucune donnée brute : c'est ce qui peut partir sur GitHub pour G1.
// Usage : node scripts/analyser-captures.mjs [dossier]   (défaut : captures/)  → Markdown sur la sortie standard.
import {readdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {validate} from '../public/capture.js';

const median=a=>{if(!a.length)return null;const s=[...a].sort((x,y)=>x-y),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2;};
const pct=(a,p)=>{if(!a.length)return null;const s=[...a].sort((x,y)=>x-y);return s[Math.min(s.length-1,Math.floor(p*s.length))];};
const r1=x=>x===null||x===undefined?'—':Math.round(x*10)/10;
const mag=(v,ks)=>ks.every(k=>Number.isFinite(v?.[k]))?Math.hypot(...ks.map(k=>v[k])):null;

// Une capture → mesures agrégées. « Saut » = variation entre deux orientations consécutives (< 50 ms) que le poignet
// ne peut pas produire : |Δgamma| > 45° ou |Δbeta| > 90° (signature du basculement des angles d'Euler).
export function analyse(c){
  validate(c);
  const motion=c.events.filter(e=>e.kind==='motion'),orient=c.events.filter(e=>e.kind==='orientation');
  const hz=list=>list.length>1?(list.length-1)*1000/(list.at(-1).t-list[0].t):null;
  const nulls={};for(const [name,list,get] of [['alpha',orient,e=>e.alpha],['acceleration',motion,e=>e.acceleration.x],['gravity',motion,e=>e.gravity.x],['rotation',motion,e=>e.rotation.alpha]])nulls[name]=list.length?list.filter(e=>get(e)===null).length/list.length:null;
  let sauts=0;for(let i=1;i<orient.length;i++){const a=orient[i-1],b=orient[i];if(b.t-a.t<50&&((Number.isFinite(a.gamma)&&Number.isFinite(b.gamma)&&Math.abs(b.gamma-a.gamma)>45)||(Number.isFinite(a.beta)&&Number.isFinite(b.beta)&&Math.abs(((b.beta-a.beta+540)%360)-180)>90)))sauts++;}
  const rot=motion.map(e=>mag(e.rotation,['alpha','beta','gamma'])),acc=motion.map(e=>mag(e.acceleration,['x','y','z']));
  let ip=-1,pk=-1;rot.forEach((v,i)=>{if(v!==null&&v>pk){pk=v;ip=i;}});
  const axe=ip<0?null:(()=>{const r=motion[ip].rotation;const k=['alpha','beta','gamma'].reduce((m,k)=>Math.abs(r[k]??0)>Math.abs(r[m]??0)?k:m,'alpha');return (r[k]>=0?'+':'-')+k;})();
  const dureeActive=(()=>{let ms=0;for(let i=1;i<motion.length;i++)if((rot[i]??0)>240)ms+=motion[i].t-motion[i-1].t;return ms;})();
  const b0=orient.find(e=>Number.isFinite(e.beta));
  return {label:c.label,hand:c.hand,hzMotion:hz(motion),hzOrient:hz(orient),intervalMs:median(motion.map(e=>e.interval).filter(Number.isFinite)),nulls,sauts,
    picRotation:pk<0?null:pk,picAcc:Math.max(0,...acc.filter(x=>x!==null)),axePic:axe,dureeActiveMs:dureeActive,betaDepart:b0?.beta??null,
    reposRotation:median(rot.filter(x=>x!==null&&x<100))};
}

export function rapport(list){
  const lignes=['| Classe | Fichiers | Main | Cadence motion / orient. (Hz, médiane) | `interval` (ms) | Nuls alpha / accél. / rotation | Sauts d\'Euler (total) | Pic rotation °/s (p10–médiane–p90) | Pic accél. m/s² (médiane) | Axe dominant au pic | Durée > 240 °/s (ms, médiane) | Beta au départ (médiane) |','|---|---|---|---|---|---|---|---|---|---|---|---|'];
  const classes=[...new Set(list.map(a=>a.label))];
  for(const k of classes){const g=list.filter(a=>a.label===k),col=f=>g.map(f).filter(x=>x!==null&&x!==undefined);
    const axes={};for(const a of g)if(a.axePic)axes[a.axePic]=(axes[a.axePic]??0)+1;
    const mains={};for(const a of g)mains[a.hand]=(mains[a.hand]??0)+1;
    lignes.push(`| ${k} | ${g.length} | ${Object.entries(mains).map(([m,n])=>m+' '+n).join(', ')} | ${r1(median(col(a=>a.hzMotion)))} / ${r1(median(col(a=>a.hzOrient)))} | ${r1(median(col(a=>a.intervalMs)))} | ${['alpha','acceleration','rotation'].map(n=>Math.round(100*(median(col(a=>a.nulls[n]))??0))+' %').join(' / ')} | ${g.reduce((s,a)=>s+a.sauts,0)} | ${r1(pct(col(a=>a.picRotation),.1))}–${r1(median(col(a=>a.picRotation)))}–${r1(pct(col(a=>a.picRotation),.9))} | ${r1(median(col(a=>a.picAcc)))} | ${Object.entries(axes).sort((a,b)=>b[1]-a[1]).map(([x,n])=>x+' ×'+n).join(', ')} | ${r1(median(col(a=>a.dureeActiveMs)))} | ${r1(median(col(a=>a.betaDepart)))} |`);}
  return lignes.join('\n');
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const dir=process.argv[2]??fileURLToPath(new URL('../captures/',import.meta.url));
  const files=readdirSync(dir).filter(f=>f.endsWith('.json')),ok=[],rejets=[];
  for(const f of files){try{ok.push(analyse(JSON.parse(readFileSync(join(dir,f),'utf8'))));}catch(e){rejets.push(f+' : '+e.message);}}
  console.log(`Captures valides : ${ok.length} / ${files.length}\n\n`+(ok.length?rapport(ok):'Aucune capture valide.')+(rejets.length?'\n\nRejetées :\n- '+rejets.join('\n- '):''));
}
