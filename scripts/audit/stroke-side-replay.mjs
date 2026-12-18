// Offline only: replays the LIVE phone feature module (public/stroke-features.js) on real
// play-*.json captures. Reports coverage, emission delay after the rotation peak and the
// phone-side evidence. Labels: only the a-posteriori declaration of a forehand-only block
// (annotations-*.json); everything else is unlabelled and NOT a recognition rate.
import {readFileSync,readdirSync} from 'node:fs';
import {join,resolve,basename} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createStrokeFeatures,verticality} from '../../public/stroke-features.js';
import {phoneEvidence,THRESHOLDS} from '../../public/stroke-classifier.js';
export function replayCapture(capture){
 const f=createStrokeFeatures(),out=[],swings=capture.events.filter(e=>e.kind==='marker'&&e.marker==='swing'&&e.info==='envoi').map(e=>e.t);
 for(const e of capture.events){if(e.kind!=='motion')continue;const r=f.update({t:e.t,acceleration:e.acceleration,accelerationIncludingGravity:e.gravity,rotationRate:e.rotation});if(r)out.push(r);}
 for(const r of out)r.g1=swings.filter(t=>t>=r.start-40&&t<=r.end).length;
 return out;
}
const quant=(a,p)=>{const s=a.filter(Number.isFinite).sort((x,y)=>x-y);return s.length?Math.round(s[Math.floor((s.length-1)*p)]*100)/100:null;};
export function summarize(rows,hand='right'){
 const done=rows.filter(r=>!r.partial),big=done.filter(r=>r.peakRotation>=500),side=r=>phoneEvidence(r,hand)?.side;
 const count=a=>({forehandSide:a.filter(r=>side(r)===1).length,backhandSide:a.filter(r=>side(r)===-1).length,undecided:a.filter(r=>side(r)===0).length,noGravity:a.filter(r=>side(r)===null).length});
 return {gestures:rows.length,partial:rows.length-done.length,cut:done.filter(r=>r.cut).length,withG1:done.filter(r=>r.g1>0).length,
  g1OnSmallRotation:done.filter(r=>r.g1>0&&r.peakRotation<THRESHOLDS.noStroke).length,
  emitAfterPeakMs:{p50:quant(done.map(r=>r.end-r.peak),.5),p90:quant(done.map(r=>r.end-r.peak),.9)},
  peakAfterStartMs:{p50:quant(done.map(r=>r.peak-r.start),.5),p90:quant(done.map(r=>r.peak-r.start),.9)},
  all:count(done),large:{n:big.length,...count(big),verticality:{p10:quant(big.map(verticality),.1),p50:quant(big.map(verticality),.5),p90:quant(big.map(verticality),.9)}}};
}
function scan(root){const files=[];for(const e of readdirSync(root,{withFileTypes:true})){const p=join(root,e.name);if(e.isDirectory())files.push(...scan(p));else if(e.isFile()&&/^play-.*\.json$/i.test(e.name))files.push(p);}return files;}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const root=process.argv[2];if(!root)throw Error('Usage: node scripts/audit/stroke-side-replay.mjs <captures>');
 const declared=new Set(readdirSync(resolve(root)).filter(f=>/^annotations-.*\.json$/.test(f)).flatMap(f=>{const a=JSON.parse(readFileSync(join(resolve(root),f),'utf8'));return /^forehand/.test(a.label)?a.files:[];}));
 const rows={declared:[],other:[]};let files=0;
 for(const f of scan(resolve(root))){files++;const c=JSON.parse(readFileSync(f,'utf8'));rows[declared.has(basename(f))?'declared':'other'].push(...replayCapture(c));}
 console.log(JSON.stringify({files,note:'Module téléphone réel rejoué hors ligne. Bloc « coups droits déclarés » = déclaration a posteriori de Ludovic, pas une étiquette par geste. Le reste est non étiqueté : aucun taux de reconnaissance.',forehandDeclared:summarize(rows.declared),unlabelled:summarize(rows.other)},null,1));
}
