import {joinLink} from './join.js';
import {drawCourt,drawNet,drawAvatar,drawBall,drawStrikeGuide} from './avatar.js';
import {strikeWindow} from './strike-window.js';
const strokes=[null,null];
const $=id=>document.getElementById(id);const c=$('court'),ctx=c.getContext('2d');let state=null,host=null;
let visual=[null,null],lastFrame=null;
function smoothPose(i,y,angle,dt){const prev=visual[i];if(!prev||prev.player!==state.players[i])return visual[i]={y,angle,player:state.players[i]};const a=1-Math.exp(-dt/18);prev.y+=a*(y-prev.y);prev.angle+=a*(angle-prev.angle);return prev;}
const post=async(path,data)=>{const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});if(!r.ok)throw Error((await r.json()).error);return r.json();};
fetch('/api/host').then(r=>{if(!r.ok)throw Error('Ouvrir depuis localhost sur le PC');return r.json();}).then(h=>{host=h;$('join').textContent='Scanne pour jouer · code '+h.pin+' · '+h.addresses[0];drawQr(joinLink(h.addresses[0],h.pin));}).catch(e=>$('join').textContent=e.message);
const es=new EventSource('/api/events');es.onmessage=e=>{state=JSON.parse(e.data);$('status').textContent='Serveur connecté';$('qr').classList.toggle('cache',state.phase!=='waiting');$('p0').textContent=state.players[0]||'Joueur 1';$('p1').textContent=state.players[1]||'Joueur 2';$('score').textContent=state.score.join(' : ');$('hint').textContent=state.phase==='waiting'?(state.mode==='solo'?'Connectez un téléphone — entraînement':'Connectez deux téléphones'):state.phase==='ready'?'Service : '+state.players[state.serve]:state.phase==='finished'?'🏆 '+state.players[state.winner]+' remporte le match !':'Renvoyez la balle au bon moment !';$('diagnostic').textContent=(state.mode==='solo'?'SOLO':'DUO')+' | '+state.inputs.map((v,i)=>'J'+(i+1)+': '+(v?'#'+v.seq+' '+v.kind+' / '+v.reason:'—')).join(' | ')+' | placement : '+(state.placement==='camera'?(state.bodyTracking?'caméra':'caméra perdue — assisté'):state.placement==='assist'?'assisté':'inclinaison')+(state.traceOn?' | ● SYNCHRO jeu':'')+(state.traceLog?' | jeu : '+state.traceLog.count+' fichiers'+(state.traceLog.error?' ⚠ '+state.traceLog.error:''):'')+(state.bodyLog?' | corps : '+state.bodyLog.count+' segments ('+state.bodyLog.at+')':'')+(state.captureLog?' | ● CAPTURES PC : '+state.captureLog.count+' (complètes '+state.captureLog.complete+') — dernière '+state.captureLog.last.at+' '+state.captureLog.last.label+' '+state.captureLog.last.motion+'/'+state.captureLog.last.orientation+(state.captureLog.last.complete?' ✔':' ⚠ flux manquant')+(state.captureLog.last.synced?' ⏱ synchro':' ⚠ non synchro'):'');};es.onerror=()=>$('status').textContent='Connexion perdue — reconnexion…';
$('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen().catch(e=>$('hint').textContent=e.message);for(const [id,clear] of [['reset',false],['clear',true]])$(id).onclick=()=>{if(host)post('/api/reset',{admin:host.admin,clear}).catch(e=>$('hint').textContent=e.message);};
for(const [id,mode] of [['solo','solo'],['multi','multi']])$(id).onclick=()=>{if(host)post('/api/reset',{admin:host.admin,mode}).catch(e=>$('hint').textContent=e.message);};
for(const mode of ['assist','tilt'])$(mode).onclick=()=>{if(host)post('/api/placement',{admin:host.admin,mode}).catch(e=>$('hint').textContent=e.message);};
function draw(now=performance.now()){
 const dt=lastFrame===null?16:Math.max(0,Math.min(100,now-lastFrame));lastFrame=now;drawCourt(ctx);
 if(state){
  const human=state.aiSlot===0?1:0,guide=$('timingGuide').checked&&state.mode==='solo'&&state.aiSlot!==null;
  const w=guide?strikeWindow(state,human):null;let cue='';
  if(guide&&state.phase==='ready'&&state.serve===human)cue='À toi de servir';
  else if(w?.active){drawStrikeGuide(ctx,state,human);cue=w.status==='early'?'PRÉPARE-TOI':w.status==='late'?'BALLE DÉPASSÉE':w.status==='lateral'?'AJUSTE TON PLACEMENT':'ZONE DE FRAPPE';}
  const timing=$('timing'),color=w?.status==='in_window'?'#dfff84':'#b8dce2';if(timing.textContent!==cue)timing.textContent=cue;if(timing.dataset.color!==color){timing.dataset.color=color;timing.style.color=color;}
  const players=state.players.map((name,i)=>{
   const previous=visual[i]?.y??state.paddles[i],p=smoothPose(i,state.paddles[i],state.poses[i]?.angle??0,dt);
   const event=state.strokes?.[i];if(!event)strokes[i]=null;else if(strokes[i]?.at!==event.at)strokes[i]={at:event.at,local:now,kind:event.kind};
   const cue=i!==state.aiSlot&&state.mode==='solo'&&state.placement==='camera'&&state.bodyTracking?state.bodyCue:null;
   return {i,lateral:p.y,angle:p.angle,hand:cue?.hand??'right',cameraArm:cue?.arm??null,strokeAge:strokes[i]?now-strokes[i].local:Infinity,walk:Math.max(-1,Math.min(1,(p.y-previous)/Math.max(1,dt))),shirt:i===0?'#42a8d7':'#e69a54',skin:i===0?'#b9825c':'#e1bb92',hair:i===0?'#222b35':'#51392d',name};
  });
  // Avant le service, la balle est dans la main du serveur ; près de J1 (contact), elle passe devant lui pour rester visible.
  const ball=state.phase==='ready'?{x:state.serve===0?110:850,y:visual[state.serve]?.y??state.paddles[state.serve]}:state.ball;
  if(players[1].name)drawAvatar(ctx,players[1]);if(ball.x>=480)drawBall(ctx,ball);drawNet(ctx);
  if(players[0].name)drawAvatar(ctx,players[0]);if(ball.x<480)drawBall(ctx,ball);
 }else drawNet(ctx);
 requestAnimationFrame(draw);
}draw();
// Q1 : QR code de la première adresse (Wi-Fi réel, C1), fond blanc et marge de 4 modules pour la lecture depuis le canapé.
function drawQr(text){const q=qrcode(0,'M');q.addData(text);q.make();const n=q.getModuleCount(),cell=Math.max(4,Math.floor(240/(n+8))),k=$('qr'),x=k.getContext('2d');k.width=k.height=(n+8)*cell;x.fillStyle='#fff';x.fillRect(0,0,k.width,k.height);x.fillStyle='#000';for(let r=0;r<n;r++)for(let col=0;col<n;col++)if(q.isDark(r,col))x.fillRect((col+4)*cell,(r+4)*cell,cell,cell);}
