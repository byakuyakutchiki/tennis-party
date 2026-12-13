import {createCapture,append,summarize} from './capture.js';
const $=id=>document.getElementById(id);
let capture=null,start=0,timer=null,countdown=null,active=false,busy=false;
const screenAngle=()=>screen.orientation?.angle??window.orientation??null;
const status=t=>$('status').textContent=t;
const now=()=>performance.now()-start;
function marker(marker){if(active)append(capture,'marker',{marker,screenAngle:screenAngle()},now());}
const onMotion=e=>{if(active)append(capture,'motion',e,now());};
const onOrientation=e=>{if(active)append(capture,'orientation',e,now());};
const onRotate=()=>marker('screen-change');
function controls(){const recording=active||busy;$('start').disabled=recording;$('label').disabled=recording;$('hand').disabled=recording;$('stop').disabled=!recording;$('neutral').disabled=!active;$('save').disabled=recording||!capture;$('discard').disabled=recording||!capture;}
function finish(reason='Capture terminée'){clearTimeout(countdown);clearInterval(timer);if(active){marker('stop');window.removeEventListener('devicemotion',onMotion);window.removeEventListener('deviceorientation',onOrientation);window.removeEventListener('orientationchange',onRotate);}active=false;busy=false;controls();if(capture){try{const s=summarize(capture);$('counts').textContent='Motion : '+s.motion.count+' ('+(s.motion.hz?.toFixed(1)??'—')+' Hz), orientation : '+s.orientation.count+' ('+(s.orientation.hz?.toFixed(1)??'—')+' Hz).';if(!s.motion.count||!s.orientation.count)reason+=' — flux incomplet, vérifier permissions.';}catch{reason+=' — aucune mesure.';}}status(reason);}
$('start').onclick=async()=>{if(active||busy)return;if(capture&&!confirm('Remplacer la capture non effacée ?'))return;capture=null;busy=true;controls();try{if(!isSecureContext)throw Error('HTTPS reconnu requis');if(!window.DeviceMotionEvent||!window.DeviceOrientationEvent)throw Error('Capteurs indisponibles');const req=[DeviceMotionEvent,DeviceOrientationEvent].filter(x=>typeof x.requestPermission==='function').map(x=>x.requestPermission());if((await Promise.all(req)).some(x=>x!=='granted'))throw Error('Permission refusée');if(!busy)return;const label=$('label').value,hand=$('hand').value;status('Prépare-toi : 3 secondes.');countdown=setTimeout(()=>{if(!busy)return;capture=createCapture({label,hand,durationMs:label==='noise'?60000:5000,screenAngle:screenAngle()});start=performance.now();active=true;busy=false;controls();marker('start');window.addEventListener('devicemotion',onMotion);window.addEventListener('deviceorientation',onOrientation);window.addEventListener('orientationchange',onRotate);status('ENREGISTREMENT — effectue le geste maintenant');timer=setInterval(()=>{if(now()>=capture.durationMs){finish();return;}$('counts').textContent=Math.ceil((capture.durationMs-now())/1000)+' s · '+capture.events.length+' événements';},100);},3000);}catch(e){finish(e.message);}};
$('stop').onclick=()=>finish('Capture arrêtée');
$('neutral').onclick=()=>marker('neutral');
$('discard').onclick=()=>{capture=null;$('counts').textContent='';status('Capture effacée');controls();};
$('save').onclick=()=>{if(!capture||active||busy)return;const a=document.createElement('a');const url=URL.createObjectURL(new Blob([JSON.stringify(capture)],{type:'application/json'}));a.href=url;a.download='tennis-g0-'+capture.label+'-'+Date.now()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&(active||busy))finish('Capture interrompue : écran masqué');});
controls();
