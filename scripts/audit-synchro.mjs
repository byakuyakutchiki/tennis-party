// S1 : audit d'un enregistrement synchronisé (téléphone play-* / forehand-* / backhand-* / serve-*, articulations body-*, jeu game-*),
// tout ramené à l'horloge du serveur. Sortie : agrégats et indicateurs par geste, jamais les séries brutes (captures/ reste hors Git).
// Usage : node scripts/audit-synchro.mjs [dossier d'une seule séance] [depuis AAAAMMJJ-HHMMSS]
import {readdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {JOINTS} from '../public/body-rec.js';
import {TRIAL_PHASES} from '../trial.mjs';

const q=(a,p)=>{if(!a.length)return null;const s=[...a].sort((x,y)=>x-y);return s[Math.min(s.length-1,Math.floor(p*s.length))];};
const r=x=>x===null||x===undefined||!Number.isFinite(x)?null:Math.round(x*10)/10;
const mm=x=>Number.isFinite(x)?Math.round(x*1000)/1000:null;
const lo=a=>{let m=Infinity;for(const x of a)if(x<m)m=x;return m;},hi=a=>{let m=-Infinity;for(const x of a)if(x>m)m=x;return m;};
const st=a=>a.length?{n:a.length,p50:r(q(a,.5)),p95:r(q(a,.95)),min:r(lo(a)),max:r(hi(a))}:{n:0};
const J=j=>JOINTS.indexOf(j);
const VIS=.65,WIN=[-800,300];

// Couverture réelle : intervalles où deux échantillons consécutifs sont espacés de moins de maxGap ms.
export function couverture(ts,maxGap){const s=[...ts].sort((a,b)=>a-b),out=[];for(let i=1;i<s.length;i++)if(s[i]-s[i-1]<=maxGap){const l=out.at(-1);if(l&&l[1]>=s[i-1])l[1]=s[i];else out.push([s[i-1],s[i]]);}return out;}
export function intersection(a,b){const out=[];let i=0,j=0;while(i<a.length&&j<b.length){const s=Math.max(a[i][0],b[j][0]),e=Math.min(a[i][1],b[j][1]);if(e>s)out.push([s,e]);a[i][1]<b[j][1]?i++:j++;}return out;}
const duree=iv=>iv.reduce((x,[s,e])=>x+e-s,0);

export function charger(files){
 const phone=[],body=[],game=[],trials=[];let nonSynchro=0;
 for(const {name,data} of files){
  if(/^(play|forehand|backhand|serve|smash|rest|noise)-/.test(name)){if(!data.clock){nonSynchro++;continue;}const o=data.clock.origin+data.clock.offset;
   phone.push({file:name,hand:data.hand,trialId:data.trialId,label:data.label,rtt:data.clock.rtt,offset:data.clock.offset,origin:data.clock.origin,events:data.events.map(e=>({...e,ts:o+e.t}))});}
  else if(name.startsWith('body-')){const o=data.clock.origin+data.clock.offset;
   body.push({file:name,trialId:data.trialId,hand:data.hand,rtt:data.clock.rtt,offset:data.clock.offset,origin:data.clock.origin,frames:data.frames.map(f=>({...f,ts:o+f.t})),markers:data.markers.map(m=>({...m,ts:o+m.t}))});}
  else if(name.startsWith('game-'))game.push({...data,file:name});
  else if(name.startsWith('trial-'))trials.push(data);
 }
 for(const s of phone)s.span=[s.events[0]?.ts??0,s.events.at(-1)?.ts??0];
 return {phone,body,game,trials,nonSynchro};
}

// Offset de l'appareil pour un instant local : celui du segment qui le contient (ou le plus proche, à moins de 15 s).
const offsetAt=(segs,local)=>{let best=null,d=Infinity;for(const s of segs){const last=s.events?s.events.at(-1)?.t??0:s.frames.at(-1)?.t??0;const k=local<s.origin?s.origin-local:local>s.origin+last?local-s.origin-last:0;if(k<d){d=k;best=s;}}return best&&d<15000?best.offset:null;};
// Rotation des épaules (repère monde, plan horizontal x–z) ; différence circulaire pour éviter les sauts à ±180°.
const yaw=(f)=>{const a=J(11)*3,b=J(12)*3;return Math.atan2(f.w[b+2]-f.w[a+2],f.w[b]-f.w[a])*180/Math.PI;};
const dAngle=(a,b)=>((b-a+540)%360)-180;

export function auditer({phone,body,game,trials=[],nonSynchro=0}){
 const samples=game.flatMap(g=>g.samples).sort((a,b)=>a.t-b.t),events=game.flatMap(g=>g.events).sort((a,b)=>a.t-b.t);
 const frames=body.flatMap(s=>s.frames.map(f=>({...f,trialId:s.trialId}))).sort((a,b)=>a.ts-b.ts),hand=body[0]?.hand??'right',wrist=hand==='left'?15:16;
 const motion=phone.flatMap(s=>s.events.filter(e=>e.kind==='motion').map(e=>({...e,trialId:s.trialId}))).sort((a,b)=>a.ts-b.ts);

 // 1. Couverture effective de chaque flux et des trois ensemble (trous exclus).
 const cPhone=couverture(motion.map(e=>e.ts),100),cBody=couverture(frames.map(f=>f.ts),150),cGame=couverture(samples.map(x=>x.t),100);
 const commun=intersection(intersection(cPhone,cBody),cGame);

 // 2. Appariement 1–1 : chaque « envoi » du téléphone (heure serveur estimée) ↔ arrivée d'une frappe du joueur au serveur
 // dans [−50, +250] ms, borné par l'envoi suivant (la manette attend la réponse avant d'envoyer une autre frappe).
// Une arrivée n'est utilisée qu'une fois ; deux candidates dans la fenêtre = ambigu, exclu.
 const envois=phone.flatMap(s=>s.events.filter(e=>e.kind==='marker'&&e.marker==='swing'&&e.info==='envoi').map(e=>({ts:e.ts,label:s.label,seg:s,requestId:e.requestId}))).sort((a,b)=>a.ts-b.ts);
 const arrivees=events.filter(e=>e.kind==='swing');const prises=new Set();let ambigus=0,orphelins=0;const paires=[];
 for(const [k,e] of envois.entries()){const fin=Math.min(e.ts+250,(envois[k+1]?.ts??Infinity)+50);const c=arrivees.filter(a=>!prises.has(a)&&(e.requestId?a.requestId===e.requestId&&(!e.seg.trialId||e.seg.trialId===a.clientTrialId):!a.requestId&&a.t>=e.ts-50&&a.t<=fin));if(c.length>1){ambigus++;continue;}if(!c.length){orphelins++;continue;}prises.add(c[0]);paires.push({envoi:e,arrivee:c[0]});}
 const ecarts=paires.map(p=>p.arrivee.t-p.envoi.ts);

 // 3. Latence de chaque flux jusqu'au serveur (instant du callback capteur / de l'inférence → arrivée ; pas l'exposition physique).
 const latPose=[],latBody=[];
 for(const e of events){if(e.kind==='pose'&&Number.isFinite(e.at)){const o=offsetAt(phone,e.at);if(o!==null)latPose.push(e.t-(e.at+o));}
  if(e.kind==='body'&&Number.isFinite(e.at)){const o=offsetAt(body,e.at);if(o!==null)latBody.push(e.t-(e.at+o));}}

 const hz=(ts)=>{if(ts.length<2)return null;const d=[];for(let i=1;i<ts.length;i++)d.push(ts[i]-ts[i-1]);return {hz:r(1000/q(d,.5)),trousSup100ms:d.filter(x=>x>100).length,plusGrandTrouMs:r(hi(d))};};
 const vis=(fs,j)=>fs.length?fs.filter(f=>f.c[4*J(j)+3]>=VIS).length/fs.length:null;

 // 4. Indicateurs par geste apparié (acceptés ET refusés), fenêtre −800 → +300 ms autour de l'arrivée au serveur.
 const gestes=paires.map(({envoi,arrivee})=>{const t=arrivee.t,f=[],m=[],id=envoi.seg.trialId;const same=x=>!id||x.trialId===id;
  for(const x of frames)if(same(x)&&x.ts>=t+WIN[0]&&x.ts<=t+WIN[1])f.push(x);for(const x of motion)if(same(x)&&x.ts>=t+WIN[0]&&x.ts<=t+WIN[1])m.push(x);
  // Étiquette sûre seulement si toute la fenêtre tombe dans des segments de même étiquette (transitions exclues).
  const labels=new Set(phone.filter(s=>same(s)&&s.span[1]>=t+WIN[0]&&s.span[0]<=t+WIN[1]).map(s=>s.label));
  const wristFor=id?(envoi.seg.hand==='left'?15:16):wrist;
  const fw=f.filter(x=>x.w&&x.c[4*J(11)+3]>=VIS&&x.c[4*J(12)+3]>=VIS),pre=fw.filter(x=>x.ts<=t-100),fwr=f.filter(x=>x.w&&x.c[4*J(wristFor)+3]>=VIS);
  const ext=(a,k)=>a.length?mm(hi(a.map(k))-lo(a.map(k))):null;
  const rot=e=>Math.hypot(e.rotation.alpha??0,e.rotation.beta??0,e.rotation.gamma??0);let pk=null;for(const e of m)if(!pk||rot(e)>rot(pk))pk=e;
  let g=null;for(const x of samples)if(same(x)&&(!g||Math.abs(x.t-t)<Math.abs(g.t-t)))g=x;
  const scoped=id?intersection(intersection(couverture(motion.filter(same).map(e=>e.ts),100),couverture(frames.filter(same).map(e=>e.ts),150)),couverture(samples.filter(same).map(e=>e.t),100)):commun;
  const attendu=(WIN[1]-WIN[0])/1000*30;
  return {label:labels.size===1?[...labels][0]:null,transition:labels.size>1,resultat:arrivee.reason,...(arrivee.window||arrivee.applied===false?{appliquee:arrivee.applied!==false,zoneFrappe:arrivee.window?.status??null,profondeurSigneePx:r(arrivee.window?.depth),avanceSurZoneMs:r(arrivee.window?.etaMs)}:{}),acceptee:arrivee.reason==='return'||arrivee.reason==='serve',
   couvertureCorpsPct:r(Math.min(100,f.length/attendu*100)),epaulesVisiblesPct:r((vis(f,11)!==null?Math.min(vis(f,11),vis(f,12)):0)*100),poignetVisiblePct:r((vis(f,wristFor)??0)*100),troisFlux:scoped.some(([a,b])=>t+WIN[0]>=a&&t+WIN[1]<=b),...(id?{trialId:id,contexteEssaiExact:arrivee.trialId===id}:{}),
   rotationTroncPreparationDeg:pre.length>1?r(dAngle(yaw(pre[0]),yaw(pre.at(-1)))):null,
   poignetLateralM:ext(fwr,x=>x.w[J(wristFor)*3]),poignetProfondeurM:ext(fwr,x=>x.w[J(wristFor)*3+2]),
   bassinImage:ext(f,x=>(x.c[J(23)*4]+x.c[J(24)*4])/2),
   picGyroDegS:pk?Math.round(rot(pk)):null,picGyroAvantArriveeMs:pk?r(t-pk.ts):null,
   distanceProfondeurPxArrivee:arrivee.before&&Number.isFinite(arrivee.slot)?r(Math.abs(arrivee.before.b[0]-(arrivee.slot===0?100:860))):null,
   balleRaquettePxTickProche:g&&Number.isFinite(arrivee.slot)?r(Math.abs(g.b[1]-g.p[arrivee.slot])):null};});

 const parLabel={};
 for(const k of ['forehand','backhand','serve','smash','rest','noise','play']){const e=envois.filter(x=>x.label===k),gs=gestes.filter(x=>x.label===k);if(!e.length&&!gs.length)continue;
  const ok=gs.filter(x=>x.troisFlux&&x.couvertureCorpsPct>=60&&x.epaulesVisiblesPct>=60);
  parLabel[k]={envois:e.length,apparies:gs.length,acceptes:gs.filter(x=>x.acceptee).length,refuses:gs.filter(x=>!x.acceptee&&x.appliquee!==false).length,...(gs.some(x=>x.appliquee===false)?{collecteesSansJeu:gs.filter(x=>x.appliquee===false).length}:{}),exploitablesTroisFlux:ok.length,
   medianes:Object.fromEntries(['rotationTroncPreparationDeg','poignetLateralM','poignetProfondeurM','picGyroDegS','picGyroAvantArriveeMs'].map(c=>[c,q(ok.map(x=>x[c]).filter(Number.isFinite),.5)]))};}

 return {
  ...(trials.length?{essais:trials.filter(t=>t.status==='preflight').map(t=>{
   const f=trials.filter(x=>x.trialId===t.trialId&&x.status!=='preflight').at(-1);
   const names=new Set(f?.files??[]),same=x=>x.trialId===t.trialId&&x.hand===t.hand&&x.rtt<=200&&names.has(x.file);
   const p=phone.filter(x=>same(x)&&x.label===t.label),b=body.filter(same);
   const eventTimes=(kind,predicate)=>p.flatMap(x=>x.events.filter(e=>e.kind===kind&&predicate(e)).map(e=>e.ts));
   const ms=eventTimes('motion',e=>[e.rotation?.alpha,e.rotation?.beta,e.rotation?.gamma].every(Number.isFinite)&&[e.acceleration,e.gravity].some(v=>[v?.x,v?.y,v?.z].every(Number.isFinite)));
   const os=eventTimes('orientation',e=>[e.alpha,e.beta,e.gamma].every(Number.isFinite));
   const bs=b.flatMap(x=>x.frames.filter(fr=>[11,12,23,24,t.hand==='left'?15:16].every(j=>fr.c[4*J(j)+3]>=.5)).map(fr=>fr.ts));
   const gs=game.filter(x=>names.has(x.file)).flatMap(x=>x.samples.filter(s=>s.trialId===t.trialId).map(s=>s.t));
   const perPhase={};let lo=f?.started,verified=0;
   if(Number.isFinite(lo))for(const [phase,msPhase] of TRIAL_PHASES){const hi=lo+msPhase;if(phase!=='countdown'){const clip=ts=>ts.filter(x=>x>=lo&&x<=Math.min(hi,f.ended??hi));const windows=[couverture(clip(ms),100),couverture(clip(os),150),couverture(clip(bs),150),couverture(clip(gs),100)];const n=duree(windows.reduce(intersection));verified+=n;perPhase[phase]=Math.round(100*n/msPhase);}lo=hi;}
   return {trialId:t.trialId,label:t.label,hand:t.hand,mode:t.mode??'play',statut:f?.status??'non-finalise',couvertureMs:f?.coverageMs??0,couvertureParPhase:f?.phaseCoverage??null,commandes:f?.swings??null,couvertureVerifieeMs:Math.round(verified),couvertureVerifieeParPhase:perPhase,fichiersManquants:[...names].filter(name=>![...phone,...body,...game].some(x=>x.file===name)).length};
  })}:{}),
  inventaire:{segmentsTelephoneSynchro:phone.length,segmentsTelephoneNonSynchroExclus:nonSynchro,segmentsCorps:body.length,segmentsJeu:game.length,imagesCorps:frames.length,evenementsJeu:events.length,
   couvertureS:{telephone:r(duree(cPhone)/1000),corps:r(duree(cBody)/1000),jeu:r(duree(cGame)/1000),troisFlux:r(duree(commun)/1000)}},
  horloge:{rttTelephoneMs:st(phone.map(s=>s.rtt)),derivOffsetTelephoneMs:phone.length>1?r(hi(phone.map(s=>s.offset))-lo(phone.map(s=>s.offset))):null,
   rttCameraMs:st(body.map(s=>s.rtt)),derivOffsetCameraMs:body.length>1?r(hi(body.map(s=>s.offset))-lo(body.map(s=>s.offset))):null},
  controleSynchro:{envois:envois.length,apparies:paires.length,ambigusExclus:ambigus,sansArrivee:orphelins,arriveesSansEnvoi:arrivees.length-paires.length,envoiVersArriveeMs:st(ecarts),negatifs:ecarts.filter(x=>x<0).length},
  latenceJusquAuServeurMs:{pose:st(latPose),corps:st(latBody)},
  cadences:{telephoneMotion:hz(motion.map(e=>e.ts)),corps:hz(frames.map(f=>f.ts)),jeu:hz(samples.map(x=>x.t))},
  suivi:{main:hand,hanchesVisiblesPct:frames.length?r(Math.min(vis(frames,23),vis(frames,24))*100):null,epaulesVisiblesPct:frames.length?r(Math.min(vis(frames,11),vis(frames,12))*100):null,poignetDominantVisiblePct:frames.length?r(vis(frames,wrist)*100):null},
  gestes:{total:gestes.length,transitionsExclues:gestes.filter(x=>x.transition).length,parEtiquette:parLabel,detail:gestes},
  limites:['Heure = callback capteur ou fin d’inférence, pas l’exposition physique ; incertitude d’horloge ±RTT/2 si les horodatages réseau sont valides.',
   'Latences mesurées jusqu’à l’arrivée au serveur, pas jusqu’à l’affichage TV.',
   'Coordonnées monde : estimation monoculaire centrée bassin ; profondeur et amplitudes approximatives.',
   'Écart balle–raquette au tick serveur le plus proche (33 ms), pas au contact exact.',
   'La rotation des épaules seule ne suffit pas à classer un coup.']};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const dir=process.argv[2]??fileURLToPath(new URL('../captures/',import.meta.url)),since=process.argv[3]??'';
 const files=readdirSync(dir).filter(f=>/^(play|forehand|backhand|serve|smash|rest|noise|body|game|trial)-\d{8}-\d{6}-[0-9a-f]+\.json$/.test(f)&&f.replace(/^[a-z]+-/,'').slice(0,15)>=since).map(name=>({name,data:JSON.parse(readFileSync(join(dir,name),'utf8'))}));
 console.log(JSON.stringify(auditer(charger(files)),null,1));
}
