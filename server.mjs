import {createIntentTransport} from './intent-transport.mjs';
import {createRacketJournal} from './racket-journal.mjs';
import {headToPower} from './public/intensity-law.js';
import {createTrials,validId} from './trial.mjs';
import {strikeWindow} from './public/strike-window.js';
import {resolveContact,deliverable,separates,racketAt,CONTACT_DEFAULTS} from './public/contact-resolver.js';
import {solveOutgoing} from './public/outgoing-law.js';
import {courtPoint} from './public/court3d.js';
import {roomFresh,launchRoom,roomBase,roomLine,SERVICE_HALF,BALL_SIZES} from './public/room-rules.js';
import {validFeatures} from './public/stroke-features.js';
import http from 'node:http';import https from 'node:https';import {readFileSync,writeFileSync,mkdirSync,readdirSync} from 'node:fs';import {validate as validateCapture} from './public/capture.js';import {validateBody} from './public/body-rec.js';import {randomBytes,timingSafeEqual} from 'node:crypto';import {networkInterfaces} from 'node:os';import {pathToFileURL,fileURLToPath} from 'node:url';import {execFileSync} from 'node:child_process';import {resolve,sep} from 'node:path';import dgram from 'node:dgram';import {newGame,reset,swingResult,pose,record,tick,snapshot,setPlacement,bodyPosition} from './engine.mjs';
const files={'/':['screen.html','text/html'],'/classic':['screen.html','text/html'],'/play':['play.html','text/html'],'/play.js':['play.js','text/javascript'],'/play.css':['play.css','text/css'],'/room-tracking.js':['room-tracking.js','text/javascript'],'/room-rules.js':['room-rules.js','text/javascript'],'/ball-physics.js':['ball-physics.js','text/javascript'],'/court3d.js':['court3d.js','text/javascript'],'/athlete-model.js':['athlete-model.js','text/javascript'],'/athlete-garments.js':['athlete-garments.js','text/javascript'],'/pose-pipeline.js':['pose-pipeline.js','text/javascript'],'/pose-worker.js':['pose-worker.js','text/javascript'],'/athlete3d.js':['athlete3d.js','text/javascript'],'/controller':['controller.html','text/html'],'/style.css':['style.css','text/css'],'/screen.js':['screen.js','text/javascript'],'/controller.js':['controller.js','text/javascript'],'/motion.js':['motion.js','text/javascript'],'/pose.js':['pose.js','text/javascript'],'/body.js':['body.js','text/javascript'],'/body-rec.js':['body-rec.js','text/javascript'],'/clock.js':['clock.js','text/javascript'],'/avatar.js':['avatar.js','text/javascript'],'/strike-window.js':['strike-window.js','text/javascript'],'/swing-gate.js':['swing-gate.js','text/javascript'],'/stroke-features.js':['stroke-features.js','text/javascript'],'/stroke-classifier.js':['stroke-classifier.js','text/javascript'],'/sync-diag.js':['sync-diag.js','text/javascript'],'/drill.js':['drill.js','text/javascript'],'/training.js':['training.js','text/javascript'],'/string-contact.js':['string-contact.js','text/javascript'],'/timeline.js':['timeline.js','text/javascript'],'/view-time.js':['view-time.js','text/javascript'],'/contact-resolver.js':['contact-resolver.js','text/javascript'],'/mocap':['mocap.html','text/html'],'/mocap.js':['mocap.js','text/javascript'],'/mocap-core.js':['mocap-core.js','text/javascript'],'/human-rig.js':['human-rig.js','text/javascript'],'/athlete-skin.js':['athlete-skin.js','text/javascript'],'/rig-alignment.js':['rig-alignment.js','text/javascript'],'/display-motion.js':['display-motion.js','text/javascript'],'/camera':['camera.html','text/html'],'/camera.js':['camera.js','text/javascript'],'/join.js':['join.js','text/javascript'],'/racket-peak.js':['racket-peak.js','text/javascript'],'/rec.js':['rec.js','text/javascript'],'/diagnostic':['diagnostic.html','text/html'],'/diagnostic.js':['diagnostic.js','text/javascript'],'/capture.js':['capture.js','text/javascript'],'/qrcode.js':['qrcode.cjs','text/javascript']};
const token=()=>randomBytes(24).toString('hex');
// Version proof (Ludovic, 20/12): the code THIS server really serves — commit of its folder, local modifications of the
// served files, version name given by basculer.ps1 (TP_VERSION) and start time. Shown on the TV and the phone; a page
// still running an older code after a switch sees the id change and asks to be reloaded.
export const BUILD=(()=>{const dir=fileURLToPath(new URL('.',import.meta.url)),git=a=>{try{return execFileSync('git',['-C',dir,...a],{encoding:'utf8',timeout:3000,stdio:['ignore','pipe','ignore']}).trim();}catch{return null;}};
 const commit=git(['rev-parse','--short=7','HEAD'])??'inconnu',dirty=!!git(['status','--porcelain','--','public','server.mjs','engine.mjs']),started=new Date().toISOString();
 return Object.freeze({version:process.env.TP_VERSION||'dev',commit,dirty,started,id:commit+(dirty?'+modifié':'')+'@'+started});})();
