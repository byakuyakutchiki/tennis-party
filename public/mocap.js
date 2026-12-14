import {JOINTS,BONES,calibrate,normalize,jointAngle,createTrial,virtualBall,targetFor,DURATION,CONTACT_MS,WINDOW_MS,RADIUS} from './mocap-core.js';
import {observedWorld,rigCalibration,rigPose,elbow3d,drawRig} from './human-rig.js';
let rigCal=null,rig=null,worldSamples=[],trail=[];
const $=id=>document.getElementById(id),video=$('video'),canvas=$('view'),ctx=canvas.getContext('2d');
let gen=0,stream=null,model=null,raf=0,active=false,starting=false,cal=null,points=null,normalized=null,lastFrame=-1,lastTime=null,trial=null,trialStart=0,calTimer=null,calSamples=[];
const say=t=>$('status').textContent=t;
function controls(){$('start').disabled=active||starting;$('stop').disabled=!active&&!starting;$('calibrate').disabled=!active||!points||!!trial||!!calTimer;$('trial').disabled=!active||!cal||!normalized||!!trial||!!calTimer;$('cancel').disabled=!trial;$('hand').disabled=!!trial;$('label').disabled=!!trial;}
function stop(){gen++;active=false;starting=false;cancelAnimationFrame(raf);clearTimeout(calTimer);calTimer=null;calSamples=[];worldSamples=[];rigCal=null;rig=null;trail=[];trial=null;stream?.getTracks().forEach(t=>t.stop());stream=null;video.srcObject=null;model?.close();model=null;cal=null;points=null;normalized=null;ctx.clearRect(0,0,1200,480);say('Caméra arrêtée.');$('metrics').textContent='En attente du corps.';$('result').textContent='Calibre-toi avant l’exercice.';controls();}
$('stop').onclick=stop;
$('start').onclick=async()=>{if(active||starting)return;starting=true;controls();const id=++gen;try{
 const vision=await import('/vision/vision_bundle.mjs'),wasm=await vision.FilesetResolver.forVisionTasks('/vision/wasm');
 const m=await vision.PoseLandmarker.createFromOptions(wasm,{baseOptions:{modelAssetPath:'/vision/pose_landmarker_lite.task',delegate:'CPU'},runningMode:'VIDEO',numPoses:1});
 if(id!==gen){m.close();return;}model=m;
 const s=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:640},height:{ideal:360},frameRate:{ideal:30}},audio:false});
 if(id!==gen){s.getTracks().forEach(t=>t.stop());return;}stream=s;video.srcObject=s;await video.play();if(id!==gen)return;
 active=true;starting=false;lastFrame=-1;lastTime=null;say('Place-toi face à la caméra et calibre le neutre.');controls();raf=requestAnimationFrame(loop);
 }catch(e){if(id===gen){stop();say('Caméra indisponible : '+e.message);}}};
