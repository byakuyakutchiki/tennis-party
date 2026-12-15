import {pelvis,createBodyTracker,stableSample,armCue} from './body.js';
import {createBodyRecorder} from './body-rec.js';
import {createClockSync,fetchServerTime} from './clock.js';
const $=id=>document.getElementById(id),video=$('video'),canvas=$('preview'),ctx=canvas.getContext('2d'),tracker=createBodyTracker();
let generation=0,stream=null,model=null,raf=0,host=null,current=null,points=null,refs={},active=false,enabled=false,sending=false,lastSend=0,lastVideo=-1,lastFrame=0,lastInfer=0,lost=false,starting=false,calTimer=null,history=[],lastValid=0;
const status=s=>$('status').textContent=s;
// S1 : enregistrement synchronisé des articulations (sans image) + trace du jeu côté serveur, sur l'horloge du serveur.
const sync=createClockSync({fetchTime:fetchServerTime});
let guided=null,trialBusy=false,trialPollBusy=false,lastTrialCut=0,trialVersion=0,trialError='';
const rec=createBodyRecorder({send:body=>post('/api/body-capture',body),timebase:()=>guided&&performance.now()-(sync.get()?.at??-Infinity)>20000?null:sync.get(),meta:()=>({hand:guided?.hand??$('hand').value,calibration:refs.cal??null,trialId:guided?.id}),
 render:r=>{$('recStatus').textContent=(r.on?'● REC articulations : '+r.current+' images en cours':'Enregistrement arrêté.')+' · écrits sur le PC : '+r.sent+' segments, '+r.frames+' images'+(r.queue?' · en attente '+r.queue:'')+(r.error?' · ⚠ '+r.error:'');}});
let recBusy=false;
// Démarrage abandonné si la caméra s'arrête pendant le recalage ou l'ouverture de la trace (génération changée).
async function recStart(){if(rec.state().on||!active||recBusy)return;recBusy=true;controls();const id=generation;let traced=false;
 try{const c=await sync.sync();if(!c)throw Error('horloge du PC indisponible');if(id!==generation||!active)return;
  await post('/api/trace',{on:true});traced=true;if(id!==generation||!active){await post('/api/trace',{on:false}).catch(()=>{});return;}
  rec.start();$('rec').textContent='■ Arrêter l’enregistrement';status('Enregistrement synchronisé en cours (horloge du PC ±'+(c.rtt/2).toFixed(1)+' ms).');}
 catch(e){if(traced)post('/api/trace',{on:false}).catch(()=>{});status('Enregistrement impossible : '+e.message);}finally{recBusy=false;controls();}}
// Arrêt : le dernier segment corps est envoyé et confirmé avant de fermer la trace du jeu ; le bilan réel est affiché.
async function recStop(){if(!rec.state().on||recBusy)return;recBusy=true;rec.stop();$('rec').textContent='● Enregistrer articulations + jeu';controls();try{
 for(let i=0;i<50&&(rec.state().queue.length||rec.state().busy);i++)await new Promise(r=>setTimeout(r,100));
 const left=rec.state().queue.length;let d=null,err=null;try{d=await post('/api/trace',{on:false});}catch(e){err=e.message;}
 status(left||err?'⚠ Arrêt incomplet : '+[left?left+' segment(s) corps non confirmé(s)':'',err??''].filter(Boolean).join(' · '):'Enregistrement arrêté : corps '+rec.state().sent+' segment(s) confirmé(s), jeu '+d.files+' fichier(s).');}finally{recBusy=false;controls();}}