// C1 : adresse de la route par défaut (Wi-Fi/Ethernet réel) en tête, avant VPN, VM et WSL. connect() UDP n'envoie aucun paquet.
export const primaryAddress=()=>new Promise(r=>{const s=dgram.createSocket('udp4');s.on('error',()=>{s.close();r(null);});s.connect(53,'192.0.2.1',()=>{const a=s.address().address;s.close();r(a);});});
export const orderAddresses=(list,primary)=>[...new Set(list)].sort((a,b)=>(b===primary)-(a===primary));
export function createApp({pin=String(randomBytes(4).readUInt32BE()%900000+100000),tls=null,port=3000,captures=new URL('./captures/',import.meta.url),recBeatMs=25000,intentObservation=false,expIntensity=false,expFace=false,clock={now:()=>performance.now()}}={}){
 // Étape 1 (0122-C/0123-G): ONE clock for the whole server — routes, ticks, trace, trials, freshness. Default: the wall
 // clock, unchanged. A test may inject {now, manual:true}: then no timer runs and app.tick() advances the game explicitly.
 const nowMs=()=>clock.now();
 const g=newGame(),sessions=[null,null],streams=new Set();if(expIntensity===true)g.exp={intensity:true};let serial=0;const admin=token();
 // Disabled by default, not exposed by the CLI. Errors cannot change the legacy hit decision.
 let obsFault=false,obs=intentObservation===true?createIntentTransport(g,{eligible:i=>g.placement==='room'&&g.mode==='solo'&&g.aiSlot===1-i&&!!sessions[i]&&!g.training?.contact&&!trace&&!phoneRecOn()&&!trials.active()}):null;
 const observe=(method,...args)=>{if(!obs)return null;try{return obs[method](...args);}catch{obsFault=true;try{obs.close();}catch{}obs=null;return null;}};
 // P2.0 (0175-C) : journal passif des rapports de pic de la raquette, seulement avec le journal passif (TP_INTENT_OBS=1).
 const racketJ=obs?createRacketJournal():null;
 const observationMeta=()=>obs?{intentObservation:observe('meta')}:{};
 // 0126-G §1: /api/pose budget per player SLOT, on server arrival time only (never the phone's clock): kept across
 // leave/join, reset and option toggling, so none of them refills it. Used as a token bucket under « Contact tamis ».
 const poseBudget=[0,1].map(()=>({tokens:8,at:-Infinity}));
 const roster=()=>{g.players=sessions.map(s=>s?.name??null);g.aiSlot=null;if(g.mode==='solo'&&sessions.filter(Boolean).length===1){g.aiSlot=sessions[0]?1:0;g.players[g.aiSlot]='Coach IA';}reset(g);observe('reset');};
 const send=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
 // P1.4 diagnostic side channel (server clock t, timed swings, phone racket frame, gesture features).
 // Never read by the engine: score, hit rule and ball are unchanged.
 const diag={swings:[],gestures:[],racket:[null,null]},diagPush=(k,e)=>{diag[k]=[...diag[k],e].slice(-8);};
 // P1.6.3 lot A (0110-G, 0112-C/0113-G): optional « contact tamis », solo training with ball only. Append-only histories on
 // the server clock; the stroke only opens a candidate; the MOVING string bed decides, once, and only if the decision can
 // reach the screen before it shows the contact. Off: nothing here runs and the P1.6.1 arbitration is unchanged.
 const contact={arm:[],racket:[],anchor:[],ball:[],decisions:[],candidates:[],epoch:0,seq:0,grip:null};
 // 0138-G: instant of a coach feed between two ticks (the next tick flies the ball from there) and the last capped tick
 // (published so that the screen keeps the interval as a hole). « Contact tamis » only.
 let feedAt=-Infinity,cappedAt=-Infinity;
 const contactOn=()=>!!g.training?.contact&&g.placement==='room'&&g.aiSlot!==null;
 const contactReset=()=>{for(const k of ['arm','racket','anchor','ball','candidates'])contact[k]=[];contact.grip=null;contact.accepted=null;delete g.contactEvent;delete g.bounceEvents;delete g.bounceSeq;};
 const trimOld=(a,now)=>{while(a.length&&a[0].t<now-2500)a.shift();};
 const vec3=v=>Array.isArray(v)&&v.length===3&&v.every(x=>Number.isFinite(x)&&Math.abs(x)<5);
 // capped: this tick simulated less than the wall time elapsed (50 ms dt cap under load): the interval since the previous
 // tick is not ballistic in wall time — marked, never a new ball path (no new epoch), never read by the resolver.
 // A1 (0135-C/0136-G): the bounce events of the surface flight (room-rules) are attached to the current ball path and
 // recorded for the judge as exact segment starts (bounce) or path ends (end); one inside a capped interval is marked —
 // a hole for the judge, never an exact frame on the screen.
 function contactBounces(capped){
  for(const e of g.bounceEvents??[]){if(e.epoch!==undefined)continue;e.epoch=contact.epoch;if(capped)e.capped=true;
   contact.ball.push({t:e.t,x:e.x,y:e.y,z:e.z,...(e.end?e.vBefore:e.vAfter),bounces:e.bounces,hitter:e.hitter,phase:'playing',epoch:contact.epoch,bounce:true,...(e.end?{end:true}:{}),...(capped?{capped:true}:{})});}
 }
 function contactTrack(now,capped=false){
  if(!contactOn())return;
  contactBounces(capped);
  // A contact accepted between two ticks but AFTER the last one: applied now that the state has passed t_c.
  if(contact.accepted){const {c,r}=contact.accepted;contact.accepted=null;contactApply(c,r,now,now);}
  const h=1-g.aiSlot,b=g.ball,prev=contact.ball.at(-1);
  // A new ball path (feed, point, reset, anything not ballistic) starts a new epoch: nothing is ever read across it.
  if(prev){const dt=(now-prev.t)/1000;if(g.phase!==prev.phase||b.hitter!==prev.hitter||!capped&&b.bounces===prev.bounces&&Math.hypot(b.x-(prev.x+prev.vx*dt),b.y-(prev.y+prev.vy*dt))>1)contact.epoch++;}
  // A tick at the very instant of a bounce event adds nothing to it (the event is the exact state there).
  if(!(prev&&prev.t===now&&prev.epoch===contact.epoch))contact.ball.push({t:now,x:b.x,y:b.y,z:b.z,vx:b.vx,vy:b.vy,vz:b.vz,bounces:b.bounces,hitter:b.hitter,phase:g.phase,epoch:contact.epoch,...(capped?{capped:true}:{})});
  const a=courtPoint(roomLine(g,h),g.paddles[h]);contact.anchor.push({t:now,a:[a[0],0,a[2]]});
  for(const k of ['arm','racket','anchor','ball'])trimOld(contact[k],now);
  contactResolve(now);
 }
 function contactArm(list,now){
  for(const s of list.slice(0,16)){if(!s||!Number.isFinite(s.t)||s.t>now+5||s.t<now-2000||!vec3(s.wrist)||!vec3(s.elbow))continue;const last=contact.arm.at(-1);if(last&&s.t<=last.t)continue;contact.arm.push({t:s.t,wrist:s.wrist,elbow:s.elbow,received:now});}
  contactResolve(now);
 }
 function contactDecide(c,status,now,extra={}){
  contact.candidates=contact.candidates.filter(x=>x!==c);const h=1-g.aiSlot,reason=status==='contact'?'return':'contact_'+status;
  const dec={status,requestId:c.requestId,epoch:c.epoch,tDec:r1(now),...extra};contact.decisions=[...contact.decisions,dec].slice(-20);
  record(g,h,'swing',reason);
  diagPush('swings',{requestId:c.requestId,slot:h,reason,status:null,arrival:r1(c.arrival),detect:r1(c.detect),uncertainty:c.uncertainty,contact:{t:Number.isFinite(extra.t)?r1(extra.t):null,assisted:!!extra.assisted}});
  traceEvent({kind:'contact',...dec});
 }
 const headVelocityAt=(r,args,now)=>{const p={...CONTACT_DEFAULTS,...args.params},o={arm:args.arm,racket:args.racket,anchor:args.anchor,side:args.side,now,params:p},a=racketAt(r.t-p.velocityMs,o),b=racketAt(r.t+p.velocityMs,o);return a.missing||b.missing?null:b.geo.head.map((x,k)=>(x-a.geo.head[k])*1000/(2*p.velocityMs));};
 function contactResolve(now){
  if(!contactOn())return;const h=1-g.aiSlot,side=h===0?1:-1,{D,margin}=g.training.contact,radius=g.training.contact.radius??BALL_SIZES.visible;
  for(const c of [...contact.candidates]){
   const args={arm:contact.arm,racket:contact.racket,anchor:contact.anchor,ball:contact.ball,epoch:c.epoch,side,radius,cand:c,params:{margin}};
   // Pass over (new epoch) before a decision: the ball path of the candidate is complete, but the camera frames and phone
   // samples of its window may still be on their way — wait for them like any candidate (the resolver closes the window
   // itself after `wait`), then judge; a contact found that late is never applied.
   if(c.epoch!==contact.epoch){const r=resolveContact({...args,now});if(r.status==='pending')continue;contactDecide(c,r.status==='contact'?'late':r.status,now,{t:r.t,reasons:r.reasons,...(Number.isFinite(r.minDistance)?{minDistance:Math.round(r.minDistance*1000)/1000}:{})});continue;}
   const r=resolveContact({...args,now});
   // P3 lot 3 (TP_EXP_FACE) : vitesse de la tête AU CONTACT, mêmes données et même instant que la décision (jamais une image arrivée après).
   if(expFace===true&&r.status==='contact')r.headVelocity=headVelocityAt(r,args,now);
   if(r.status==='pending')continue;
   if(r.status!=='contact'){contactDecide(c,r.status,now,{t:r.t,reasons:r.reasons,...(Number.isFinite(r.minDistance)?{minDistance:Math.round(r.minDistance*1000)/1000}:{})});continue;}
   // The game state represents the LAST TICK (`last`), not this instant: a contact after it waits for the next tick.
   if(r.t>last){contact.candidates=contact.candidates.filter(x=>x!==c);contact.accepted={c,r};continue;}
   contactApply(c,r,now,last);
  }
 }
 // Applies one accepted contact: decision time tDec (when it becomes visible), state time stateT (the tick the state is at).
 function contactApply(c,r,tDec,stateT){
  const h=1-g.aiSlot,{D}=g.training.contact;
  if(!deliverable(r.t,tDec,D,CONTACT_DEFAULTS.delta)){contactDecide(c,'late',tDec,{t:r.t});return;}
  // 0138-G: never a replay through an interval the server only partly simulated (capped) either.
  if(c.epoch!==contact.epoch||g.phase!=='playing'||g.ball.bounces!==r.ball.bounces||contact.ball.some(b=>b.t>r.t&&(b.epoch!==c.epoch||b.bounces!==r.ball.bounces||b.capped))){contactDecide(c,'discontinuity',tDec,{t:r.t});return;}
  // P3 lot 3 (TP_EXP_FACE) : sortie selon la face et le geste au contact ; refus explicite, jamais de repli silencieux sur la loi visée/puissance.
  const face=expFace===true?solveOutgoing({ball:r.ball,normal:r.normal,headVelocity:r.headVelocity,slot:h,power:c.power}):null;
  if(face&&!face.ok){contactDecide(c,face.reason==='données'?'unobservable':'angle',tDec,{t:r.t,reasons:['loi de la face : '+face.reason]});return;}
  const probe={ball:{...r.ball,hitter:g.ball.hitter},phase:'playing'};if(face)probe.ball={...probe.ball,...face.velocity,bounces:0,hitter:h};else launchRoom(probe,h,c.aim,c.power,'return');
  if(!separates(r,probe.ball)){contactDecide(c,'angle',tDec,{t:r.t});return;}
  // Accepted: the ball restarts from ITS OWN CENTRE at t_c with the current launch law (lot A); the same integrator as every
  // tick brings it to the state time. Never a second tick: the incoming path after t_c is replaced, not added to.
  g.ball={...r.ball,hitter:g.ball.hitter};if(face){g.ball={...g.ball,...face.velocity,bounces:0,hitter:h};g.phase='playing';}else launchRoom(g,h,c.aim,c.power,'return');const start={...g.ball};
  // A1 (0136-G §2): the new path gets its epoch BEFORE the replay, so whatever the replay produces belongs to it.
  contact.epoch++;
  contact.ball.push({t:r.t,x:start.x,y:start.y,z:start.z,vx:start.vx,vy:start.vy,vz:start.vz,bounces:start.bounces,hitter:start.hitter,phase:'playing',epoch:contact.epoch});
  // tick's `now` only serves the body freshness check (a body posted after the last tick must not look future): real now.
  // Its t0 is the SIMULATION time of the replayed step (0136-G §1: never replace now by it), for dating bounce events.
  for(let tt=r.t;tt<stateT-.01&&g.phase==='playing';){const dt=Math.min(.05,(stateT-tt)/1000);tick(g,dt,nowMs(),tt);contactBounces(false);tt+=dt*1000;}
  g.lastHit[h]=tDec;g.strokes[h]={seq:++g.strokeSeq,at:tDec,kind:'return'};
  // 0117-G: exact centre and instant (no 2.5 mm rounding), plus the bed geometry the server judged at t_c (court metres)
  // — a REFERENCE for checking the drawn frame, never used to move the drawn racket.
  const R5=a=>a.map(x=>Math.round(x*1e5)/1e5);
  g.contactEvent={seq:++contact.seq,t:r.t,x:start.x,y:start.y,z:start.z,vx:start.vx,vy:start.vy,vz:start.vz,epoch:contact.epoch,assisted:r.assisted,face:r.face,radius:g.training.contact.radius??BALL_SIZES.visible,ref:{head:R5(r.geo.head),u:R5(r.geo.u),axis:R5(r.geo.axis),v:R5(r.geo.v)},...(face?{law:{kind:'face',azimuthDeg:Math.round(face.azimuthDeg*10)/10,elevationDeg:Math.round(face.elevationDeg*10)/10,clamped:face.clamped}}:{})};
  // Other open candidates of the same pass (a second stroke) are closed as duplicates — never the accepted one itself.
  for(const o of [...contact.candidates])if(o!==c)contactDecide(o,'duplicate',tDec);
  contactDecide(c,'contact',tDec,{t:r.t,assisted:r.assisted,headToward:Math.round(r.headToward*100)/100,epoch:contact.epoch});
  broadcast();
 }
 const validClock=c=>c&&Number.isFinite(c.offset)&&Number.isFinite(c.rtt)&&c.rtt>=0&&c.rtt<=1000?{offset:c.offset,rtt:c.rtt}:null;
 const broadcast=()=>{const data='data: '+JSON.stringify({...snapshot(g),t:r1(nowMs()),ballAt:r1(contactOn()&&feedAt>last?feedAt:last),...(contactOn()?{ballEpoch:contact.epoch,...(Number.isFinite(cappedAt)?{ballCappedAt:r1(cappedAt)}:{})}:{}),diag,build:BUILD.id,...observationMeta()})+'\n\n';for(const s of streams){if(s.writableLength>65536){s.destroy();streams.delete(s);}else s.write(data);}};
 const equal=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length===b.length&&Buffer.byteLength(a)===Buffer.byteLength(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
 // Hôte local : adresse de bouclage ET nom d'hôte de bouclage (une page tierce qui fait pointer son domaine sur 127.0.0.1 est refusée).
 const local=req=>['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)&&/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(req.headers.host??'');
 // S1 : enregistrement synchronisé. Tout est daté à l'horloge du serveur (performance.now) ; les appareils s'y recalent par /api/time.
 // La trace du jeu (balle, raquettes, arrivées des poses, du corps et des frappes) n'existe que pendant un enregistrement lancé depuis le PC.
 let trace=null;
 // 0090-G: phone REC is an explicit server state: the phone declares it before recording and beats every 10 s.
 const phoneRecOn=()=>sessions.some(s=>s&&nowMs()-(s.recBeat??-Infinity)<recBeatMs);
 const r1=x=>Math.round(x*10)/10;
 const writeJson=(prefix,id,data)=>{mkdirSync(captures,{recursive:true});if(readdirSync(captures).length>=1000)throw Object.assign(Error('Dossier captures plein (1000)'),{status:507});const name=prefix+'-'+new Date().toISOString().replace(/[-:]/g,'').replace('T','-').slice(0,15)+'-'+id+'.json',body=JSON.stringify(data);writeFileSync(new URL(name,captures),body);if(readFileSync(new URL(name,captures),'utf8')!==body)throw Error('Relecture du fichier différente');return name;};
 const trials=createTrials({write:writeJson,clock:nowMs});
 const traceEvent=e=>{if(trace){const tr=trials.context();trace.events.push({t:r1(nowMs()),...(tr??{}),...e});}};
 // Un échec d'écriture garde les données en mémoire pour le vidage suivant et s'affiche sur la TV et au retour de l'arrêt.
 const traceFlush=()=>{if(!trace||!trace.samples.length&&!trace.events.length)return true;const {samples,events,t0}=trace;
  try{const file=writeJson('game',randomBytes(8).toString('hex'),{schema:1,kind:'game',clock:'server',t0:r1(t0),samples,events});trials.game(samples,file);trace.samples=[];trace.events=[];trace.t0=nowMs();trace.files++;trace.error=null;g.traceLog={count:(g.traceLog?.count??0)+1,at:new Date().toLocaleTimeString('fr-FR'),error:null};console.log(`[trace] ${file} samples=${samples.length} events=${events.length}`);return true;}
  catch(e){trace.error=e.message;g.traceLog={...(g.traceLog??{count:0}),error:e.message};console.error('[trace] ÉCHEC '+e.message);return false;}};
 const traceStop=()=>{if(!trace)return {files:0,error:null};traceFlush();trials.cancelActive('Trace du jeu arrêtée');const out={files:trace.files,error:trace.error};trace=null;g.traceOn=false;return out;};
 const handler=async(req,res)=>{try{
 const u=new URL(req.url,'http://local');const p=u.pathname==='/'&&local(req)?'/play':u.pathname;res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
 if(req.method==='GET'&&['/play','/play.js','/play.css','/room-tracking.js','/court3d.js','/athlete3d.js','/athlete-model.js','/athlete-garments.js','/pose-pipeline.js','/pose-worker.js','/camera','/camera.js','/mocap','/mocap.js','/mocap-core.js','/human-rig.js','/athlete-skin.js','/rig-alignment.js','/display-motion.js'].includes(p)&&!local(req))return send(res,403,{error:'PC hôte uniquement'});
 if(req.method==='GET'&&p.startsWith('/vision/')){
  if(!local(req))return send(res,403,{error:'PC hôte uniquement'});
  const relative=p.slice('/vision/'.length);
  // Only explicitly named local MediaPipe runtime/model resources. No general file serving.
  if(!/^(vision_bundle\.mjs|pose_landmarker_lite\.task|wasm\/vision_wasm_(internal|nosimd_internal|module_internal)\.(js|wasm))$/.test(relative))return send(res,404,{error:'Ressource inconnue'});
  let bytes;try{bytes=readFileSync(new URL('./local-vision/'+relative,import.meta.url));}catch{return send(res,404,{error:'Ressource MediaPipe locale absente'});}
  res.writeHead(200,{'Content-Type':relative.endsWith('.wasm')?'application/wasm':relative.endsWith('.task')?'application/octet-stream':'text/javascript','Cache-Control':'no-store'});return res.end(bytes);
 }
 // C14 : MediaPipe embarque un journal d'usage envoyé à odml.pa.googleapis.com (toutes les 60 s et à l'arrêt). La page caméra n'a le droit de joindre que ce serveur.
 if(req.method==='GET'&&['/play','/camera','/mocap','/pose-worker.js'].includes(p))res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; img-src 'self' data: blob:; media-src 'self' blob: mediastream:; style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; frame-ancestors 'self'");
 if(req.method==='GET'&&files[p]){const [f,m]=files[p];res.writeHead(200,{'Content-Type':m+'; charset=utf-8','Cache-Control':'no-store'});return res.end(readFileSync(new URL('./public/'+f,import.meta.url)));}
 if(req.method==='GET'&&p==='/favicon.ico'){res.writeHead(204);return res.end();}
 // 0177-G lot 1 : version du code RÉELLEMENT chargé par le téléphone (module évalué une fois au chargement de la page).
 if(req.method==='GET'&&p==='/build.js'){res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-store'});return res.end('export const LOADED_BUILD='+JSON.stringify(BUILD)+';');} // C2 : plus de 404 dans la console
 if(req.method==='GET'&&p==='/api/time')return send(res,200,{t:nowMs()});
 if(req.method==='GET'&&p==='/api/health')return send(res,200,{ok:true,version:'0.2.0',secure:!!tls,build:BUILD});
 if(req.method==='GET'&&p==='/api/host'){if(!local(req))return send(res,403,{error:'PC hôte uniquement'});const addresses=orderAddresses(Object.values(networkInterfaces()).flat().filter(a=>a.family==='IPv4'&&!a.internal).map(a=>a.address),await primaryAddress()).map(a=>`${tls?'https':'http'}://${a}:${server.address()?.port??port}/controller`);return send(res,200,{pin,admin,addresses});}
 if(req.method==='GET'&&p==='/api/events'){if(streams.size>=24)return send(res,503,{error:'Trop de connexions'});res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache','Connection':'keep-alive'});streams.add(res);res.on('close',()=>streams.delete(res));return broadcast();}
 // C8 : réception des captures G0 depuis la manette (Wi-Fi local, joueur connecté uniquement). Écrites dans captures/ (exclu de Git), jamais renvoyées.
 if(req.method==='POST'&&p==='/api/capture'){if(!req.headers['content-type']?.startsWith('application/json'))return send(res,415,{error:'JSON requis'});const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>4e6){res.setHeader('Connection','close');send(res,413,{error:'Capture trop volumineuse'});req.resume();setTimeout(()=>req.destroy(),2000).unref();return;}/* C10 : lire la fin avant de fermer, sinon le client reçoit une coupure au lieu du 413 */chunks.push(chunk);}let d;try{d=JSON.parse(Buffer.concat(chunks));}catch{return send(res,400,{error:'JSON invalide'});}const sender=sessions.find(s=>s&&equal(d?.token,s.token));
  // 0089-G: free training records nothing. A phone segment sent meanwhile is refused (the phone keeps it in its
  // queue and resends it after the training: nothing is deleted).
  if(sender&&g.training)return send(res,409,{error:'Entraînement libre en cours sur la TV : rien n’est enregistré (segment gardé sur le téléphone)'});
  if(!sender)return send(res,403,{error:'Rejoins la partie avant d’envoyer'});try{validateCapture(d.capture);}catch(e){return send(res,400,{error:e.message});}mkdirSync(captures,{recursive:true});if(readdirSync(captures).length>=1000)return send(res,507,{error:'Dossier captures plein (1000)'});const id=typeof d.id==='string'&&/^[0-9a-f]{16}$/.test(d.id)?d.id:randomBytes(8).toString('hex');const motion=d.capture.events.filter(e=>e.kind==='motion').length,orientation=d.capture.events.filter(e=>e.kind==='orientation').length;
 // C9 : renvoi après échec réseau = même id → pas de doublon. Le fichier est relu après écriture : « écrit » veut dire relu et identique.
 const dup=readdirSync(captures).find(f=>f.endsWith('-'+id+'.json'));if(dup&&d.capture.trialId){const saved=readFileSync(new URL(dup,captures),'utf8');if(saved!==JSON.stringify(d.capture))return send(res,409,{error:'Identifiant déjà utilisé'});trials.phone(d.capture,dup,sender.serial);}
 if(dup)return send(res,200,{ok:true,file:dup,events:d.capture.events.length,motion,orientation,complete:motion>0&&orientation>0,duplicate:true});
 const name=d.capture.label+'-'+new Date().toISOString().replace(/[-:]/g,'').replace('T','-').slice(0,15)+'-'+id+'.json',body=JSON.stringify(d.capture);writeFileSync(new URL(name,captures),body);if(readFileSync(new URL(name,captures),'utf8')!==body)return send(res,500,{error:'Relecture du fichier différente'});
 trials.phone(d.capture,name,sender.serial);const complete=motion>0&&orientation>0;g.captureLog={count:(g.captureLog?.count??0)+1,complete:(g.captureLog?.complete??0)+(complete?1:0),last:{label:d.capture.label,motion,orientation,complete,synced:!!d.capture.clock,at:new Date().toLocaleTimeString('fr-FR')}};console.log(`[capture] ${name} motion=${motion} orientation=${orientation} ${complete?'COMPLÈTE':'INCOMPLÈTE'} ${d.capture.clock?'synchro rtt='+d.capture.clock.rtt.toFixed(1)+'ms':'NON SYNCHRO'} ${body.length} o`);broadcast();
 return send(res,200,{ok:true,file:name,events:d.capture.events.length,motion,orientation,complete});}
 if(req.method==='POST'&&p==='/api/body-capture'){if(!local(req))return send(res,403,{error:'PC hôte uniquement'});if(!req.headers['content-type']?.startsWith('application/json'))return send(res,415,{error:'JSON requis'});const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>4e6){res.setHeader('Connection','close');send(res,413,{error:'Capture trop volumineuse'});req.resume();setTimeout(()=>req.destroy(),2000).unref();return;}chunks.push(chunk);}
  let d;try{d=JSON.parse(Buffer.concat(chunks));}catch{return send(res,400,{error:'JSON invalide'});}if(!equal(d?.admin,admin))return send(res,403,{error:'PC hôte uniquement'});try{validateBody(d.capture);}catch(e){return send(res,400,{error:e.message});}
  const id=typeof d.id==='string'&&/^[0-9a-f]{16}$/.test(d.id)?d.id:randomBytes(8).toString('hex');mkdirSync(captures,{recursive:true});const dup=readdirSync(captures).find(f=>f.endsWith('-'+id+'.json'));if(dup&&d.capture.trialId){const saved=readFileSync(new URL(dup,captures),'utf8');if(saved!==JSON.stringify(d.capture))return send(res,409,{error:'Identifiant déjà utilisé'});trials.body(d.capture,dup);}
  if(dup)return send(res,200,{ok:true,file:dup,frames:d.capture.frames.length,duplicate:true});
  let file;try{file=writeJson('body',id,d.capture);}catch(e){return send(res,e.status??500,{error:e.message});}trials.body(d.capture,file);g.bodyLog={count:(g.bodyLog?.count??0)+1,frames:d.capture.frames.length,at:new Date().toLocaleTimeString('fr-FR')};console.log(`[corps] ${file} images=${d.capture.frames.length}`);broadcast();return send(res,200,{ok:true,file,frames:d.capture.frames.length});}
 if(req.method!=='POST'||!['/api/join','/api/swing','/api/pose','/api/reset','/api/leave','/api/placement','/api/body','/api/trace','/api/trial','/api/trial-phone','/api/room-feed','/api/gesture','/api/diag-label','/api/practice','/api/rec','/api/warmup-results',...(obs?['/api/intent-features','/api/racket-peak','/api/phone-diag']:[])].includes(p))return send(res,404,{error:'Route inconnue'});
 if(!req.headers['content-type']?.startsWith('application/json'))return send(res,415,{error:'JSON requis'});
 let body='';for await(const chunk of req){body+=chunk;if(Buffer.byteLength(body)>2048){return send(res,413,{error:'Trop volumineux'});}}let d;try{d=JSON.parse(body);}catch{return send(res,400,{error:'JSON invalide'});}if(!d||typeof d!=='object'||Array.isArray(d))return send(res,400,{error:'Objet requis'});
 if(p==='/api/trial-phone'){const sender=sessions.find(s=>s&&equal(d.token,s.token));if(!sender)return send(res,403,{error:'Session invalide'});const tr=trials.player(sender.serial);return send(res,200,{trial:tr?{id:tr.id,label:tr.label,hand:tr.hand,mode:tr.mode,phase:tr.phase}:null});}
 if(p==='/api/trial'){
  if(!local(req)||!equal(d.admin,admin))return send(res,403,{error:'PC hôte uniquement'});
  try{
   if(d.action==='status')return send(res,200,{trial:trials.view()});
   if(d.action==='cancel')return send(res,200,{trial:trials.cancel(d.trialId)});
   if(!trace||trace.error)return send(res,409,{error:'Démarre REC articulations + jeu'});
   if(d.action==='prepare'&&g.training)return send(res,409,{error:'Entraînement libre en cours : clique « Retour » avant une séance de mesure'});
   if(d.action==='prepare'){const slot=sessions.findIndex(Boolean);if(slot<0||sessions.filter(Boolean).length!==1)return send(res,409,{error:'M1 : une seule manette connectée'});mkdirSync(captures,{recursive:true});if(readdirSync(captures).length>=960)return send(res,507,{error:'Dossier captures presque plein'});return send(res,200,{trial:trials.prepare({label:d.label,hand:d.hand,mode:d.mode,slot,serial:sessions[slot].serial,profile:d.profile==='drill'?'drill':'m1',bust:d.bust===true})});}
   if(d.action==='start')return send(res,200,{trial:trials.start(d.trialId)});
   return send(res,400,{error:'Action inconnue'});
  }catch(e){return send(res,e.status??500,{error:e.message});}
 }
 if(p==='/api/trace'){if(!local(req)||!equal(d.admin,admin))return send(res,403,{error:'PC hôte uniquement'});if(typeof d.on!=='boolean')return send(res,400,{error:'on attendu'});if(d.on&&!trace&&g.training)return send(res,409,{error:'Entraînement libre en cours : il n’enregistre rien. Clique « Retour » avant d’enregistrer'});if(d.on){if(!trace&&d.beat===true)return send(res,409,{error:'Aucune trace ouverte',on:false});if(!trace){mkdirSync(captures,{recursive:true});if(readdirSync(captures).length>=990)return send(res,507,{error:'Dossier captures presque plein'});const now=nowMs();trace={started:now,t0:now,beat:now,samples:[],events:[],files:0,error:null};g.traceOn=true;g.traceLog={count:g.traceLog?.count??0,error:null};}else trace.beat=nowMs();broadcast();return send(res,200,{ok:true,on:true});}
  const out=traceStop();broadcast();return send(res,out.error?500:200,{ok:!out.error,on:false,...out});}
 // P1.4b: requested label (ground truth) vs candidate output, written to the game trace only.
 if(p==='/api/diag-label'){if(!local(req)||!equal(d.admin,admin))return send(res,403,{error:'PC hôte uniquement'});const known=['forehand','backhand','serve','smash','no_stroke','unknown'];const contact=d.contact&&['lateral','height'].every(k=>Number.isFinite(d.contact[k])&&Math.abs(d.contact[k])<=20)?{lateral:r1(d.contact.lateral*100),height:r1(d.contact.height*100)}:null;if(!(d.requested==='none'||known.includes(d.requested))||!known.includes(d.predicted)||!Number.isFinite(d.confidence)||d.confidence<0||d.confidence>1||!Number.isInteger(d.index)||d.index<0||d.index>999||!validId(d.series))return send(res,400,{error:'Étiquette invalide'});const ev=d.evidence&&typeof d.evidence==='object'?Object.fromEntries(['upRate','verticality','maxY','cameraSide','uncertainty'].map(k=>[k,Number.isFinite(d.evidence[k])&&Math.abs(d.evidence[k])<=1e4?r1(d.evidence[k]*100)/100:null])):null,sources=['fusion','phone','camera','camera+context','context','none'].includes(d.sources)?d.sources:null;
  traceEvent({kind:d.requested==='none'?'classified':'series',series:d.series,index:d.index,requested:d.requested,predicted:d.predicted,confidence:d.confidence,...(sources?{sources}:{}),...(ev?{evidence:ev}:{}),...(contact?{contactCm:contact}:{}),...(Number.isFinite(d.gestureAt)?{gestureAt:r1(d.gestureAt)}:{}),...(validId(d.requestId)?{requestId:d.requestId}:{}),...(validId(d.gestureId)?{gestureId:d.gestureId}:{}),...(validId(d.gestureTrialId)?{gestureTrialId:d.gestureTrialId}:{})});return send(res,200,{ok:true,traced:!!trace});}
 // P1.5 solo training: start/stop and a ball presented by the coach. Host PC only; never during a measured trial.
 // Échauffement avec le coach (Claude, 0174-C) : bilan agrégé du journal passif par coup DEMANDÉ — hôte seulement, rien d'identifiant.
 if(p==='/api/warmup-results'){if(!local(req)||!equal(d.admin,admin))return send(res,403,{error:'PC hôte uniquement'});const s=observe('stats');return send(res,200,{enabled:!!s,warmup:s?.warmup??null,racket:racketJ?.stats()??null,phone:sessions.map(x=>x?.phoneDiag?{...x.phoneDiag,ageMs:Math.round(nowMs()-x.phoneDiag.at)}:null)});}
 if(p==='/api/practice'){if(!local(req)||!equal(d.admin,admin))return send(res,403,{error:'PC hôte uniquement'});if(g.placement!=='room'||g.aiSlot===null)return send(res,409,{error:'Clique sur « Nouveau solo 3D »'});if(trials.active())return send(res,409,{error:'Une séance de mesure est en cours'});
  const human=1-g.aiSlot,kinds=['forehand','backhand','serve','smash'],WARMUP=['lob','drive','smash'];
  if(d.action==='stop'){observe('reset');contactReset();if(g.training){delete g.training;g.depths[g.aiSlot]=roomBase(g.aiSlot);if(g.phase==='playing'){g.ball={x:480,y:270,z:0,vx:0,vy:0,vz:0,bounces:0,hitter:null};g.phase='ready';}}broadcast();return send(res,200,{ok:true});}
  if(d.action==='start'){if(!kinds.includes(d.kind)||typeof d.ball!=='boolean'||d.slow!==undefined&&typeof d.slow!=='boolean'||d.warmup!==undefined&&(!WARMUP.includes(d.warmup)||d.ball!==true||d.contact!==undefined))return send(res,400,{error:'Exercice invalide'});
   const ct=d.contact;if(ct!==undefined){if(!ct||typeof ct!=='object'||!Number.isFinite(ct.D)||ct.D<0||ct.D>150||ct.margin!==undefined&&!(Number.isFinite(ct.margin)&&ct.margin>=0&&ct.margin<=.08)||ct.size!==undefined&&!Object.hasOwn(BALL_SIZES,ct.size))return send(res,400,{error:'Option contact invalide'});
    if(d.ball!==true||!['forehand','backhand','smash'].includes(d.kind))return send(res,400,{error:'Le contact au tamis demande un entraînement avec balle (coup droit, revers ou smash)'});}
   // Never mixed with a recording: an active PC trace or phone REC blocks the free training (nothing is stopped for him).
   if(trace)return send(res,409,{error:'Enregistrement PC en cours : arrête-le (« Arrêter l’enregistrement ») pour t’entraîner sans enregistrer'});
   if(phoneRecOn())return send(res,409,{error:'Enregistrement du téléphone en cours : arrête-le sur le téléphone pour t’entraîner sans enregistrer'});if(g.phase==='finished')return send(res,409,{error:'Relance le match'});
   // P1.6a « Balle lente »: the coach feeds from his service line, with a slower real ballistic ball.
   observe('reset');const slow=d.ball&&d.slow===true;g.training={kind:d.kind,ball:d.ball,slow,last:null,...(d.warmup?{warmup:d.warmup}:{}),...(ct!==undefined?{contact:{D:ct.D,margin:ct.margin??CONTACT_DEFAULTS.margin,radius:BALL_SIZES[ct.size??'visible']}}:{})};contactReset();g.depths[g.aiSlot]=slow?480+(g.aiSlot===1?1:-1)*SERVICE_HALF:roomBase(g.aiSlot);g.serve=d.kind==='serve'?human:g.aiSlot;g.ball={x:480,y:270,z:0,vx:0,vy:0,vz:0,bounces:0,hitter:null};g.phase='ready';traceEvent({kind:'practice',action:'start',exercise:d.kind,ball:d.ball});broadcast();return send(res,200,{ok:true});}
  if(d.action==='feed'){if(!g.training?.ball||g.training.kind==='serve')return send(res,409,{error:'Pas de balle à présenter dans cet exercice'});if(!roomFresh(g,nowMs()))return send(res,409,{error:'Corps perdu par la caméra : replace-toi dans le cadre'});if(g.phase!=='ready')return send(res,409,{error:'Balle précédente encore en jeu'});
   observe('reset');launchRoom(g,g.aiSlot,Number.isFinite(d.aim)?Math.max(-1,Math.min(1,d.aim)):0,.32,g.training.kind==='smash'?'lob':'serve',{slow:g.training.slow,atLine:roomLine(g,human)});
   // 0138-G, « Contact tamis » only: the ball is launched NOW, between two ticks — the new path starts here (epoch, judge
   // history) and the next tick flies it from this instant only. Without the option the delivery is unchanged.
   if(contactOn()){feedAt=nowMs();contact.epoch++;const b=g.ball;contact.ball.push({t:feedAt,x:b.x,y:b.y,z:b.z,vx:b.vx,vy:b.vy,vz:b.vz,bounces:b.bounces,hitter:b.hitter,phase:g.phase,epoch:contact.epoch});}
   traceEvent({kind:'practice',action:'feed',exercise:g.training.kind,slow:g.training.slow});broadcast();return send(res,200,{ok:true});}
  return send(res,400,{error:'Action inconnue'});}
 if(p==='/api/room-feed'){if(!local(req)||!equal(d.admin,admin))return send(res,403,{error:'PC hôte uniquement'});if(g.placement!=='room'||g.aiSlot===null||!roomFresh(g,nowMs()))return send(res,409,{error:'Active le suivi du corps avant de présenter une balle'});if(trials.active()&&!trials.feedable(d.trialId))return send(res,409,{error:'Un essai est en cours'});if(g.phase==='finished')return send(res,409,{error:'Relance le match'});if(g.phase!=='ready')return send(res,409,{error:'Termine l’échange avant de présenter une balle'});const i=g.aiSlot;observe('reset');launchRoom(g,i,Number.isFinite(d.aim)?Math.max(-1,Math.min(1,d.aim)):0,.32,'serve');traceEvent({kind:'room-feed',slot:i,aim:Number.isFinite(d.aim)?r1(d.aim*100)/100:0});broadcast();return send(res,200,{ok:true});}
 if(p==='/api/placement'||p==='/api/body'){if(!local(req)||!equal(d.admin,admin))return send(res,403,{error:'PC hôte uniquement'});if(p==='/api/placement'){if(!setPlacement(g,d.mode))return send(res,400,{error:'Placement incompatible'});observe('reset');}else{if(d.lost===true){g.body=null;}else if(!bodyPosition(g,d.position,nowMs(),{hand:d.hand,arm:d.arm,depth:d.depth}))return send(res,400,{error:'Position caméra invalide ou mode inactif'});else traceEvent({kind:'body',at:Number.isFinite(d.at)?r1(d.at):null,position:d.position,arm:g.body.arm,...(g.placement==='room'?{depth:g.body.depth}:{})});}if(p==='/api/body'&&d.lost!==true&&Array.isArray(d.arm)&&contactOn())contactArm(d.arm,nowMs());if(obs&&p==='/api/body'){if(d.lost===true)observe('reset');else observe('body',d,nowMs());}broadcast();return send(res,200,{ok:true});}
 if(p==='/api/reset'){if(!equal(d.admin,admin))return send(res,403,{error:'Hôte uniquement'});if(d.mode!==undefined&&!['solo','multi'].includes(d.mode))return send(res,400,{error:'Mode invalide'});if(d.mode==='solo'&&d.clear!==true&&sessions.every(Boolean))return send(res,409,{error:'Libère une place avant le mode solo'});if(d.immersive===true&&(!local(req)||d.mode!=='solo'))return send(res,400,{error:'Mode 3D solo sur le PC hôte uniquement'});trials.cancelActive('Match réinitialisé');if(d.clear===true)sessions.fill(null);if(d.mode!==undefined){g.mode=d.mode;setPlacement(g,d.mode==='solo'?(d.immersive===true?'room':'assist'):'tilt');}roster();broadcast();return send(res,200,{ok:true});}
 if(p==='/api/join'){const existing=sessions.findIndex(s=>s&&equal(d.token,s.token));if(existing>=0){if(obs){observe('reset');broadcast();}return send(res,200,{slot:existing,token:sessions[existing].token,...observationMeta()});}if(!equal(d.pin,pin))return send(res,403,{error:'Code incorrect'});if(typeof d.name!=='string'||!d.name.trim()||d.name.trim().length>24)return send(res,400,{error:'Prénom de 1 à 24 caractères'});const i=sessions.indexOf(null);if(g.mode==='solo'&&sessions.some(Boolean))return send(res,409,{error:'Entraînement solo : une seule manette'});if(i<0)return send(res,409,{error:'Deux joueurs déjà inscrits'});trials.cancelActive('Nouvelle manette connectée');sessions[i]={token:token(),serial:++serial,name:d.name.trim(),lastPose:-Infinity};roster();broadcast();return send(res,200,{slot:i,token:sessions[i].token,...observationMeta()});}
 const i=sessions.findIndex(s=>s&&equal(d.token,s.token));if(i<0)return send(res,403,{error:'Session invalide'});
 // 0090-G: REC and free training exclude each other; nothing is ever stopped or deleted silently by the server.
 if(p==='/api/rec'){if(typeof d.on!=='boolean')return send(res,400,{error:'on attendu'});if(!d.on){sessions[i].recBeat=null;return send(res,200,{ok:true,on:false});}
  if(g.training)return send(res,409,{error:'Entraînement libre en cours sur la TV : il n’enregistre rien. Clique « Retour » sur la TV avant d’enregistrer'});sessions[i].recBeat=nowMs();observe('reset');return send(res,200,{ok:true,on:true});}
 if(p==='/api/leave'){if(trials.owns(sessions[i].serial))trials.cancelActive('Manette déconnectée');sessions[i]=null;diag.racket[i]=null;roster();broadcast();return send(res,200,{ok:true});}
 if(p==='/api/pose'){if(!Number.isFinite(d.position)||!Number.isFinite(d.angle))return send(res,400,{error:'Pose invalide'});const now=nowMs(),bk=poseBudget[i];bk.tokens=Math.min(8,bk.tokens+Math.max(0,now-bk.at)/25);bk.at=Math.max(bk.at,now);
  // Contact tamis: up to 8 queued arrivals in a row (a server stall delivers them together), refilled by 1 every 25 ms.
  // Without it: unchanged, 25 ms between two admitted arrivals (the bucket is still spent, so toggling buys nothing).
  if(contactOn()?bk.tokens<1:now-sessions[i].lastPose<25)return send(res,429,{error:'Cadence excessive'});bk.tokens=Math.max(0,bk.tokens-1);sessions[i].lastPose=now;pose(g,i,d.position,d.angle,d.source);
 // P1.4a: full phone orientation in the racket frame (unit quaternion), with its sensing time on the server clock.
 const q=g.poses[i].source==='motion'&&Array.isArray(d.q)&&d.q.length===4&&d.q.every(Number.isFinite)&&Math.abs(Math.hypot(...d.q)-1)<.05?d.q.map(x=>Math.round(x*1e4)/1e4):null,pc=validClock(d.clock);
 observe('pose',d,i,sessions[i].serial,now,q);
 diag.racket[i]=q?{q,grip:Number.isInteger(d.grip)&&d.grip>=0?d.grip:0,at:r1(now),sensed:pc&&Number.isFinite(d.at)?r1(d.at+pc.offset):null,uncertainty:pc?r1(pc.rtt/2):null}:null;
 if(contactOn()&&i===1-g.aiSlot&&diag.racket[i]){const rk=diag.racket[i],t=rk.sensed??rk.at;if(rk.grip!==contact.grip){contact.grip=rk.grip;contact.racket=[];}if(!contact.racket.length||t>contact.racket.at(-1).t)contact.racket.push({t,q:rk.q,timed:rk.sensed!=null,uncertainty:rk.uncertainty,received:now});contactResolve(now);}
 traceEvent({kind:'pose',slot:i,at:Number.isFinite(d.at)?r1(d.at):null,position:g.poses[i].position,angle:g.poses[i].angle,...(q?{q}:{}),...(diag.racket[i]?.sensed!=null?{sensed:diag.racket[i].sensed}:{})});broadcast();return send(res,200,{ok:true,seq:g.inputs[i].seq,...observationMeta()});}
 // 0177-G lot 1 : la réponse dit si le rapport est ADMIS et sinon pourquoi (cadence, inéligible, invalide…), jamais un 200 trompeur.
 // P0 (G du 21/12) : dernier bilan de chaîne du téléphone (petit, scalaire, borné), sans effet sur le jeu.
 if(p==='/api/phone-diag'){const x=d.diag,ok=x&&typeof x==='object'&&JSON.stringify(x).length<=1500;if(!ok)return send(res,400,{error:'Bilan invalide'});sessions[i].phoneDiag={...x,at:nowMs()};return send(res,200,{ok:true});}
 if(p==='/api/racket-peak'){const now=nowMs();if(now-(sessions[i].lastRacketPeak??-Infinity)<20)return send(res,200,{ok:true,admitted:false,reason:'cadence'});sessions[i].lastRacketPeak=now;
  if(trace||phoneRecOn()||trials.active())return send(res,200,{ok:true,admitted:false,reason:'inéligible'});
  const c=validClock(d.clock),reason=racketJ?.peak({slot:i,requestId:d.requestId,report:d.report,offset:c?c.offset:null,rtt:c?c.rtt:null,hand:g.body?.hand??'right',g,now})??'journal_coupé';
  // 0177-G lot 2 (option intensité) : un rapport ADMIS reçu AVANT le départ d'une frappe gardée donne sa puissance (tête de raquette).
  // 0179-G §1-2 : seulement un pic CONFIRMÉ (pas un timeout), même session, frappe gardée du passage EN COURS, renvoi de match solo
  // en pièce (jamais en entraînement) ; sinon la balle et le moment du départ restent exactement ceux d'aujourd'hui.
  const h=g.held?.[i];if(reason==='admis'&&d.report.reason==='peak'&&g.exp?.intensity===true&&!g.training&&g.mode==='solo'&&g.placement==='room'&&i!==g.aiSlot&&
   h?.rid===d.requestId&&h.serial===sessions[i].serial&&h.seq===g.strokeSeq){const pw=headToPower(d.report.headSpeed);if(pw!==null){h.power=pw;h.powerFrom='raquette';}}return send(res,200,{ok:true,admitted:reason==='admis',reason});}
 if(p==='/api/intent-features'){
  const now=nowMs();if(d.lost===true){observe('invalidate',d,i,sessions[i].serial);}else if(now-(sessions[i].lastIntentFeature??-Infinity)>=50){sessions[i].lastIntentFeature=now;observe('ingest',d,i,sessions[i].serial,now);}
  return send(res,200,{ok:true,...observationMeta()});
 }
 // P1.4b: phone gesture features, display/diagnostic only (never a hit, never a score input).
 if(p==='/api/gesture'){const f=validFeatures(d.features);if(!f)return send(res,400,{error:'Geste invalide'});const now=nowMs();if(now-(sessions[i].lastGesture??-Infinity)<50)return send(res,429,{error:'Cadence excessive'});sessions[i].lastGesture=now;observe('ingest',d,i,sessions[i].serial,now);const gc=validClock(d.clock),srv=x=>gc&&Number.isFinite(x)?r1(x+gc.offset):null;const e={id:randomBytes(8).toString('hex'),requestId:validId(d.requestId)?d.requestId:null,slot:i,arrival:r1(now),start:srv(f.start),peak:srv(f.peak),end:srv(f.end),shadow:srv(f.shadowAt),uncertainty:gc?r1(gc.rtt/2):null,features:f};diagPush('gestures',e);traceEvent({kind:'gesture',...e});broadcast();return send(res,200,{ok:true});}
 const aim=Number.isFinite(d.aim)?Math.max(-1,Math.min(1,d.aim)):0;const power=Number.isFinite(d.power)?Math.max(0,Math.min(1,d.power)):0.5;
 // Contact option: the stroke is a CANDIDATE (G1 is not an authorisation); the bed decides in contactResolve.
 if(contactOn()&&i===1-g.aiSlot&&g.phase==='playing'){const sc=validClock(d.clock),now=nowMs(),detect=sc&&Number.isFinite(d.at)?d.at+sc.offset:null,requestId=validId(d.requestId)?d.requestId:null,w=strikeWindow(g,i);
  if(!w?.incoming){record(g,i,'swing','other_turn');return send(res,200,{hit:false,reason:'other_turn',window:w,seq:g.inputs[i].seq});}
  if(detect===null){record(g,i,'swing','contact_no_clock');diagPush('swings',{requestId,slot:i,reason:'contact_no_clock',status:w.status,arrival:r1(now),detect:null,uncertainty:null});broadcast();return send(res,200,{hit:false,reason:'contact_no_clock',window:w,seq:g.inputs[i].seq});}
  if(requestId&&contact.candidates.some(c=>c.requestId===requestId))return send(res,200,{hit:false,reason:'duplicate',window:w,seq:g.inputs[i]?.seq??0});
  contact.candidates=[...contact.candidates,{requestId,detect,aim,power,arrival:now,uncertainty:r1(sc.rtt/2),epoch:contact.epoch}].slice(-3);record(g,i,'swing','candidate');traceEvent({kind:'swing',slot:i,reason:'candidate',detectAt:r1(detect),...(requestId?{requestId}:{})});
  contactResolve(now);return send(res,200,{hit:false,reason:'candidate',pending:true,window:w,seq:g.inputs[i].seq});}const before=trace?{b:[g.ball.x,g.ball.y,g.ball.vx,g.ball.vy].map(r1),p:g.paddles.map(r1),ph:g.phase,serve:g.serve,...(g.placement==='room'?{z:r1(g.ball.z),vz:r1(g.ball.vz),depths:g.depths.map(r1)}:{})}:null;const window=strikeWindow(g,i),requestId=validId(d.requestId)?d.requestId:null,clientTrialId=validId(d.trialId)?d.trialId:null;const collect=trials.collectOnly(sessions[i].serial,clientTrialId);const arrival=nowMs(),sc=validClock(d.clock),clientAt=Number.isFinite(d.at)?d.at:null,detect=sc&&clientAt!==null?clientAt+sc.offset:null;const observationTicket=collect?null:observe('ticket',d,i,sessions[i].serial,arrival,detect);const result=collect?{hit:false,reason:'recorded'}:swingResult(g,i,nowMs(),aim,power,observationTicket);observe('schedule');if(!collect)record(g,i,'swing',result.reason);trials.swing(sessions[i].serial);if(result.reason==='held'&&g.exp?.intensity&&g.held?.[i]){g.held[i].rid=requestId;g.held[i].serial=sessions[i].serial;}racketJ?.swing(i,requestId,arrival,result.reason,result.reason==='serve'||result.reason==='return'?g.strokeSeq-1:g.strokeSeq);diagPush('swings',{requestId,slot:i,reason:result.reason,status:window?.status??null,arrival:r1(arrival),detect:detect===null?null:r1(detect),uncertainty:sc?r1(sc.rtt/2):null,...(clientAt!==null&&Number.isFinite(d.sent)?{local:r1(d.sent-clientAt)}:{})});traceEvent({kind:'swing',slot:i,reason:result.reason,window,...(detect!==null?{detectAt:r1(detect),uncertainty:r1(sc.rtt/2)}:{}),...(collect?{applied:false}:{}),...(before?{before}:{}),...(requestId?{requestId}:{}),...(clientTrialId?{clientTrialId}:{})});broadcast();return send(res,200,{...result,window,...(collect?{applied:false}:{}),seq:g.inputs[i]?.seq??0});
 }catch(e){if(!res.headersSent)send(res,500,{error:'Erreur serveur'});else res.end();console.error(e.message);}};
 const server=tls?https.createServer(tls,handler):http.createServer(handler);let last=nowMs();const step=()=>{const now=nowMs();// dt cap: 50 ms as before; with « Contact tamis » 200 ms — Windows ticks are ~47 ms, so a 50 ms cap made every small
// stall a non-ballistic (unjudgeable) interval. tickRoom integrates in 1/120 s sub-steps either way.
const from=contactOn()&&feedAt>last?feedAt:last,simDt=Math.min((now-from)/1000,g.training?.contact?0.2:0.05),capped=(now-from)-simDt*1000>1;observe('anchor',now);tick(g,simDt,now,from);observe('schedule');racketJ?.tick(now,g);if(capped&&contactOn())cappedAt=now;contactTrack(now,capped);last=now;if(trace){const b=g.ball;const tr=trials.context();trace.samples.push({t:r1(now),b:[r1(b.x),r1(b.y),r1(b.vx),r1(b.vy)],p:g.paddles.map(r1),ph:g.phase,pl:g.placement,...(g.placement==='room'?{z:r1(b.z),vz:r1(b.vz),depths:g.depths.map(r1)}:{}),...(tr??{})});if(now-trace.t0>=(tr?(['preflight','settling'].includes(tr.phase)?2000:20000):10000))traceFlush();if(now-trace.started>20*60e3){traceStop();console.log('[trace] arrêt automatique après 20 min');}else if(now-trace.beat>15000){traceStop();console.log('[trace] arrêt : plus de signe de vie de la fenêtre caméra depuis 15 s');}}broadcast();};const timer=clock.manual?null:setInterval(step,33);timer?.unref();server.on('close',()=>{if(timer)clearInterval(timer);traceStop();observe('close');});return {server,handler,g,pin,contact,...(intentObservation===true?{intentStats:()=>obs?observe('stats'):{disabled:true,fault:obsFault}}:{}),...(clock.manual?{tick:step}:{}),close:()=>{for(const s of streams)s.end();server.close();}};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){const port=Number(process.env.PORT||3000);if(!Number.isInteger(port)||port<1||port>65535)throw Error('PORT invalide');const tls=process.env.TLS_KEY&&process.env.TLS_CERT?{key:readFileSync(process.env.TLS_KEY),cert:readFileSync(process.env.TLS_CERT)}:null;const app=createApp({port,tls,...(process.env.TP_INTENT_OBS==='1'?{intentObservation:true}:{}),...(process.env.TP_EXP_INTENSITY==='1'?{expIntensity:true}:{}),...(process.env.TP_EXP_FACE==='1'?{expFace:true}:{}),...(process.env.CAPTURES_DIR?{captures:pathToFileURL(resolve(process.env.CAPTURES_DIR)+sep)}:{})});app.server.on('error',e=>{console.error(e.code,e.message);process.exitCode=1;});app.server.listen(port,'0.0.0.0',()=>console.log(`${tls?'Manettes':'Écran'} : ${tls?'https':'http'}://localhost:${port} | code : ${app.pin}`));
// C7 : en HTTPS, l'écran du PC reste en HTTP sur 127.0.0.1 (port+1), joignable par ce seul PC : pas d'alerte de certificat sur la TV, aucun port réseau en plus.
if(tls)http.createServer(app.handler).listen(port+1,'127.0.0.1',()=>console.log(`Écran : http://localhost:${port+1}`));}
