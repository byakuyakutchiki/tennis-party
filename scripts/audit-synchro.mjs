// S1 : audit d'un enregistrement synchronisé (téléphone play-*, articulations body-*, jeu game-*), tout ramené à l'horloge du serveur.
// Sortie : agrégats et indicateurs par frappe acceptée, jamais les séries brutes (elles restent dans captures/, hors Git).
// Usage : node scripts/audit-synchro.mjs [dossier] [depuis AAAAMMJJ-HHMMSS]
import {readdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {JOINTS} from '../public/body-rec.js';

const q=(a,p)=>{if(!a.length)return null;const s=[...a].sort((x,y)=>x-y);return s[Math.min(s.length-1,Math.floor(p*s.length))];};
const st=a=>a.length?{n:a.length,p50:r(q(a,.5)),p95:r(q(a,.95)),min:r(Math.min(...a)),max:r(Math.max(...a))}:{n:0};
const r=x=>x===null||x===undefined?null:Math.round(x*10)/10;
const J=j=>JOINTS.indexOf(j);

// Chargement : chaque fichier → séries en heure serveur.
export function charger(files){
 const phone=[],body=[],game=[];
 for(const {name,data} of files){
  if(/^(play|forehand|backhand|serve)-/.test(name)&&data.clock){const o=data.clock.origin+data.clock.offset;
   phone.push({label:data.label,rtt:data.clock.rtt,offset:data.clock.offset,origin:data.clock.origin,events:data.events.map(e=>({...e,ts:o+e.t}))});}
  else if(name.startsWith('body-')){const o=data.clock.origin+data.clock.offset;
   body.push({hand:data.hand,rtt:data.clock.rtt,offset:data.clock.offset,origin:data.clock.origin,frames:data.frames.map(f=>({...f,ts:o+f.t})),markers:data.markers.map(m=>({...m,ts:o+m.t}))});}
  else if(name.startsWith('game-'))game.push(data);
 }
 return {phone,body,game};
}

// Offset applicable à un instant local d'un appareil : celui du segment qui le contient (ou le plus proche).
const offsetAt=(segs,local)=>{let best=null,d=Infinity;for(const s of segs){const span=s.events?s.events.at(-1)?.t??0:s.frames.at(-1)?.t??0;const k=local<s.origin?s.origin-local:local>s.origin+span?local-s.origin-span:0;if(k<d){d=k;best=s;}}return best&&d<15000?best.offset:null;};

export function auditer({phone,body,game}){
 const samples=game.flatMap(g=>g.samples),events=game.flatMap(g=>g.events).sort((a,b)=>a.t-b.t);
 const span=a=>a.length?[Math.min(...a),Math.max(...a)]:null;
 const phoneSpan=span(phone.flatMap(s=>s.events.map(e=>e.ts))),bodySpan=span(body.flatMap(s=>s.frames.map(f=>f.ts))),gameSpan=span(samples.map(x=>x.t));
 const commun=[phoneSpan,bodySpan,gameSpan].every(Boolean)?Math.max(0,Math.min(phoneSpan[1],bodySpan[1],gameSpan[1])-Math.max(phoneSpan[0],bodySpan[0],gameSpan[0])):0;

 // 1. Validation de la synchronisation : « envoi » du téléphone (heure serveur estimée) → arrivée de la frappe au serveur.
 // L'écart attendu est l'aller simple réseau (≈ RTT/2) ; un écart négatif ou très supérieur trahit une erreur d'horloge.
 const swings=events.filter(e=>e.kind==='swing'&&e.slot!==undefined);const ecarts=[];
 for(const s of phone)for(const e of s.events)if(e.kind==='marker'&&e.marker==='swing'&&e.info==='envoi'){const a=swings.find(x=>x.t>=e.ts-200&&x.t<=e.ts+500);if(a)ecarts.push(a.t-e.ts);}

 // 2. Latence de chaque flux jusqu'au serveur (capteur ou image → arrivée).
 const latPose=[],latBody=[];
 for(const e of events){if(e.kind==='pose'&&Number.isFinite(e.at)){const o=offsetAt(phone,e.at);if(o!==null)latPose.push(e.t-(e.at+o));}
  if(e.kind==='body'&&Number.isFinite(e.at)){const o=offsetAt(body,e.at);if(o!==null)latBody.push(e.t-(e.at+o));}}

 // 3. Cadences et qualité du suivi.
 const hz=(ts)=>{if(ts.length<2)return null;const d=ts.slice(1).map((t,i)=>t-ts[i]);return {hz:r(1000/q(d,.5)),trousSup100ms:d.filter(x=>x>100).length};};
 const frames=body.flatMap(s=>s.frames),hand=body[0]?.hand??'right',wrist=hand==='left'?15:16;
 const vis=j=>frames.length?r(frames.filter(f=>f.c[4*J(j)+3]>=.65).length/frames.length*100):null;

 // 4. Indicateurs par frappe acceptée (fenêtre −800 → +300 ms autour de l'arrivée au serveur).
 const coups=[];
 for(const s of swings.filter(x=>x.reason==='return'||x.reason==='serve')){
  const f=frames.filter(x=>x.ts>=s.t-800&&x.ts<=s.t+300&&x.w),pre=f.filter(x=>x.ts<=s.t-100);
  const yaw=x=>{const a=J(11)*3,b=J(12)*3;return Math.atan2(x.w[b+2]-x.w[a+2],x.w[b]-x.w[a])*180/Math.PI;};
  const wx=x=>x.w[J(wrist)*3],wz=x=>x.w[J(wrist)*3+2],px=x=>(x.c[J(23)*4]+x.c[J(24)*4])/2;
  const m=phone.flatMap(p=>p.events).filter(e=>e.kind==='motion'&&e.ts>=s.t-800&&e.ts<=s.t+300);
  const rot=e=>Math.hypot(e.rotation.alpha??0,e.rotation.beta??0,e.rotation.gamma??0),pk=m.length?m.reduce((a,b)=>rot(b)>rot(a)?b:a):null;
  const g=samples.reduce((a,b)=>Math.abs(b.t-s.t)<Math.abs(a.t-s.t)?b:a,samples[0]??null);
  coups.push({type:s.reason,images:f.length,
   rotationTroncPreparationDeg:pre.length>1?r(yaw(pre.at(-1))-yaw(pre[0])):null,
   poignetLateralM:f.length?r((Math.max(...f.map(wx))-Math.min(...f.map(wx)))*100)/100:null,
   poignetProfondeurM:f.length?r((Math.max(...f.map(wz))-Math.min(...f.map(wz)))*100)/100:null,
   bassinImage:f.length?r((Math.max(...f.map(px))-Math.min(...f.map(px)))*1000)/1000:null,
   picGyroDegS:pk?Math.round(rot(pk)):null,picGyroAvantArriveeMs:pk?r(s.t-pk.ts):null,
   balleRaquettePx:g?r(Math.abs(g.b[1]-g.p[s.slot])):null});
 }
 return {
  inventaire:{segmentsTelephone:phone.length,segmentsCorps:body.length,segmentsJeu:game.length,imagesCorps:frames.length,evenementsJeu:events.length,recouvrementCommunS:r(commun/1000)},
  horloge:{rttTelephoneMs:st(phone.map(s=>s.rtt)),derivOffsetTelephoneMs:phone.length>1?r(Math.max(...phone.map(s=>s.offset))-Math.min(...phone.map(s=>s.offset))):null,rttCameraMs:st(body.map(s=>s.rtt))},
  controleSynchro:{envoiVersArriveeMs:st(ecarts),negatifs:ecarts.filter(x=>x<0).length},
  latenceJusquAuServeurMs:{pose:st(latPose),corps:st(latBody)},
  cadences:{telephoneMotion:hz(phone.flatMap(s=>s.events.filter(e=>e.kind==='motion').map(e=>e.ts)).sort((a,b)=>a-b)),corps:hz(frames.map(f=>f.ts).sort((a,b)=>a-b)),jeu:hz(samples.map(x=>x.t))},
  suivi:{main:hand,hanchesVisiblesPct:Math.min(vis(23)??0,vis(24)??0),poignetDominantVisiblePct:vis(wrist),epaulesVisiblesPct:Math.min(vis(11)??0,vis(12)??0)},
  frappes:{acceptees:coups.length,parType:Object.fromEntries(['return','serve'].map(k=>[k,coups.filter(c=>c.type===k).length])),
   medianes:Object.fromEntries(['rotationTroncPreparationDeg','poignetLateralM','poignetProfondeurM','picGyroDegS','picGyroAvantArriveeMs','balleRaquettePx'].map(k=>[k,r(q(coups.map(c=>c[k]).filter(Number.isFinite),.5))])),
   detail:coups}};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const dir=process.argv[2]??fileURLToPath(new URL('../captures/',import.meta.url)),since=process.argv[3]??'';
 const files=readdirSync(dir).filter(f=>/^(play|forehand|backhand|serve|body|game)-\d{8}-\d{6}-[0-9a-f]+\.json$/.test(f)&&f.replace(/^[a-z]+-/,'').slice(0,15)>=since).map(name=>({name,data:JSON.parse(readFileSync(join(dir,name),'utf8'))}));
 console.log(JSON.stringify(auditer(charger(files)),null,1));
}