// Bail : sans signe de vie de cette page pendant 15 s (fermeture brutale), le serveur ferme lui-même la trace du jeu.
setInterval(()=>{if(rec.state().on)post('/api/trace',{on:true,beat:true}).catch(()=>{});},5000);
setInterval(()=>{if(rec.state().on)sync.sync();rec.tick();},10000);
const post=async(path,data)=>{if(!host)throw Error('Hôte indisponible');const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({admin:host.admin,...data}),signal:AbortSignal.timeout(2000)});const d=await r.json();if(!r.ok)throw Error(d.error||'HTTP '+r.status);return d;};
function controls(){trialControls();const fresh=active&&current&&performance.now()-current.at<250&&!calTimer;$('start').disabled=active||starting;$('stop').disabled=!active&&!starting;$('center').disabled=!fresh;$('left').disabled=!fresh||refs.center===undefined;$('right').disabled=!fresh||refs.left===undefined;$('enable').disabled=!fresh||!refs.cal||enabled;$('assist').disabled=!host;$('rec').disabled=!active&&!rec.state().on||recBusy;}
async function stop(){generation++;await recStop();clearTimeout(calTimer);calTimer=null;active=false;starting=false;const was=enabled;enabled=false;cancelAnimationFrame(raf);stream?.getTracks().forEach(t=>t.stop());stream=null;video.srcObject=null;model?.close();model=null;current=null;points=null;refs={};history=[];tracker.reset();if(was)try{await post('/api/placement',{mode:'assist'});}catch{}status('Caméra arrêtée.');controls();}
$('stop').onclick=stop;
$('rec').onclick=()=>rec.state().on?recStop():recStart();
$('start').onclick=async()=>{if(active||starting)return;starting=true;controls();const id=++generation;try{
 if(!isSecureContext||!navigator.mediaDevices?.getUserMedia)throw Error('Ouvre le laboratoire sur localhost dans Chrome/Edge.');
 host=await fetch('/api/host').then(r=>{if(!r.ok)throw Error('PC hôte uniquement');return r.json();});
 const vision=await import('/vision/vision_bundle.mjs');
 const wasm=await vision.FilesetResolver.forVisionTasks('/vision/wasm');
 const m=await vision.PoseLandmarker.createFromOptions(wasm,{baseOptions:{modelAssetPath:'/vision/pose_landmarker_lite.task',delegate:'CPU'},runningMode:'VIDEO',numPoses:1});
 if(id!==generation){m.close();return;}model=m;
 const s=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:640},height:{ideal:360},frameRate:{ideal:30}},audio:false});
 if(id!==generation){s.getTracks().forEach(t=>t.stop());return;}stream=s;video.srcObject=s;await video.play();if(id!==generation)return;
 active=true;starting=false;lastVideo=-1;lastFrame=0;lastSend=0;lastInfer=0;lost=false;history=[];lastValid=performance.now();status('Caméra active — calibre le centre, puis gauche/droite.');controls();raf=requestAnimationFrame(loop);
 }catch(e){if(id===generation){await stop();status('Caméra indisponible : '+e.message+' — vérifier les ressources locales MediaPipe et la permission.');}}};