const screen=p=>({x:600+p.x*74,y:302-p.y*74});
function line(a,b,color='#7de0be',width=3){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();}
function dot(p,r,color){ctx.fillStyle=color;ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2);ctx.fill();}
function skeleton(p,project){for(const [a,b] of BONES)if(p?.[a]&&p?.[b])line(project(p[a]),project(p[b]));for(const j of JOINTS)if(p?.[j])dot(project(p[j]),4,'#ffda65');}
function paint(now){ctx.fillStyle='#13262f';ctx.fillRect(0,0,1200,480);
 const w=Math.min(380,410*video.videoWidth/video.videoHeight),h=w*video.videoHeight/video.videoWidth,top=(480-h)/2;if(video.readyState>=2&&Number.isFinite(h)){ctx.save();ctx.translate(w,0);ctx.scale(-1,1);ctx.drawImage(video,0,top,w,h);ctx.restore();
 const visible={};for(const j of JOINTS)if(points?.[j]?.visibility>=.65)visible[j]=points[j];skeleton(visible,p=>({x:(1-p.x)*w,y:top+p.y*h}));}
 line({x:400,y:0},{x:400,y:480},'#48616a',1);line({x:800,y:0},{x:800,y:480},'#48616a',1);ctx.font='22px system-ui';ctx.fillStyle='#d5e8e2';ctx.fillText('Caméra — vue miroir',18,24);ctx.fillText('Repères — cible 2D',420,24);ctx.fillText('Gauche',420,456);ctx.fillText('Droite',730,456);ctx.fillText('Corps humain — estimation 3D',820,24);
 line(screen({x:-2,y:0}),screen({x:2,y:0}),'#48616a',1);skeleton(normalized,screen);
 if(trial){const age=now-trialStart,p=screen(trial.target);ctx.strokeStyle=Math.abs(age-CONTACT_MS)<=WINDOW_MS?'#e4ff7a':'#77928e';ctx.lineWidth=2;ctx.beginPath();ctx.arc(p.x,p.y,RADIUS*74,0,Math.PI*2);ctx.stroke();dot(screen(virtualBall(trial.target,age)),7,'#e4ff7a');}
 else if(cal){const tg=targetFor($('label').value,$('hand').value);if(tg){const p=screen(tg);ctx.setLineDash([6,6]);ctx.strokeStyle='#77928e';ctx.lineWidth=2;ctx.beginPath();ctx.arc(p.x,p.y,RADIUS*74,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);}}
 ctx.save();ctx.beginPath();ctx.rect(802,32,396,416);ctx.clip();drawRig(ctx,rig,{view:$('rigView').value,hand:$('hand').value,trail:trail.map(x=>x.p)});ctx.restore();if(!rig){ctx.fillStyle='#b8c6c8';ctx.font='20px system-ui';ctx.fillText('Rig non calibré ou suivi perdu',820,260);}
}
function median(a){return [...a].sort((x,y)=>x-y)[Math.floor(a.length/2)];}
$('calibrate').onclick=()=>{if(!active||trial||calTimer)return;calSamples=[];worldSamples=[];rigCal=null;rig=null;trail=[];say('Reste de face, au neutre, pendant 1,5 s.');calTimer=setTimeout(()=>{calTimer=null;const a=calSamples;calSamples=[];const nextRig=rigCalibration(worldSamples);worldSamples=[];if(a.length<15||a.some(x=>x.sign!==a[0].sign)||Math.max(...a.map(x=>x.scale))-Math.min(...a.map(x=>x.scale))>.035){cal=null;normalized=null;say('Calibration instable : recommence de face.');}else{cal={scale:median(a.map(x=>x.scale)),sign:a[0].sign,aspect:a[0].aspect};rigCal=nextRig;say(rigCal?'Repère et proportions calibrés. Choisis un geste.':'Repère 2D calibré ; rig 3D indisponible, recommence si nécessaire.');}controls();},1500);controls();};
$('trial').onclick=()=>{if(!cal||!normalized||trial)return;trialStart=performance.now();trial=createTrial($('label').value,$('hand').value,trialStart);$('result').textContent='Prépare ton geste : la balle approche de la cible.';controls();};
$('hand').onchange=()=>{trail=[];};
$('cancel').onclick=()=>{trial=null;$('result').textContent='Tentative annulée.';controls();};
function loop(now){if(!active)return;try{
 if(video.readyState>=2&&video.currentTime!==lastFrame){lastFrame=video.currentTime;const t=performance.now(),r=model.detectForVideo(video,t);points=r.landmarks[0]??null;const world=observedWorld(points,r.worldLandmarks?.[0]);
 if(calTimer){const a=calibrate(points,video.videoWidth/video.videoHeight);if(a){calSamples.push(a);if(world)worldSamples.push(world); }}
 normalized=normalize(points,cal);const hand=$('hand').value,i=hand==='left'?13:14,angle=jointAngle(normalized?.[i-2],normalized?.[i],normalized?.[i+2]);
 rig=rigPose(world,rigCal);const wrist=rig?.[i+2];if(!wrist)trail=[];else{trail.push({t,p:wrist});trail=trail.filter(x=>t-x.t<=650).slice(-32);}const a3=elbow3d(rig,hand);
 const fps=lastTime===null?0:1000/Math.max(1,t-lastTime);lastTime=t;$('metrics').textContent=(normalized?'Bassin suivi · coude '+(angle===null?'non suivi':Math.round(angle)+'°'):'Corps non calibré ou perdu')+' · coude 3D estimé '+(a3===null?'—':Math.round(a3)+'°')+' · '+Math.round(fps)+' analyses/s';
 if(trial)trial.update(normalized?.[i+2],t);
 }
 const t=performance.now();if(lastTime!==null&&t-lastTime>350){points=null;normalized=null;rig=null;trail=[];if(trial)trial.update(null,t);$('metrics').textContent='Suivi interrompu — aucune posture extrapolée.';}if(trial&&t-trialStart>DURATION){const r=trial.finish();trial=null;$('result').textContent=r.candidate?'Passage du poignet proche de la cible · écart temporel '+Math.round(r.candidate.dt)+' ms.':'Pas de passage détecté dans la zone/temps ('+r.frames+' mesures valides).';}
 paint(t);controls();raf=requestAnimationFrame(loop);
 }catch(e){stop();say('Erreur de suivi : '+e.message);}}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&(active||starting))stop();});window.addEventListener('pagehide',stop);controls();
