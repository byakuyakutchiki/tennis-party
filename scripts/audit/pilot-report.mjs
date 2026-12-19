// P1.4.1 pilot report, built ONLY from files written on the PC (trial manifests + game traces).
// Ground truth = the label of each server trial; predictions = 'classified' trace events joined
// to their gesture by the server gesture id (older traces: the identical peak time, same number).
// Same closing rule as the TV (drill.js trialOutcome): an event known after the trial result was
// written is late and never credited. Trials without any event are counted. Aggregates only.
// Usage: node scripts/audit/pilot-report.mjs <captures>
import {readFileSync,readdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {drillWindow,trialOutcome,summarizeDrill,STROKE_LABELS,PILOT} from '../../public/drill.js';
const quant=(a,p)=>{const s=a.filter(Number.isFinite).sort((x,y)=>x-y);return s.length?Math.round(s[Math.floor((s.length-1)*p)]):null;};
const dist=a=>({n:a.filter(Number.isFinite).length,p50:quant(a,.5),p95:quant(a,.95)});
const TERMINAL=['complete','incomplete','cancelled','error'];
// Phone segments: offset change between the segment header and its later 'clock' markers (ms).
// The trial coverage uses the header; this measures how far that can drift, it does not correct it.
export function clockShifts(phones=[]){
 const shifts=[];for(const c of phones){const h=c?.clock?.offset;if(!Number.isFinite(h))continue;let m=0;
  for(const e of c.events??[])if(e.kind==='marker'&&e.marker==='clock'){const o=Number(String(e.info).split(';')[0]);if(Number.isFinite(o))m=Math.max(m,Math.abs(o-h));}shifts.push(m);}
 return {segments:shifts.length,...dist(shifts),max:shifts.length?Math.round(Math.max(...shifts)*10)/10:null};
}
export function pilotReport({manifests,events,phones=[]}){
 // Last written manifest per trial wins (preflight first, terminal later).
 const trials=new Map();for(const m of manifests)if(m?.kind==='trial'&&m.profile==='drill'){const old=trials.get(m.trialId);if(!old||TERMINAL.includes(m.status)||!TERMINAL.includes(old.status))trials.set(m.trialId,m);}
 const gestures=events.filter(e=>e.kind==='gesture'),classified=events.filter(e=>e.kind==='classified'),swings=events.filter(e=>e.kind==='swing');
 // <.2 is in MILLISECONDS: gestureAt is the very peak value echoed by the TV, not a tolerance.
 const predicted=g=>(g.id?classified.find(c=>c.gestureId===g.id):null)??classified.find(c=>!c.gestureId&&Number.isFinite(c.gestureAt)&&Number.isFinite(g.peak)&&Math.abs(c.gestureAt-g.peak)<.2)??null;
 const results=[],shadow={strokeTrials:0,strokeFired:0,noiseTrials:0,noiseFired:0,leadToPeakMs:[],afterOnsetMs:[]},windows=[];
 // The TV only counts a gesture once classified (knownAt = classification time); unclassified ones are listed.
 const g=gestures.filter(x=>x.peak!==null).map(x=>{const c=predicted(x);return {id:x.id,peak:x.peak,predicted:c?.predicted??'unknown',classified:!!c,knownAt:c?.t??null,trialId:c?.gestureTrialId??null,confidence:c?.confidence??null,rotation:x.features?.peakRotation,requestId:x.requestId,shadow:x.shadow,start:x.start};});
 const classifiedG=g.filter(x=>x.classified),s=swings.map(x=>({t:x.detectAt??x.t,reason:x.reason,requestId:x.requestId,knownAt:x.t}));
 for(const m of [...trials.values()].sort((a,b)=>(a.started??a.created)-(b.started??b.created))){
  const phases=m.phaseMs?Object.entries(m.phaseMs):undefined,window=Number.isFinite(m.started)?drillWindow(m.started,phases):null;
  const terminal=TERMINAL.includes(m.status),closedAt=terminal&&Number.isFinite(m.recordedAt)?m.recordedAt:null;if(window)windows.push(window.gesture);
  const unattributed=window?gestures.filter(x=>x.peak===null&&x.arrival>=window.gesture[0]&&x.arrival<=window.end+1500&&!(closedAt!==null&&x.arrival>closedAt)).length:0;
  const inW=x=>window&&x.peak>=window.gesture[0]&&x.peak<=window.gesture[1];
  const r=trialOutcome({label:m.label,status:terminal?m.status:'pending',window,gestures:classifiedG,swings:s,unattributed,unclassified:g.filter(x=>inW(x)&&!x.classified).length,closedAt});
  r.trialId=m.trialId;r.unclassified=g.filter(x=>inW(x)&&!x.classified).length;r.trialMismatch=classifiedG.filter(x=>inW(x)&&x.trialId&&x.trialId!==m.trialId).length;results.push(r);
  // Shadow candidate (450 °/s): would it have fired in this trial? Measured, never applied.
  if(window&&r.status==='complete'){const inG=g.filter(inW),fired=inG.filter(x=>Number.isFinite(x.shadow));
   if(STROKE_LABELS.includes(m.label)){shadow.strokeTrials++;if(fired.length)shadow.strokeFired++;}else if(m.label==='noise'){shadow.noiseTrials++;if(fired.length)shadow.noiseFired++;}
   for(const x of fired){shadow.leadToPeakMs.push(x.peak-x.shadow);shadow.afterOnsetMs.push(x.shadow-x.start);}}
 }
 const timing={swingDetectToServerMs:dist(swings.filter(x=>Number.isFinite(x.detectAt)).map(x=>x.t-x.detectAt)),swingClockUncertaintyMs:dist(swings.map(x=>x.uncertainty)),
  gestureClockUncertaintyMs:dist(gestures.map(x=>x.uncertainty)),classifiedAfterPeakMs:dist(classified.filter(x=>Number.isFinite(x.gestureAt)).map(x=>x.t-x.gestureAt)),
  undatedSwings:swings.filter(x=>!Number.isFinite(x.detectAt)).length,undatedGestures:gestures.filter(x=>x.peak===null).length};
 const sources={};for(const c of classified)sources[c.sources??'?']=(sources[c.sources??'?']??0)+1;
 // Events outside every trial window (between trials, free play) are listed, never assigned.
 const out=t=>Number.isFinite(t)&&!windows.some(([a,b])=>t>=a&&t<=b),outside={gestures:classifiedG.filter(x=>out(x.peak)).length,swings:s.filter(x=>out(x.t)).length};
 // Programme of the session (PILOT): trials never started or never completed are listed, never erased.
 const programme={};for(const l of [...new Set(PILOT)]){const expected=PILOT.filter(x=>x===l).length,att=results.filter(r=>r.label===l),complete=att.filter(r=>r.status==='complete').length;
  programme[l]={expected,attempts:att.length,complete,replays:Math.max(0,att.length-expected),missingComplete:Math.max(0,expected-complete)};}
 programme.total=Object.values(programme).reduce((o,p)=>{for(const k in p)o[k]=(o[k]??0)+p[k];return o;},{});
 const keys=['trialId','label','status','predicted','classification','correct','jointCorrect','validable','noTrigger','gestures','strokeGestures','swings','swingRequests','swingsAccepted','swingsRefused','duplicate','falseTriggers','missedSwing','missedServe','clockMissing','late','unclassified','trialMismatch'];
 return {summary:summarizeDrill(results),programme,outside,trials:results.map(r=>Object.fromEntries(keys.map(k=>[k,r[k]]))),
  shadow:{...shadow,leadToPeakMs:dist(shadow.leadToPeakMs),afterOnsetMs:dist(shadow.afterOnsetMs)},timing:{...timing,phoneOffsetShiftMs:clockShifts(phones)},sources};
}
export function loadCaptures(root){
 const files=readdirSync(root).filter(f=>f.endsWith('.json')),read=f=>JSON.parse(readFileSync(join(root,f),'utf8'));
 const other=files.filter(f=>!/^(trial|game|body)-/.test(f)).map(read).filter(c=>c?.clock&&Array.isArray(c.events));
 return {manifests:files.filter(f=>f.startsWith('trial-')).map(read),events:files.filter(f=>f.startsWith('game-')).flatMap(f=>read(f).events??[]),phones:other};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const root=process.argv[2];if(!root)throw Error('Usage: node scripts/audit/pilot-report.mjs <captures>');
 console.log(JSON.stringify({note:'Rapport agrégé : vérité terrain = étiquette de chaque essai serveur ; aucune image ni donnée corporelle. Taux sur les essais évaluables (n) ET sur les essais planifiés (rateOfPlanned). Non-frappe : absence de frappe G1 (noTrigger, côté jeu) distincte de la classification. Frontière de clôture : la TV date avec son horloge estimée, le rapport avec l’arrivée de la trace (quelques ms).',...pilotReport(loadCaptures(resolve(root)))},null,1));
}