const edges=[[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24],[23,25],[25,27],[24,26],[26,28]];
function draw(){ctx.drawImage(video,0,0,canvas.width,canvas.height);if(!points)return;ctx.strokeStyle='#7dff8d';ctx.fillStyle='#ffda65';ctx.lineWidth=3;for(const [a,b] of edges){const p=points[a],q=points[b];if(p?.visibility>.5&&q?.visibility>.5){ctx.beginPath();ctx.moveTo(p.x*canvas.width,p.y*canvas.height);ctx.lineTo(q.x*canvas.width,q.y*canvas.height);ctx.stroke();}}for(const i of [11,12,13,14,15,16,23,24,25,26,27,28]){const p=points[i];if(p?.visibility>.5){ctx.beginPath();ctx.arc(p.x*canvas.width,p.y*canvas.height,4,0,Math.PI*2);ctx.fill();}}}
async function transmit(p,arm=null,at=null){if(!enabled||sending)return;sending=true;try{await post('/api/body',p===null?{lost:true}:{position:p,arm,hand:$('hand').value,at});}catch(e){enabled=false;status('Envoi interrompu : '+e.message+' — retour assisté après expiration.');}finally{sending=false;controls();}}
function loop(t){if(!active)return;try{
 if(video.readyState>=2&&video.currentTime!==lastVideo){lastVideo=video.currentTime;const begin=performance.now();const result=model.detectForVideo(video,begin);lastInfer=performance.now()-begin;points=result.landmarks[0]??null;const p=pelvis(points);current=p?{...p,at:performance.now()}:null;if(p){history.push({x:p.x,t:current.at});while(history.length&&current.at-history[0].t>1000)history.shift();}const v=tracker.update(points,begin);rec.add(begin,result.landmarks[0],result.worldLandmarks?.[0]);draw();const fps=lastFrame?1000/(begin-lastFrame):0;lastFrame=begin;
 $('axis').textContent=(p?'Bassin x '+p.x.toFixed(3)+' · confiance '+Math.round(p.confidence*100)+' %':'Bassin non suivi')+(v?' · '+(v.position<-.1?'GAUCHE':v.position>.1?'DROITE':'CENTRE')+' '+v.position.toFixed(2):'')+' · '+fps.toFixed(0)+' i/s · inférence '+lastInfer.toFixed(0)+' ms · main '+$('hand').value;
 if(v)lastValid=t;if(enabled&&t-lastSend>=50){if(v){lastSend=t;lost=false;transmit(v.position,armCue(points,refs.cal,$('hand').value),begin);}else if(!lost&&t-lastValid>=350){lastSend=t;lost=true;transmit(null);}}
 }controls();raf=requestAnimationFrame(loop);
 }catch(e){stop().then(()=>status('Erreur de suivi : '+e.message));}}
function sample(key){const m=stableSample(history,performance.now());if(m.error){status(m.error);controls();return false;}refs[key]=m.x;rec.mark('calibration-'+key);if(key==='center'){delete refs.left;delete refs.right;delete refs.cal;tracker.reset();}else if(key==='left'){delete refs.right;delete refs.cal;tracker.reset();}else try{refs.cal=tracker.calibrate(refs.center,refs.left,refs.right);status('Calibration prête : vérifie les flèches avant activation.');}catch(e){delete refs.cal;status(e.message);controls();return false;}controls();return true;}
for(const key of ['center','left','right'])$(key).onclick=()=>{if(calTimer)return;if(enabled){enabled=false;post('/api/placement',{mode:'assist'}).catch(()=>{});}const label={center:'au centre',left:'à TA gauche',right:'à TA droite'}[key];status('Dans 3 s : reste '+label+' sans bouger.');calTimer=setTimeout(()=>{calTimer=null;if(!current||performance.now()-current.at>=250){status('Bassin non suivi : recommence cette étape.');controls();return;}if(sample(key)&&key!=='right')status('Repère '+label+' enregistré.');},3000);controls();};
$('enable').onclick=async()=>{if(!refs.cal||!active||enabled)return;try{await post('/api/placement',{mode:'camera'});enabled=true;lost=false;status('Placement caméra actif (solo).');}catch(e){status(e.message);}controls();};
$('assist').onclick=async()=>{enabled=false;try{await post('/api/placement',{mode:'assist'});status('Placement assisté.');}catch(e){status(e.message);}controls();};
// M1: no auto-start of camera or REC. A distinct status area keeps cue and proof visible.
const trialLive=t=>t&&!['complete','incomplete','cancelled','error'].includes(t.phase);
function trialControls(){
 $('trialPrepare').disabled=!active||!rec.state().on||recBusy||trialBusy||!!guided;
 $('trialStart').disabled=!active||!rec.state().on||recBusy||trialBusy||!guided?.ready;
 $('trialCancel').disabled=trialBusy||!guided;
 $('trialLabel').disabled=!!guided;$('trialMode').disabled=!!guided;$('hand').disabled=!!guided;
}
function applyTrial(t){
 const next=trialLive(t)?t:null,changed=next?.id!==guided?.id;guided=next;
 if(rec.state().on&&(changed||guided&&performance.now()-lastTrialCut>=2000)){rec.cut();lastTrialCut=performance.now();}
 const cues={preflight:t?.ready?'PRÊT — lance l’essai':'VÉRIFICATION DES 3 FLUX',countdown:'PRÉPARE-TOI — '+Math.ceil((t?.remainingMs??0)/1000),neutral:'AU NEUTRE',prepare:'ARME TON GESTE',hit:'FRAPPE !',recover:'TERMINE TON GESTE',settling:'VÉRIFICATION DES FICHIERS',complete:'CAPTURE COMPLÈTE',incomplete:'CAPTURE INCOMPLÈTE',cancelled:'ESSAI ANNULÉ',error:'ERREUR D’ENREGISTREMENT'};
 if(t?.label==='rest')for(const k of ['prepare','hit','recover'])cues[k]='RESTE IMMOBILE';
 if(t?.label==='noise')for(const k of ['prepare','hit','recover'])cues[k]='DÉPLACE-TOI SANS FRAPPER';
 const cue=$('trialCue'),message=t?cues[t.phase]??'En attente':'En attente';if(cue.textContent!==message)cue.textContent=message;cue.dataset.phase=t?.phase??'idle';cue.dataset.ready=String(!!t?.ready);
 $('trialEvidence').textContent=t?'Téléphone : '+t.counts.motion+' mouv. / '+t.counts.orientation+' orient. · Corps : '+t.counts.body+' images valides · Jeu : '+t.counts.game+' états confirmés':'Téléphone — · Corps — · Jeu —';
 $('trialResult').textContent=trialError|| (t?.result?(t.result.reason??'Trois flux présents et synchronisés')+' · '+t.result.coverageMs+' ms communes · '+t.result.swings+' commande(s) de frappe.':'');
 const quality=$('trialQuality'),coverage=t?.result?.phaseCoverage;quality.hidden=!coverage||!Object.keys(coverage).length;quality.textContent=coverage?Object.entries({neutral:'Neutre',prepare:'Préparation',hit:'Frappe',recover:'Fin du geste'}).map(([k,label])=>label+' '+(coverage[k]??0)+' %').join(' · '):'';
 trialControls();
}
async function trialAction(action){
 if(trialBusy)return;trialBusy=true;trialVersion++;trialError='';trialControls();
 try{const d=await post('/api/trial',{action,trialId:guided?.id,label:$('trialLabel').value,hand:$('hand').value,mode:$('trialMode').value});applyTrial(d.trial);}
 catch(e){trialError='⚠ '+e.message;$('trialResult').textContent=trialError;}finally{trialBusy=false;trialControls();}
}
$('fullCamera').onclick=()=>document.fullscreenElement?document.exitFullscreen().catch(e=>status(e.message)):document.documentElement.requestFullscreen().catch(e=>status(e.message));
$('trialPrepare').onclick=()=>trialAction('prepare');$('trialStart').onclick=()=>trialAction('start');$('trialCancel').onclick=()=>trialAction('cancel');
setInterval(async()=>{if(!host||trialBusy||trialPollBusy)return;trialPollBusy=true;const version=trialVersion;
 try{const d=await post('/api/trial',{action:'status'});if(version===trialVersion&&!trialBusy)applyTrial(d.trial);}catch(e){if(guided){$('trialCue').textContent='⚠ Connexion essai perdue';$('trialCue').dataset.phase='disconnected';$('trialStart').disabled=true;}}finally{trialPollBusy=false;}
},350);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&(active||starting))stop();});window.addEventListener('pagehide',()=>{if(rec.state().on&&host)navigator.sendBeacon('/api/trace',new Blob([JSON.stringify({admin:host.admin,on:false})],{type:'application/json'}));generation++;active=false;stream?.getTracks().forEach(t=>t.stop());model?.close();});controls();
