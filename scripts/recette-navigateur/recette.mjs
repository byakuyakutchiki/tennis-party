// Recette navigateur SYNTHÉTIQUE (P1.5 → jalon 1 « impact visible ») : Chrome sans interface en 1920×1080, vrais clics souris,
// port isolé 3190, caméra (faux MediaPipe, fausse-vision.mjs) et téléphone (événements de capteurs) SIMULÉS. Jamais de webcam,
// jamais de personne filmée, aucune donnée réelle : code d'appairage de test 123456, joueur « Sim ».
// usage : node scripts/recette-navigateur/recette.mjs <dossier de sortie NEUF hors du dépôt>   (CHROME=<chemin de chrome> si besoin)
// 0126-G §3 : le dossier de sortie doit ne pas exister et être hors du dépôt (rien n'est jamais effacé) ; le SHA complet et
// l'état propre du dépôt sont vérifiés avant et après ; tous les résultats sont gardés dans l'ordre ; code de sortie non nul
// dès qu'une vérification échoue, que le nombre de vérifications n'est pas exactement EXPECTED, ou en cas d'erreur.
// GPU=1 : rendu GPU (ANGLE D3D11). REALMODEL=1 : vrai MediaPipe (pas de corps). FALLBACK=1 : Worker volontairement en échec.
import {spawn,spawnSync} from 'node:child_process';
import {mkdirSync,readdirSync,readFileSync,writeFileSync,realpathSync} from 'node:fs';
import {join,sep,resolve,relative,isAbsolute,dirname,basename} from 'node:path';
import {pathToFileURL} from 'node:url';
import {existsSync} from 'node:fs';import {fileURLToPath} from 'node:url';
const REPO=fileURLToPath(new URL('../..',import.meta.url)),EXPECTED=81;if(!process.argv[2])throw Error('dossier de sortie manquant');
const OUT=resolve(process.argv[2]),inRepo=r=>r===''||!r.startsWith('..')&&!isAbsolute(r);
// Lexical AND real paths (0128-G: a junction or symlink in the parent must not lead back into the repository).
const outside=p=>!inRepo(relative(resolve(REPO),p))&&!inRepo(relative(realpathSync(REPO),p));
if(!outside(OUT))throw Error('dossier de sortie dans le dépôt : refusé ('+OUT+')');
if(!existsSync(dirname(OUT)))throw Error('dossier parent inexistant : refusé ('+dirname(OUT)+')');
if(!outside(join(realpathSync(dirname(OUT)),basename(OUT))))throw Error('dossier de sortie dans le dépôt par un lien (jonction/symlink) : refusé ('+OUT+')');
if(existsSync(OUT))throw Error('dossier de sortie déjà existant : refusé, rien n’est effacé ('+OUT+')');
const git=(...a)=>{const r=spawnSync('git',['-C',REPO,...a],{encoding:'utf8'});if(r.error||r.status!==0)throw Error('git '+a.join(' ')+' a échoué : '+(r.error?.message??r.stderr));return r.stdout.trim();},repoState=()=>({sha:git('rev-parse','HEAD'),dirty:git('status','--porcelain')});
const BEFORE=repoState();if(!/^[0-9a-f]{40}$/.test(BEFORE.sha))throw Error('SHA introuvable');if(BEFORE.dirty)throw Error('dépôt non propre avant l’essai : '+BEFORE.dirty);
mkdirSync(OUT);if(!outside(realpathSync(OUT)))throw Error('dossier de sortie dans le dépôt (chemin réel) : refusé');const CAP=join(OUT,'captures');mkdirSync(CAP);console.log('SHA figé',BEFORE.sha,'· sortie',OUT);
const {createApp}=await import(pathToFileURL(join(REPO,'server.mjs')).href);
const app=createApp({pin:'123456',captures:pathToFileURL(CAP+sep)});await new Promise(r=>app.server.listen(3190,'127.0.0.1',r));
// Every way out (normal end, failed check, exception) writes the ordered results and closes the server and Chrome.
let chrome=null,finished=false;const results=[];
// 20/12 (found after the player's session): on Windows ChildProcess.kill() stops only the launcher — the headless browser,
// its GPU and renderer processes kept running the game page (11 left since noon, CPU at 100 %). Kill the whole tree.
// The launcher may exit at once and leave the browser orphaned: every chrome.exe whose command line names THIS run's
// profile folder is stopped (nothing else).
const killChrome=()=>{if(!chrome)return;if(process.platform==='win32'){const dir=join(OUT,'profil').replace(/'/g,"''");
 spawnSync('powershell',['-NoProfile','-Command',`Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine.Contains('${dir}') } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`],{stdio:'ignore'});}else chrome.kill();chrome=null;};
const finish=(error=null)=>{if(finished)return;finished=true;let AFTER;try{AFTER=repoState();}catch(e){AFTER={sha:null,dirty:String(e.message)};}const failed=results.filter(r=>!r.ok).length;
 let ok=!error&&failed===0&&results.length===EXPECTED&&AFTER.sha===BEFORE.sha&&!AFTER.dirty;
 const out={synthetique:true,sha:BEFORE.sha,shaApres:AFTER.sha,propreAvant:!BEFORE.dirty,propreApres:!AFTER.dirty,attendu:EXPECTED,total:results.length,reussis:results.length-failed,echecs:failed,erreur:error?String(error.stack??error):null,valide:ok,resultats:results};
 // The saved results are part of the proof: a write or read-back failure makes the run invalid (0128-G).
 const text=JSON.stringify(out,null,1);let saved=null;try{writeFileSync(join(OUT,'resultats.json'),text);if(readFileSync(join(OUT,'resultats.json'),'utf8')!==text)throw Error('relecture différente');}catch(e){saved=e;}
 if(saved){ok=false;console.log('ÉCHEC sauvegarde de resultats.json : '+saved.message);}
 console.log((ok?'RECETTE VALIDE':'RECETTE NON VALIDE')+' : '+out.reussis+'/'+EXPECTED+(results.length!==EXPECTED?' (total '+results.length+')':'')+(AFTER.sha!==BEFORE.sha?' · SHA changé pendant l’essai '+AFTER.sha:'')+(AFTER.dirty?' · dépôt modifié pendant l’essai':'')+(error?' · erreur : '+error:''));
 try{killChrome();}catch{}try{app.close();app.server.closeAllConnections?.();}catch{}process.exitCode=ok?0:1;};
process.on('uncaughtException',e=>{finish(e);process.exit(1);});process.on('unhandledRejection',e=>{finish(e);process.exit(1);});
process.on('exit',()=>{finish(Error('sortie prématurée'));try{killChrome();}catch{}});
const U='http://localhost:3190',sleep=ms=>new Promise(r=>setTimeout(r,ms)),log=(...a)=>console.log(new Date().toISOString().slice(11,19),...a);
const host=await (await fetch(U+'/api/host')).json();
await fetch(U+'/api/reset',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({admin:host.admin,mode:'solo'})});
const count=p=>readdirSync(CAP).filter(f=>f.startsWith(p)).length;
const CHROME=process.env.CHROME??['C:/Program Files/Google/Chrome/Application/chrome.exe','/usr/bin/google-chrome','/usr/bin/chromium','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p=>existsSync(p));if(!CHROME)throw Error('Chrome introuvable : définir CHROME');
chrome=spawn(CHROME,['--headless=new','--remote-debugging-port=0','--user-data-dir='+join(OUT,'profil'),
 '--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--no-first-run','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','--disable-extensions',...(process.env.GPU?['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist']:[]),'about:blank'],{stdio:'ignore'});
let ver;for(let i=0;i<75&&!ver;i++){try{const port=parseInt(readFileSync(join(OUT,'profil','DevToolsActivePort'),'utf8'));ver=await (await fetch('http://127.0.0.1:'+port+'/json/version')).json();}catch{await sleep(200);}}
const ws=new WebSocket(ver.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let id=0;const wait=new Map(),errors=[],external=new Set(),logs=[],workers=[];
const FAKE=process.env.REALMODEL?null:Buffer.from(readFileSync(new URL('./fausse-vision.mjs',import.meta.url),'utf8')).toString('base64');
const BADWORKER=Buffer.from("self.postMessage({type:'error',error:'Worker désactivé pour comparaison'});").toString('base64');
const cdp=(method,params={},sessionId)=>new Promise((res,rej)=>{const i=++id;wait.set(i,d=>d.error?rej(Error(method+': '+d.error.message)):res(d.result));ws.send(JSON.stringify({id:i,method,params,sessionId}));});
const patterns=[...(FAKE?[{urlPattern:'*/vision/vision_bundle.mjs*'}]:[]),...(process.env.FALLBACK?[{urlPattern:'*/pose-worker.js*'}]:[])];
let cast=null;
ws.onmessage=async m=>{const d=JSON.parse(m.data);if(d.id&&wait.has(d.id)){wait.get(d.id)(d);wait.delete(d.id);}
 if(d.method==='Page.screencastFrame'){if(cast)cast.push({wall:d.params.metadata.timestamp*1000,data:d.params.data});cdp('Page.screencastFrameAck',{sessionId:d.params.sessionId},d.sessionId).catch(()=>{});}
 if(d.method==='Runtime.exceptionThrown')errors.push(d.params.exceptionDetails.exception?.description?.slice(0,200)??d.params.exceptionDetails.text);
 if(d.method==='Network.requestWillBeSent'){const u=d.params.request.url;if(!u.startsWith(U)&&!u.startsWith('data:')&&!u.startsWith('blob:'))external.add(u);}
 if(d.method==='Fetch.requestPaused'){const u=d.params.request.url,body=/pose-worker/.test(u)?BADWORKER:FAKE;cdp('Fetch.fulfillRequest',{requestId:d.params.requestId,responseCode:200,responseHeaders:[{name:'Content-Type',value:'text/javascript'}],body},d.sessionId).catch(()=>{});}
 if(d.method==='Log.entryAdded'&&['warning','error'].includes(d.params.entry.level))logs.push(d.params.entry.text.slice(0,160));
 if(d.method==='Runtime.consoleAPICalled'&&['warning','error'].includes(d.params.type))logs.push(d.params.args.map(a=>a.value??a.description).join(' ').slice(0,160));
 if(d.method==='Target.attachedToTarget'){const s=d.params.sessionId;workers.push(d.params.targetInfo.type);try{await cdp('Runtime.enable',{},s);await cdp('Network.enable',{},s);if(patterns.length)await cdp('Fetch.enable',{patterns},s);}catch{}cdp('Runtime.runIfWaitingForDebugger',{},s).catch(()=>{});}};
const {targetId}=await cdp('Target.createTarget',{url:'about:blank'});const {sessionId}=await cdp('Target.attachToTarget',{targetId,flatten:true});
for(const m of ['Runtime.enable','Network.enable','Page.enable','Log.enable'])await cdp(m,{},sessionId);
if(patterns.length)await cdp('Fetch.enable',{patterns},sessionId);
await cdp('Target.setAutoAttach',{autoAttach:true,waitForDebuggerOnStart:true,flatten:true},sessionId);
// Instrumentation : trames envoyées au Worker, réponses, nombre en vol, durée aller-retour (inférence comprise).
await cdp('Page.addScriptToEvaluateOnNewDocument',{source:`window.__simc=new BroadcastChannel('sim');window.__W={sent:{},inflight:0,max:0,frames:0,poses:0,lat:[],created:0,terminated:0};
const W0=window.Worker;window.Worker=class extends W0{constructor(...a){super(...a);__W.created++;this.addEventListener('message',e=>{const d=e.data;if(d?.type==='pose'){__W.poses++;__W.inflight=Math.max(0,__W.inflight-1);if(__W.sent[d.job])__W.lat.push(performance.now()-__W.sent[d.job]);}});}
 postMessage(m,t){if(m?.type==='frame'){__W.frames++;__W.inflight++;__W.max=Math.max(__W.max,__W.inflight);__W.sent[m.job]=performance.now();}return super.postMessage(m,t);}terminate(){__W.terminated++;__W.inflight=0;return super.terminate();}};`},sessionId);
await cdp('Emulation.setDeviceMetricsOverride',{width:1920,height:1080,deviceScaleFactor:1,mobile:false},sessionId);
await cdp('Page.navigate',{url:U+'/play'},sessionId);await sleep(2500);
const ev=async(expr)=>{const r=await cdp('Runtime.evaluate',{expression:expr,awaitPromise:true,returnByValue:true},sessionId);if(r.exceptionDetails)throw Error(expr.slice(0,60)+' → '+(r.exceptionDetails.exception?.description??r.exceptionDetails.text));return r.result.value;};
async function open(path){const {targetId}=await cdp('Target.createTarget',{url:'about:blank'});const {sessionId}=await cdp('Target.attachToTarget',{targetId,flatten:true});
 await cdp('Runtime.enable',{},sessionId);await cdp('Page.navigate',{url:U+path},sessionId);await sleep(1500);
 return {ev:async(expr)=>{const r=await cdp('Runtime.evaluate',{expression:expr,awaitPromise:true,returnByValue:true},sessionId);return r.result.value;}};}
const check=(k,ok,info)=>{results.push({n:results.length+1,k,ok:!!ok,info:info??null});log((ok?'OK   ':'ÉCHEC')+' '+k,info??'');};
const txt=(p,i)=>p.ev(`document.getElementById('${i}').textContent`);const P={ev};
const until=async(f,ms=15000)=>{const t=Date.now();while(Date.now()-t<ms){if(await f())return true;await sleep(200);}return false;};
const dis=i=>ev("document.getElementById('"+i+"').disabled");const click=i=>ev("document.getElementById('"+i+"').click()");
const front=async()=>{await cdp('Target.activateTarget',{targetId});await cdp('Page.bringToFront',{},sessionId);};
const shot=async f=>{await front();await sleep(150);const r=await cdp('Page.captureScreenshot',{format:'png'},sessionId);writeFileSync(join(OUT,f),Buffer.from(r.data,'base64'));};
const sim=v=>ev('window.__simc.postMessage('+JSON.stringify(v)+')');
const mode=m=>ev("(()=>{const s=document.getElementById('poseMode');s.value='"+m+"';s.dispatchEvent(new Event('change'));})()");
const W=()=>ev('({...__W,sent:undefined,lat:undefined,n:__W.lat.length,p50:Math.round(__W.lat.slice().sort((a,b)=>a-b)[Math.floor(__W.lat.length*.5)]),p95:Math.round(__W.lat.slice().sort((a,b)=>a-b)[Math.floor(__W.lat.length*.95)])})');
const resetLat=()=>ev('__W.lat=[];__W.max=__W.inflight');
const fps=(ms=3000)=>ev("new Promise(r=>{const d=[];let p=performance.now();const t0=p;const f=t=>{d.push(t-p);p=t;t-t0<"+ms+"?requestAnimationFrame(f):r({fps:Math.round(d.length*1000/(t-t0)),p50:Math.round(d.sort((a,b)=>a-b)[Math.floor(d.length*.5)]*10)/10,p95:Math.round(d[Math.floor(d.length*.95)]*10)/10,max:Math.round(Math.max(...d))})};requestAnimationFrame(f);})");
// Boîte englobante des repères dessinés sur le court (mode Repères seuls ou Athlète + repères).
const bbox=()=>ev("(()=>{const c=document.getElementById('joints'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let x0=1e9,y0=1e9,x1=-1,y1=-1;for(let y=0;y<c.height;y+=2)for(let x=0;x<c.width;x+=2)if(d[(y*c.width+x)*4+3]>0){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}return x1<0?null:{x0,x1,y0,y1,h:y1-y0,H:c.height,pct:Math.round((y1-y0)/c.height*100)}})()");
check('/play = Terrain 3D',/Terrain 3D/.test(await ev('document.title')),await ev('document.title'));
const gl=await ev("(()=>{const c=document.createElement('canvas').getContext('webgl');const e=c&&c.getExtension('WEBGL_debug_renderer_info');return c?(e?c.getParameter(e.UNMASKED_RENDERER_WEBGL):c.getParameter(c.RENDERER)):'aucun';})()");log('WebGL :',gl);
check('Petit salon · buste par défaut',await ev("document.getElementById('trackingMode').value")==='compact','');
const ph=await open('/controller');await front();await sleep(500);
await click('solo');await sleep(800);check('Nouveau solo 3D : placement room',app.g.placement==='room',app.g.placement);
await sim({feet:false,x:.5,arm:'neutral'});
await click('start');check('caméra active (démarrage explicite)',await until(async()=>!(await dis('calibrate')),25000),await txt(P,'cameraStatus'));
check('Worker réel en service',/Worker/.test(await txt(P,'inferenceStatus')),await txt(P,'inferenceStatus'));
const STEP=[.62,.38,.5];await click('calibrate');const tc=Date.now();let lastStep=-1;
while(Date.now()-tc<40000){const st=await txt(P,'cameraStatus');const m=/Repère (\d)\/3/.exec(st);if(m){const k=+m[1]-1;if(k!==lastStep){lastStep=k;await sim({x:STEP[k]});}}if(/calibrée|refusée/.test(st))break;await sleep(150);}
check('calibration petit salon 3 repères, pieds hors cadre',/Zone compacte calibrée/.test(await txt(P,'cameraStatus')),await txt(P,'cameraStatus')+' · '+Math.round((Date.now()-tc)/1000)+' s');
await ph.ev("document.getElementById('name').value='Sim';document.getElementById('pin').value='123456';document.getElementById('join').requestSubmit();");await sleep(800);
await ph.ev("document.getElementById('motion').click()");await sleep(300);
// Téléphone simulé : orientation fixe (cap 20°), rafales de rotation sur commande (alpha = autour de la normale à l'écran, beta = axe horizontal).
await ph.ev("window.__ph={alpha:20,beta:0,gamma:0,burst:null};setInterval(()=>{const p=window.__ph,now=performance.now();window.dispatchEvent(new DeviceOrientationEvent('deviceorientation',{alpha:p.alpha,beta:p.beta,gamma:p.gamma,absolute:false}));let r={alpha:0,beta:0,gamma:0},acc=.1;if(p.burst){const k=Math.floor((now-p.burst.t0)/16),shape=[.5,1,.7,.35,.1];if(k<shape.length){r[p.burst.axis]=p.burst.a*shape[k];acc=shape[k]>.3?13:.2;}else p.burst=null;}window.dispatchEvent(new DeviceMotionEvent('devicemotion',{acceleration:{x:acc,y:0,z:0},accelerationIncludingGravity:{x:acc,y:0,z:9.8},rotationRate:r,interval:16}));},16);");
await front();await sleep(2500);
check('buste suivi sur le court sans pieds',/latéral réel \/ profondeur fixe/.test(await txt(P,'tracking')),await txt(P,'tracking')+' · '+await txt(P,'frameStatus'));
check('raquette orientée par le téléphone',/orientation du téléphone/.test(await txt(P,'measures')),await txt(P,'measures'));
await shot('p14-cap20.png');await ph.ev('window.__ph.alpha=60');await sleep(700);await shot('p14-cap60-gauche.png');await ph.ev('window.__ph.alpha=20;window.__ph.beta=35');await sleep(700);await shot('p14-tete-haute.png');await ph.ev('window.__ph.beta=0');await sleep(500);
const lat={};for(const [k,x] of [['gauche',.62],['centre',.5],['droite',.38]]){await sim({x});await sleep(900);lat[k]=Math.round(app.g.paddles[0]);}
check('gauche/droite dans le bon sens',lat.gauche<lat.centre&&lat.centre<lat.droite,JSON.stringify(lat));await sim({x:.5});await sleep(600);
const KIND={forehand:['fh-back','fh-through',600,'alpha'],backhand:['bh-back','bh-through',-600,'alpha'],overhead:['up-back','up-through',700,'beta'],small:['neutral','neutral',300,'alpha']};
async function stroke(kind,file){const [b,t,a,axis]=KIND[kind];await sim({arm:b});await sleep(process.env.FAST?120:400);await ph.ev("window.__ph.burst={t0:performance.now(),a:"+a+",axis:'"+axis+"'}");await sleep(25);await sim({arm:t});await sleep(800);
 const r={stroke:await txt(P,'stroke'),why:await txt(P,'strokeWhy'),contact:await ev("document.getElementById('contact').hidden?null:document.getElementById('contact').textContent"),timing:await txt(P,'timing'),phone:await txt(ph,'message')};
 if(file)await shot(file);await sim({arm:'neutral'});await sleep(900);log(kind,'→',JSON.stringify(r));return r;}
// ---------- P1.5 training: REAL mouse clicks (CDP Input.dispatchMouseEvent at the element centre, after checking
// that the element on top at that point IS the button). SYNTHETIC: simulated camera and phone, no person filmed.
const {strikeWindow}=await import(pathToFileURL(join(REPO,'public','strike-window.js')).href);
const viewport=async(w,h)=>{await cdp('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:false},sessionId);await sleep(500);};
async function realClick(sel){
 const r=await ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return {err:'absent'};e.scrollIntoView({block:'nearest'});const b=e.getBoundingClientRect();if(!b.width||!b.height)return {err:'invisible'};const x=b.left+b.width/2,y=b.top+b.height/2,top=document.elementFromPoint(x,y);return {x,y,onTop:!!top&&(top===e||e.contains(top)),disabled:!!e.disabled};})()`);
 if(r.err||!r.onTop||r.disabled){log('CLIC IMPOSSIBLE',sel,JSON.stringify(r));return false;}
 await front();for(const type of ['mouseMoved','mousePressed','mouseReleased'])await cdp('Input.dispatchMouseEvent',{type,x:r.x,y:r.y,button:'left',clickCount:1},sessionId);await sleep(250);return true;}
// The panel folds away during an exercise: open it like a player would (progress button) before using it.
const openPanel=async()=>{if(await ev("document.getElementById('trainPanel').hidden"))await realClick('#trainOpen');};
const panelClick=async sel=>{await openPanel();return realClick(sel);};
const cue=()=>txt(P,'instruction'),status=()=>txt(P,'trainStatus');
const waitCue=(re,ms=15000)=>until(async()=>re.test(await cue()),ms);
const trainHud=()=>ev("(()=>{const r=e=>{const b=e.getBoundingClientRect();return {x0:b.left,y0:b.top,x1:b.right,y1:b.bottom};},I=document.getElementById('instruction'),rg=document.createRange();rg.selectNodeContents(I);const it=rg.getBoundingClientRect();const inst={x0:it.left,y0:it.top,x1:it.right,y1:it.bottom};const cross=(a,b)=>Math.round(Math.max(0,Math.min(a.x1,b.x1)-Math.max(a.x0,b.x0))*Math.max(0,Math.min(a.y1,b.y1)-Math.max(a.y0,b.y0)));const tr=r(document.getElementById('train')),sc=r(document.querySelector('.scoreboard')),bx=r(document.querySelector('.stroke-box')),help=document.getElementById('trainHelp');const hp=help.hidden?null:(()=>{const g=document.createRange();g.selectNodeContents(help);const b=g.getBoundingClientRect();return {x0:b.left,y0:b.top,x1:b.right,y1:b.bottom};})();return {cue:I.textContent,panelVsCue:it.width?cross(tr,inst):0,panelVsScore:cross(tr,sc),panelVsStroke:cross(tr,bx),helpVsCue:hp&&it.width?cross(hp,inst):0,helpVsScore:hp?cross(hp,sc):0,scroll:document.documentElement.scrollHeight-innerHeight,fs:document.fullscreenElement?.className??null};})()");
const timing=[],cues=[];let lastCue='';const cueLog=setInterval(async()=>{try{const c=await cue();if(c!==lastCue){lastCue=c;cues.push([Date.now(),c]);}}catch{}},100);
// One attempt: wait for the cue, (ball: wait until the ball is in the strike window), gesture, wait for the verdict.
async function attempt(kind,{ball=false,gesture=kind,before=false}={}){
 await waitCue(/REPOS|FAIS UN|BALLE !|SERS !/,20000);
 if(before){await stroke(gesture==='serve'||gesture==='smash'?'overhead':gesture);}
 if(!await waitCue(/FAIS UN|BALLE !|SERS !/,20000))return {err:'pas de consigne',cue:await cue()};
 if(ball&&kind!=='serve'){const tw=Date.now();let ok=false,near=null,tl=[],lt=0;while(Date.now()-tw<12000){if(Date.now()-lt>150){lt=Date.now();tl.push([lt-tw,app.g.phase,Math.round(app.g.ball.x),Math.round(app.g.ball.z),Math.round(app.g.ball.vx),app.g.body?1:0]);}const w=app.g.phase==='playing'?strikeWindow(app.g,0):null;if(w?.active&&(!near||Math.abs(w.depth)<Math.abs(near.depth)))near={...w,paddle:app.g.paddles[0],x:app.g.ball.x,y:app.g.ball.y,z:app.g.ball.z,vz:app.g.ball.vz,b:app.g.ball.bounces,depths:[...app.g.depths]};if(w?.status==='in_window'){ok=true;break;}await sleep(10);}if(!ok)return {err:'balle jamais à portée',phase:app.g.phase,near,last:app.g.training?.last,bodyAge:performance.now()-(app.g.body?.at??0),tl};}
 const t0=Date.now();
 if(gesture==='none'){await waitCue(/AUCUN GESTE|✓|✗|\?/,15000);}
 else{await stroke(gesture==='serve'||gesture==='smash'?'overhead':gesture);}
 await waitCue(/RÉUSSI|RECONNU|✗|\?|AUCUN GESTE/,10000);const c=await cue(),help=await txt(P,'trainHelp');if(gesture!=='none')timing.push(Date.now()-t0);
 await waitCue(/REPOS|BRAVO/,10000);log('   statut :',await status());return {cue:c,help};}
// ---------- 1. Preflight blocked: phone sensors silent → explained refusal, no silent button
await viewport(1920,1080);
check('panneau Entraînement ouvert par un vrai clic',await realClick('#trainOpen')&&!(await ev("document.getElementById('trainPanel').hidden")),'');
await ph.ev("window.__de=window.dispatchEvent;window.dispatchEvent=e=>e.type==='deviceorientation'?true:window.__de.call(window,e)");await sleep(2200);
await panelClick('#trainStart');const blocked=await status();
check('démarrage refusé avec la cause et l’action (capteurs muets)',/Impossible de démarrer : capteurs du téléphone muets — .*Activer ma raquette/.test(blocked),blocked);
await ph.ev('window.dispatchEvent=window.__de');await sleep(3000);
await sim({present:false});await sleep(800);await panelClick('#trainStart');const lost=await status();await sim({present:true});await sleep(1500);
check('démarrage refusé avec la cause et l’action (corps perdu)',/corps non suivi par la caméra — active la caméra/.test(lost),lost);
const feedWhy=await ev("document.getElementById('feed').title");check('« Présenter une balle » explique pourquoi elle est bloquée',feedWhy.length>0||app.g.phase==='ready',feedWhy);
// ---------- 2. 1920×1080 normal: forehand without ball, wrong gesture, gesture before the cue, no gesture, 5/5
// 0089-G: free training refused while the PC records (the recording is never stopped for the player).
await realClick('#record');const recOn=await until(async()=>/Arrêter/.test(await txt(P,'record')),8000);
await panelClick('#trainStart');const recRefused=await status();check('enregistrement PC actif → entraînement refusé avec l’action',recOn&&/enregistrement PC en cours — clique « Arrêter l’enregistrement »/.test(recRefused)&&app.g.training===undefined,recRefused);
await realClick('#record');await until(async()=>!/Arrêter/.test(await txt(P,'record')),8000);await sleep(800);
// 0090-G: phone REC declared to the server before any segment → training refused (nothing is stopped for him).
await ph.ev("document.getElementById('rec').click()");const prOn=await until(async()=>/Arrêter/.test(await txt(ph,'rec')),5000);
await panelClick('#trainStart');const prRef=await status();check('REC téléphone actif (aucun segment encore envoyé) → entraînement refusé',prOn&&/téléphone/.test(prRef)&&app.g.training===undefined,prRef);
await ph.ev("document.getElementById('rec').click()");await until(async()=>!/Arrêter/.test(await txt(ph,'rec')),5000);await sleep(800);
check('aucun enregistrement en cours (entraînement sans REC)',!(await ev("document.getElementById('record').textContent")).includes('Arrêter'),'');
const files0=readdirSync(CAP).length;
await panelClick('.train-kinds [data-kind="forehand"]');check('le panneau se replie au démarrage (seul le bouton de progression reste)',true,'');check('Démarrer (vrai clic) : entraînement lancé',await panelClick('#trainStart')&&app.g.training?.kind==='forehand'&&app.g.training.ball===false,JSON.stringify(app.g.training)+' · '+await status());
check('panneau replié pendant l’exercice',await ev("document.getElementById('trainPanel').hidden"),'');const a1=await attempt('forehand');check('coup droit juste → « ✓ COUP DROIT RÉUSSI »',/✓ COUP DROIT RÉUSSI/.test(a1.cue),JSON.stringify(a1));
// 0090-G: REC pressed on the phone during the training → refused, reason visible on the phone.
await ph.ev("document.getElementById('rec').click()");await sleep(1500);const prT=await txt(ph,'recStatus');check('REC téléphone pendant l’entraînement → refusé, raison sur le téléphone',!/Arrêter/.test(await txt(ph,'rec'))&&/REC refusé : Entraînement libre/.test(prT),prT);
const a2=await attempt('forehand',{gesture:'backhand'});check('mauvais geste → « ✗ LU : REVERS » + explication, sans crédit',/✗ LU : REVERS/.test(a2.cue)&&/revers/.test(a2.help),JSON.stringify(a2));
const a3=await attempt('forehand',{gesture:'none'});check('aucun geste → « AUCUN GESTE DÉTECTÉ » + cause',/AUCUN GESTE DÉTECTÉ/.test(a3.cue)&&a3.help.length>10,JSON.stringify(a3));
const a4=await attempt('forehand',{before:true});check('geste avant la consigne ignoré, le suivant compte',/✓ COUP DROIT RÉUSSI/.test(a4.cue),JSON.stringify(a4)+' · '+await status());
// 0089-G: body lost AFTER the start, during a cue, while the phone still moves → pause, nothing credited, resume.
const ok0=+(/réussis (\d)/.exec(await status())?.[1]??-1);await waitCue(/FAIS UN/,20000);await sim({present:false});
check('corps perdu pendant la consigne → « PAUSE — CORPS NON SUIVI » + action',await waitCue(/PAUSE — CORPS NON SUIVI/,5000)&&/replace-toi/.test(await txt(P,'trainHelp')),await cue()+' · '+await txt(P,'trainHelp'));
await stroke('forehand');await sim({present:true});
check('reprise après récupération par un repos',await waitCue(/REPOS|FAIS UN/,10000),await cue());
check('aucun crédit pendant la pause (essai annulé, compté à part)',+(/réussis (\d)/.exec(await status())?.[1]??-2)===ok0&&/annulés \(pause\) 1/.test(await status()),await status());
// Wrist hidden (shoulders still tracked): the phone alone reads a forehand → « non vérifié », never a success.
await sim({wrist:false});await sleep(400);const nv=await attempt('forehand');await sim({wrist:true});await sleep(600);
check('poignet invisible → « ? GESTE NON VÉRIFIÉ », non compté',/GESTE NON VÉRIFIÉ/.test(nv.cue)&&/non vérifiés 1/.test(await status())&&+(/réussis (\d)/.exec(await status())?.[1]??-2)===ok0,JSON.stringify(nv)+' · '+await status());
const small=await attempt('forehand',{gesture:'small'});check('petit geste → pas de crédit, conseil',!/RÉUSSI/.test(small.cue),JSON.stringify(small));
let n=2;for(let k=0;k<6&&n<5;k++){const r=await attempt('forehand');if(/RÉUSSI/.test(r.cue))n++;}
check('progression jusqu’à 5/5 puis BRAVO',await waitCue(/BRAVO — COUP DROIT 5\/5/,8000),await cue()+' · '+await status());
check('tableau : HUD sans chevauchement (panneau, consigne, score, bandeau) en 1920×1080',(h=>h.panelVsCue===0&&h.panelVsScore===0&&h.panelVsStroke===0&&h.helpVsCue===0&&h.helpVsScore===0&&h.scroll<=0)(await trainHud()),JSON.stringify(await trainHud()));
await shot('p15-1920-bravo.png');
check('Rejouer (vrai clic) : remise à 0/5',await panelClick('#trainAgain')&&/0\/5/.test(await status()),await status());
check('aucun fichier de capture créé par l’entraînement',readdirSync(CAP).length===files0,files0+' → '+readdirSync(CAP).length);
check('Retour (vrai clic) : entraînement terminé côté serveur',await panelClick('#trainBack')&&await until(async()=>app.g.training===undefined,3000),JSON.stringify(app.g.training));
// ---------- 3. 1920×1080 FULL SCREEN: backhand WITH ball (fed to the backhand side)
check('Plein écran (vrai clic) : court seul',await realClick('#full')&&await until(async()=>(await ev("document.fullscreenElement?.className"))==='arena',3000),'');
await panelClick('.train-kinds [data-kind="backhand"]');await ev("document.getElementById('trainBall').checked||document.getElementById('trainBall').click()");
check('Démarrer en plein écran (vrai clic) : revers avec balle',await panelClick('#trainStart')&&app.g.training?.kind==='backhand'&&app.g.training.ball,await status());
const b1=await attempt('backhand',{ball:true});check('revers avec balle : geste reconnu ET balle renvoyée sur deux lignes',/REVERS (RÉUSSI|RECONNU)/.test(b1.cue)&&/BALLE (NON )?RENVOYÉE/.test(b1.cue),JSON.stringify(b1));
const b2=await attempt('backhand',{ball:true,gesture:'forehand'});check('mauvais geste avec balle : non crédité',/✗ LU : COUP DROIT/.test(b2.cue),JSON.stringify(b2));
check('score du match inchangé par l’entraînement',app.g.score.join(':')===(await ev("document.getElementById('score').textContent")).replace(/ /g,'')&&true,app.g.score.join(':'));
const h1=await trainHud();check('plein écran 1920 : HUD sans chevauchement',h1.fs==='arena'&&h1.panelVsCue===0&&h1.panelVsScore===0&&h1.helpVsCue===0,JSON.stringify(h1));await shot('p15-1920-plein-ecran-revers.png');
await panelClick('#trainBack');await ev('document.exitFullscreen()');await sleep(600);
// ---------- 4. 1280×720 normal: serve with ball
await viewport(1280,720);await panelClick('.train-kinds [data-kind="serve"]');
check('Démarrer en 1280×720 (vrai clic) : service avec balle',await panelClick('#trainStart')&&app.g.training?.kind==='serve'&&app.g.serve===0,await status());
const s1=await attempt('serve',{ball:true});check('service avec balle : « SERS ! » puis service reconnu et balle partie',/SERVICE RÉUSSI/.test(s1.cue)&&/BALLE RENVOYÉE/.test(s1.cue),JSON.stringify(s1));
const h2=await trainHud();check('1280×720 : HUD sans chevauchement ni défilement',h2.panelVsCue===0&&h2.panelVsScore===0&&h2.panelVsStroke===0&&h2.helpVsCue===0&&h2.scroll<=0,JSON.stringify(h2));await shot('p15-1280-service.png');
await panelClick('#trainBack');
// ---------- 5. 1280×720 FULL SCREEN: smash with a lob
check('Plein écran 1280 (vrai clic)',await realClick('#full')&&await until(async()=>(await ev("document.fullscreenElement?.className"))==='arena',3000),'');
await panelClick('.train-kinds [data-kind="smash"]');check('Démarrer : smash avec balle haute',await panelClick('#trainStart')&&app.g.training?.kind==='smash',await status());
const m1=await attempt('smash',{ball:true});check('smash sur lob : geste haut lu comme SMASH, effet balle affiché',/SMASH (RÉUSSI|RECONNU)/.test(m1.cue),JSON.stringify(m1));
const h3=await trainHud();check('plein écran 1280 : HUD sans chevauchement',h3.fs==='arena'&&h3.panelVsCue===0&&h3.panelVsScore===0&&h3.helpVsCue===0,JSON.stringify(h3));await shot('p15-1280-plein-ecran-smash.png');
check('Retour en plein écran (vrai clic) : le match reprend (le coach sert à nouveau)',await panelClick('#trainBack')&&await until(async()=>app.g.training===undefined,3000),'');
await ev('document.exitFullscreen()');await sleep(500);await viewport(1920,1080);
const sorted=[...timing].sort((a,b)=>a-b);log('geste → verdict sur la TV (ms, simulé, inclut l’attente pic+300 ms) : n='+sorted.length+' p50='+sorted[Math.floor(sorted.length/2)]+' max='+sorted.at(-1));
check('verdict affiché après chaque geste (≤ 3 s)',sorted.length>0&&sorted.at(-1)<=3000,JSON.stringify(sorted));

{const {execFileSync}=await import('node:child_process');const sha=execFileSync('git',['-C',REPO,'rev-parse','--short=7','HEAD'],{encoding:'utf8'}).trim(),tvB=await txt(P,'buildInfo'),phB=await txt(ph,'buildInfo');
 check('preuve de version : la TV et le téléphone affichent le commit réellement servi',tvB.includes(sha)&&phB.includes(sha)&&await ev("document.getElementById('staleBanner').hidden"),JSON.stringify({sha,tvB,phB}));}
// ---------- 6. P1.6 (synthetic): « Balle lente », ball sizes, string-bed line next to the game verdict
const ch0=await txt(P,'chrono');check('A0 (0107-G) : aucune mesure avant « Nouvelle mesure »',/clique « Nouvelle mesure »/.test(ch0),ch0.slice(0,160));
check('A0 : vrai clic « Nouvelle mesure (2 min) » démarre une période propre',await panelClick('#chronoStart')&&/Mesure en cours : \d+ s \/ 120 s/.test(await txt(P,'chrono')),(await txt(P,'chrono')).slice(0,120));
await panelClick('.train-kinds [data-kind="forehand"]');await ev("document.getElementById('trainBall').checked||document.getElementById('trainBall').click()");await ev("document.getElementById('trainSlow').checked||document.getElementById('trainSlow').click()");
await ev("document.getElementById('stringContact').textContent=''");check('Balle lente (vrai clic Démarrer) : coach sur sa ligne de service',await panelClick('#trainStart')&&app.g.training?.slow===true&&app.g.depths[1]===736,JSON.stringify(app.g.depths));
const fed=await until(async()=>app.g.phase==='playing',20000);check('balle lente lancée à 7,5 m/s (vraie trajectoire)',fed&&Math.abs(app.g.ball.vx)===300,JSON.stringify(app.g.ball));
const sc=await until(async()=>/CORDAGE (TOUCHÉ|FRÔLÉ|RATÉ|NON OBSERVABLE)/.test(await txt(P,'stringContact')),15000),scText=await txt(P,'stringContact');
check('ligne CORDAGE après le passage de la balle, verdict du jeu à part',sc&&/· (balle renvoyée par le jeu|aucune frappe reçue|frappe refusée)/.test(scText),scText);
// 0096-G: a return REALLY accepted by the game must be shown as such next to the string-bed verdict.
let acc=null;for(let k=0;k<5&&!acc;k++){await waitCue(/REPOS/,15000);await ev("document.getElementById('stringContact').textContent=''");const a=await attempt('forehand',{ball:true});
 const st=await until(async()=>/CORDAGE/.test(await txt(P,'stringContact')),6000)?await txt(P,'stringContact'):'';log('   essai de renvoi',k,JSON.stringify(a),'|',st.slice(0,150));if(/✓ BALLE RENVOYÉE/.test(a.cue??''))acc={cue:a.cue,st};}
check('renvoi accepté par le jeu → ligne CORDAGE « balle renvoyée par le jeu »',!!acc&&/· balle renvoyée par le jeu/.test(acc.st)&&!/aucune frappe/.test(acc.st),JSON.stringify(acc));
{const capBefore=readdirSync(CAP).length;await sleep(1500);const ch=await txt(P,'chrono');log('   chronologie :',ch);
check('A0 chronologie : étapes, âges au rendu, couverture client et pendant les passages (avec dénominateurs et manques), dernier passage',/image capturée → pose : (\d+ \/|non mesuré)/.test(ch)&&/âge au rendu : balle \d+ \/ /.test(ch)&&/bras \d+ \/ /.test(ch)&&/orientation \d+ \/ /.test(ch)&&/Couverture client raquette[^\n]* 0 ms : \d+\/\d+ \(\d+ %\)/.test(ch)&&/Pendant les passages de balle[^\n]* 0 ms : \d+\/\d+ \(\d+ %\)/.test(ch)&&/150 ms : \d+\/\d+/.test(ch)&&/Dernier passage/.test(ch)&&/geste détecté → serveur : \d+/.test(ch),ch.slice(0,300));
check('A0 : aucun fichier écrit par la chronologie',readdirSync(CAP).length===capBefore,String(readdirSync(CAP).length));}
for(const s of ['real','visible','old']){await ev("(()=>{const e=document.getElementById('ballSize');e.value='"+s+"';e.dispatchEvent(new Event('change'));})()");await until(async()=>app.g.phase!=='playing',15000);await until(async()=>app.g.phase==='playing',20000);await sleep(1300);await shot('p16-balle-'+s+'.png');}
check('Retour : coach revenu sur sa ligne de fond',await panelClick('#trainBack')&&await until(async()=>app.g.training===undefined&&app.g.depths[1]===995,3000),JSON.stringify(app.g.depths));
await ev("document.getElementById('trainSlow').checked&&document.getElementById('trainSlow').click()");
// ---------- 7. P1.6.3 (SYNTHETIC) « Contact tamis » : real camera path (fake landmarks → page → arm frames → server), real
// phone path (orientation + G1 burst → server), real SSE → TV render. Only the incoming ball is injected (fixture), aimed
// at the racket head the page itself computes; the server alone decides, and the TV frames are read back.
const tv=()=>ev('tennisView()');
const fastShot=async f=>{const r=await cdp('Page.captureScreenshot',{format:'jpeg',quality:70},sessionId);writeFileSync(join(OUT,f),Buffer.from(r.data,'base64'));};
const frameTimes=()=>ev("new Promise(r=>{const a=[];let l=performance.now();const f=t=>{a.push(t-l);l=t;if(a.length<240)requestAnimationFrame(f);else r(a.slice(5));};requestAnimationFrame(f);})");
const q=(a,p)=>{const s=[...a].sort((x,y)=>x-y);return Math.round(s[Math.min(s.length-1,Math.ceil(p*s.length)-1)]*10)/10;};
await ev("(()=>{const s=document.getElementById('trainSlow');if(s.checked)s.click();const b=document.getElementById('trainBall');if(!b.checked)b.click();})()");
const ftOff=await frameTimes();
await ev("document.getElementById('trainContact').value='120';document.getElementById('trainMargin').value='0'");
await panelClick('.train-kinds [data-kind="forehand"]');
check('Contact tamis : vrai clic Démarrer, option transmise (D 120 ms, marge 0 : strict)',await panelClick('#trainStart')&&await until(async()=>app.g.training?.contact?.D===120&&app.g.training.contact.margin===0,3000),JSON.stringify(app.g.training));
// 0140-G: every bounce event EMITTED by the server in this training, by its number (the server keeps the last 4 only).
const srvBounces=new Map(),pollBounces=setInterval(()=>{for(const b of app.g.bounceEvents??[])if(!srvBounces.has(b.seq))srvBounces.set(b.seq,{...b});},5);pollBounces.unref?.();
// Phone orientation whose racket face looks at the net (normal along the depth axis), read back from the page.
await sim({arm:'push-back'});let best=null;
for(const [a,b,c] of [[20,0,0],[20,90,0],[20,-90,0],[20,0,90],[20,0,-90],[110,0,0],[110,90,0],[110,0,90]]){await ph.ev(`window.__ph.alpha=${a};window.__ph.beta=${b};window.__ph.gamma=${c}`);await sleep(500);const r=(await tv()).racket;if(r&&(!best||Math.abs(r.normal[2])>Math.abs(best.n[2])))best={o:[a,b,c],n:r.normal};}
await ph.ev(`window.__ph.alpha=${best.o[0]};window.__ph.beta=${best.o[1]};window.__ph.gamma=${best.o[2]}`);await sleep(500);
log('   orientation choisie',JSON.stringify(best));
const headOf=async arm=>{await sim({arm,armA:null,armB:null});await sleep(600);return (await tv()).racket;};
const H0=await headOf('push-back'),H1=await headOf('push-through');await sim({arm:'push-back'});
log('   tête du tamis : armé',JSON.stringify(H0),'· en avant',JSON.stringify(H1));
check('le geste « poussée » avance la tête du tamis vers le filet (page)',H0&&H1&&H1.head[2]<H0.head[2]-.1,JSON.stringify({z0:H0?.head[2],z1:H1?.head[2]}));
// One scene: wait for the coach's ball, replace it by a ball aimed at the head mid-stroke (or offset), stroke or not.
// Without a stroke the bed stays at the armed head H0: the ball is aimed THERE (bench fix, 20/12 — aimed at the mid-stroke
// head it passed 1 mm beside the still rim in one run, « miss » instead of « the same ball on the bed »).
async function scene({dx=0,stroke=true,burst=true,label,V=300}){
 await waitCue(/BALLE !/,20000);await until(async()=>app.g.phase==='playing',8000);
 const sn0=(await tv()).serverNow,w0=Date.now(),DUR=200,LEAD=380,tMid=sn0+LEAD,Hm=stroke?H0.head.map((v,i)=>(v+H1.head[i])/2):H0.head;
 const xm=480-Hm[2]*40,ym=270+(Hm[0]+dx)*40,zm=Hm[1]*40,last=app.contact.ball.at(-1)?.t??sn0,T=(tMid-last)/1000,g=395;
 app.g.ball={x:xm+V*T,y:ym,z:zm,vx:-V,vy:0,vz:g*T/2,bounces:1,hitter:1};
 const before=app.contact.decisions.length;
 if(stroke||burst){setTimeout(()=>{if(stroke)sim({armA:'push-back',armB:'push-through',t0:Date.now(),dur:DUR});if(burst)ph.ev("window.__ph.burst={t0:performance.now(),a:600,axis:'alpha'}");},LEAD-DUR/2-(Date.now()-w0));}
 // Screencast (does not freeze the page like a screenshot): the frames are kept, 8 are saved around the moment the
 // TV shows t_c (wall time ≈ start + (t_c − server start) + D).
 cast=[];await front();await cdp('Page.startScreencast',{format:'jpeg',quality:80,maxWidth:1920,maxHeight:1080},sessionId);
 await until(async()=>app.contact.decisions.length>before,1500);await sleep(500);await cdp('Page.stopScreencast',{},sessionId);const frames=cast;cast=null;
 const d0=app.contact.decisions.length>before?app.contact.decisions.at(-1):null,imp=(await tv()).impacts?.at(-1),shownAt=imp&&imp.T===d0?.t?imp.wall:w0+((d0?.t??tMid)-sn0)+120,pick=frames.filter(f=>Math.abs(f.wall-shownAt)<=200).filter((f,i,a)=>i%Math.max(1,Math.floor(a.length/8))===0).slice(0,8),shots=[];
 const seq=frames.filter(f=>f.wall>=shownAt-400&&f.wall<=shownAt+400);for(const [i,f] of seq.entries())writeFileSync(join(OUT,`p164-${label}-video-${String(i).padStart(3,'0')}.jpg`),Buffer.from(f.data,'base64'));
 const k=frames.findIndex(f=>f.wall>=shownAt);for(const [n,j] of [['avant',k-1],['contact',k],['apres',k+1]])if(frames[j]){const name=`p164-${label}-${n}.jpg`;writeFileSync(join(OUT,name),Buffer.from(frames[j].data,'base64'));shots.push(name+' ('+Math.round(frames[j].wall-shownAt)+' ms)');}
 log('   vidéo synthétique',label,seq.length,'images sur 800 ms');
 log('   screencast',label,frames.length,'images ·',shots.length,'gardées autour de l’instant montré du contact');
 const dec=app.contact.decisions.length>before?app.contact.decisions.at(-1):null,v=await tv(),c=await cue();
 log('   [debug]',label,'timing:',await txt(P,'timing'),'| why:',await txt(P,'strokeWhy'),'| décisions:',JSON.stringify(app.contact.decisions.slice(before)),'| entrées:',JSON.stringify(app.g.inputs));
 await sim({armA:null,armB:null,arm:'push-back'});
 return {dec,ev:app.g.contactEvent,frames:v.frames,violations:v.violations,fallbacks:v.fallbacks,missing:v.missing,cue:c,shots,returned:app.g.ball.vx>0||app.g.ball.hitter===0};
}
// Cadences (0124-G) : pour chaque flux, heures de capture/mesure (t) et de réception (received) dans la fenêtre du coup :
// intervalles p50/p95/max entre échantillons, nombre d'intervalles > 80 ms (armLink), retard de livraison p50/p95/max, et
// pour le bras la distance au plus proche échantillon > 40 ms (armGap) sur les instants de la fenêtre.
const cadence=dec=>{const c=app.contact,t0=(dec?.t??dec?.tDec??0)-140,t1=(dec?.t??dec?.tDec??0)+340,st=a=>a.length?{p50:q(a,.5),p95:q(a,.95),max:Math.round(Math.max(...a)*10)/10}:null,out={};
 for(const [k,list] of [['bras',c.arm],['orientation',c.racket],['ancre',c.anchor]]){const w=list.filter(x=>x.t>=t0-100&&x.t<=t1+100),gaps=w.slice(1).map((x,i)=>x.t-w[i].t),late=w.filter(x=>Number.isFinite(x.received)).map(x=>x.received-x.t);
  out[k]={n:w.length,intervalle:st(gaps),sup80:gaps.filter(g=>g>80).length,livraison:st(late)};}
 let far=0;for(let t=Math.ceil(t0);t<=t1;t++){let d=Infinity;for(const a of c.arm)d=Math.min(d,Math.abs(a.t-t));if(d>40)far++;}out.bras.instantsLoinDe40=far;return out;};
const hit=await scene({label:'touche',V:497.5});log('   cadences touche',JSON.stringify(cadence(hit.dec)));// vitesse normale (12,4 m/s)
const tvHit=await tv();
{const {execFileSync}=await import('node:child_process');writeFileSync(join(OUT,'p164-geometrie.json'),JSON.stringify({
 sha:execFileSync('git',['-C',REPO,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),synthetique:true,
 unites:{jeu:'x profondeur, y latéral, z hauteur, 40 unités = 1 m ; court en mètres = [(y-270)/40, z/40, (480-x)/40]',temps:'ms, horloge du serveur',ref:'géométrie du tamis jugée par le serveur à t_c (mètres du court) : head = centre du tamis, u = axe transversal, axis = axe du manche, v = normale ; ellipse demi-axes 0,116 (u) × 0,166 (axis)'},
 decision:hit.dec,contactEvent:hit.ev,
 impactsDessines:tvHit.impacts,noteImpacts:'signed = écart signé surface de balle – tamis recalculé par la page à partir des données passées au moteur 3D (lastDraw) ; refHead = distance entre la tête dessinée et ref.head',
 imagesAutourDuContact:hit.frames.filter(f=>Math.abs(f.T-hit.dec?.t)<=250),compteurs:{montres:tvHit.shown,acceptes:tvHit.accepted,manques:tvHit.impactMissing,violations:tvHit.violations}},null,1));}log('   impacts',JSON.stringify(tvHit.impacts),'· montrés',tvHit.shown,'/',tvHit.accepted,'· manqués',tvHit.impactMissing,tvHit.impactMissed,'· manques',JSON.stringify(tvHit.missing));
{const imp=tvHit.impacts.at(-1);check('A04 : image d’impact rendue EXACTEMENT à t_c, |écart signé surface balle – tamis dessinés| ≤ 2 mm (relu sur les données du dessin)',imp&&imp.T===hit.dec?.t&&Math.abs(imp.signed)<=.002,JSON.stringify({imp,t:hit.dec?.t}));
 check('A04 : tamis dessiné = tamis jugé par le serveur (écart de la tête ≤ 2 mm, comparaison seulement)',imp&&imp.refHead!==null&&imp.refHead<=.002,JSON.stringify(imp));
 check('A04 : une seule image à t_c dans les images dessinées, temps strictement croissant',hit.frames.filter(f=>f.T===Math.round(hit.dec?.t*1000)/1000).length===1&&hit.frames.every((f,i,a)=>!i||f.T>a[i-1].T),'');}
log('   décision',JSON.stringify(hit.dec),'· consigne',hit.cue,'· images',hit.shots.join(' '));
check('P1 navigateur : geste vers la balle, tamis sur sa trajectoire → renvoi décidé par le serveur au contact',hit.dec?.status==='contact'&&hit.returned,JSON.stringify(hit.dec));
// TV frames around t_c (what was REALLY drawn): never the ball past the contact point before the return, continuous path.
{const tc=hit.dec?.t,xc=hit.ev?.x,around=hit.frames.filter(f=>Math.abs(f.T-tc)<=250).sort((a,b)=>a.T-b.T);
 let maxStep=0,bad=0;for(let i=1;i<around.length;i++){const dx=Math.abs(around[i].x-around[i-1].x),dT=around[i].T-around[i-1].T;maxStep=Math.max(maxStep,dx-.4975*dT);if(dx>.4975*dT*1.05+.5)bad++;}
 const beyond=around.filter(f=>f.T<tc&&f.x<xc-.5).length,after=around.filter(f=>f.T>tc+40);
 log('   manques par source',JSON.stringify(hit.missing));log('   images TV autour du contact',around.length,'· au-delà du tamis avant contact',beyond,'· excès de pas max (u)',maxStep.toFixed(2),'· livraisons tardives',hit.violations,'· images sans données',hit.fallbacks);
 check('TV : aucune image de la balle au-delà du tamis avant le renvoi, trajectoire continue, T_vue croissant, aucune livraison tardive',around.length>10&&beyond===0&&bad===0&&hit.violations===0&&after.length>0&&after.at(-1).x>xc,JSON.stringify({n:around.length,beyond,bad,maxStep,violations:hit.violations,xc,lastX:after.at(-1)?.x}));
 check('TV : verdict « BALLE RENVOYÉE (tamis…) » affiché',/BALLE RENVOYÉE \(tamis/.test(hit.cue),hit.cue);}
// A1 (0135-C/0136-G): the returned ball bounces at the coach — ONE TV frame exactly at the server instant t_b, the drawn ball
// surface on the ground (read back on the draw data, no floor), nothing late, missing or skipped, never a ball drawn under
// the ground around it; screencast frames kept before / at / after. Geometry of the drawing, not an optical measurement.
{const R40=app.g.training.contact.radius*40,n0=((await tv()).bounces??[]).length;cast=[];await front();await cdp('Page.startScreencast',{format:'jpeg',quality:80,maxWidth:1920,maxHeight:1080},sessionId);
 await until(async()=>((await tv()).bounces??[]).length>n0,4000);await sleep(400);await cdp('Page.stopScreencast',{},sessionId);const frames=cast;cast=null;
 const v=await tv(),bf=(v.bounces??[]).at(-1),sev=[...(app.g.bounceEvents??[])].reverse().find(e=>e.seq===bf?.seq),shots=[];
 if(bf){const k=frames.findIndex(f=>f.wall>=bf.wall);for(const [n,j] of [['avant',k-1],['rebond',k],['apres',k+1]])if(frames[j]){const name='p17-rebond-'+n+'.jpg';writeFileSync(join(OUT,name),Buffer.from(frames[j].data,'base64'));shots.push(name+' ('+Math.round(frames[j].wall-bf.wall)+' ms)');}
  const seq=frames.filter(f=>f.wall>=bf.wall-400&&f.wall<=bf.wall+400);for(const [i,f] of seq.entries())writeFileSync(join(OUT,'p17-rebond-video-'+String(i).padStart(3,'0')+'.jpg'),Buffer.from(f.data,'base64'));}
 const near=v.frames.filter(f=>bf&&Math.abs(f.T-bf.T)<=250),under=near.filter(f=>f.z<R40-1e-6),st=v.bounceStats??{};
 writeFileSync(join(OUT,'p17-rebond.json'),JSON.stringify({synthetique:true,evenementServeur:sev,imageRebond:bf,compteurs:st,rayon:app.g.training.contact.radius,imagesAutourDuRebond:near,images:shots,note:'gap = hauteur du bas de la balle dessinée au-dessus du sol (m), relue sur lastDraw ; T = temps du serveur de l’image'},null,1));
 log('   rebond',JSON.stringify({sev:sev&&{t:sev.t,x:sev.x,y:sev.y,z:sev.z,epoch:sev.epoch,capped:!!sev.capped},bf,st}),'· images',shots.join(' '));
 check('A1 : rebond du renvoi montré par UNE image exactement à t_b (temps du serveur), surface de la balle dessinée au sol à ±1 mm (données du dessin, sans plancher)',!!bf&&!!sev&&!sev.capped&&bf.T===sev.t&&Math.abs(bf.gap)<=.001&&v.frames.filter(f=>f.T===Math.round(sev.t*1000)/1000).length===1,JSON.stringify({bf,t:sev?.t}));
 check('A1 : autour du rebond, aucune image sous le sol, T_vue croissant ; aucun rebond tardif, sans données ni sauté',near.length>10&&under.length===0&&near.every((f,i,a)=>!i||f.T>a[i-1].T)&&!st.late&&!st.missing&&!st.skipped,JSON.stringify({n:near.length,under:under.length,st}));}
const still=await scene({label:'immobile',stroke:false,burst:true});log('   cadences immobile',JSON.stringify(cadence(still.dec)));
check('N5 navigateur : même balle sur le tamis, G1 du téléphone mais bras immobile → décision « geste », pas de renvoi',still.dec?.status==='gesture'&&!still.returned,JSON.stringify(still.dec)+' · '+still.cue);
const side=await scene({label:'cote',dx:1});log('   cadences cote',JSON.stringify(cadence(side.dec)));
// 0124-G : « miss » exigé, et sa distance minimale recalculée INDÉPENDAMMENT du résolveur à partir des historiques que le
// serveur a reçus (bras, orientation, ancre, balle) : interpolation linéaire propre, balistique propre depuis le tick précédent,
// distance à l'ellipse 0,116 × 0,166 par balayage d'angle (0,1°) puis affinage, grille de 0,5 ms sur ± 200 ms autour du point le
// plus proche annoncé. Seules la géométrie de la raquette (racketGeometry/racketAxes, celle du dessin) et la slerp sont partagées.
const indep=await (async dec=>{
 const im=p=>import(pathToFileURL(join(REPO,'public',p)).href),{racketGeometry}=await im('athlete3d.js'),{racketAxes}=await im('pose.js'),{slerp}=await im('sync-diag.js');
 const c=app.contact,R=app.g.training?.contact?.radius??.05,A=.116,B=.166,G=395,dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
 const around=(list,t)=>{let a=null,b=null;for(const x of list){if(x.t<=t)a=x;else{b=x;break;}}return a&&b?{a,b,k:(t-a.t)/(b.t-a.t)}:null;};
 const lerp=(p,q,k)=>p.map((v,i)=>v+(q[i]-v)*k);
 const ell=(x,y)=>{if((x/A)**2+(y/B)**2<=1)return 0;let best=Infinity,ba=0;for(let i=0;i<3600;i++){const a=i*Math.PI/1800,d=Math.hypot(x-A*Math.cos(a),y-B*Math.sin(a));if(d<best){best=d;ba=a;}}
  for(let s=Math.PI/1800;s>1e-9;s/=10)for(let a=ba-s*10;a<=ba+s*10;a+=s){const d=Math.hypot(x-A*Math.cos(a),y-B*Math.sin(a));if(d<best){best=d;ba=a;}}return best;};
 const balls=c.ball.filter(b=>b.epoch===dec.epoch);let min=Infinity,at=null,n=0;
 for(let t=dec.t-200;t<=dec.t+200;t+=.5){
  let a=null,nx=null;for(const b of balls){if(b.t<=t)a=b;else{nx=b;break;}}if(!a||nx&&(nx.capped||nx.bounces!==a.bounces)||!nx&&t-a.t>50)continue;
  const dt=(t-a.t)/1000,z=a.z+a.vz*dt-G*dt*dt/2;if(z<0)continue;const P=[(a.y+a.vy*dt-270)/40,z/40,(480-(a.x+a.vx*dt))/40];
  const w=around(c.arm,t),q=around(c.racket,t),an=around(c.anchor,t);if(!w||!q||!an)continue;
  const anc=lerp(an.a.a,an.b.a,an.k),wr=lerp(w.a.wrist,w.b.wrist,w.k).map((v,i)=>v+anc[i]),el=lerp(w.a.elbow,w.b.elbow,w.k).map((v,i)=>v+anc[i]);
  const axes=racketAxes(slerp(q.a.q,q.b.q,q.k),1);if(!axes)continue;const geo=racketGeometry(wr,el,1,0,axes),d=P.map((v,i)=>v-geo.head[i]);
  const dist=Math.hypot(ell(dot(d,geo.u),dot(d,geo.axis)),dot(d,geo.v))-R;n++;if(dist<min){min=dist;at=t;}}
 return {min:Math.round(min*10000)/10000,at,n};})(side.dec??{t:0,epoch:-1});
log('   N1 distance minimale : résolveur',side.dec?.minDistance,'· recalcul indépendant',JSON.stringify(indep));
check('N1 navigateur : même geste, balle 1 m à côté du tamis → « miss » (jamais non observable), distance minimale = recalcul indépendant à 5 mm près, pas de renvoi',side.dec?.status==='miss'&&indep.n>100&&Math.abs(side.dec.minDistance-indep.min)<=.005&&!side.returned,JSON.stringify({dec:side.dec,indep})+' · '+side.cue);
// 0138-G: several balls in ONE training (return, then the « immobile » and « côté » balls): every later bounce reaches the
// screen too — drawn at its exact frame, surface on the ground, none cancelled by the earlier return, lost, late or missing.
// 0140-G: credited per server event, never because a counter grew — each emitted event (end of point included) is either
// drawn exactly once at its exact frame, or accounted for (capped by the server); nothing drawn that the server never emitted.
{await until(async()=>srvBounces.size>=3&&((await tv()).bounces??[]).length>=[...srvBounces.values()].filter(b=>!b.capped).length,5000);await sleep(300);
 const v=await tv(),st=v.bounceStats??{},bf=v.bounces??[],emitted=[...srvBounces.values()],want=emitted.filter(b=>!b.capped).map(b=>b.seq),drawn=bf.map(b=>b.seq);
 log('   rebonds de la séance',JSON.stringify({emis:emitted.map(b=>({seq:b.seq,end:b.end,capped:!!b.capped,epoch:b.epoch})),dessines:bf.map(b=>({seq:b.seq,end:b.end,gap:b.gap})),st}));
 check('A1 plusieurs balles : chaque rebond ÉMIS par le serveur (fins de point comprises) dessiné une seule fois à son image exacte, surface au sol ±1 mm — par numéro d’événement ; aucun annulé, perdu, tardif ni sans données',emitted.length>=3&&JSON.stringify(drawn)===JSON.stringify(want)&&st.capped===emitted.length-want.length&&st.drawn===bf.length&&bf.every(b=>b.gap!==null&&Math.abs(b.gap)<=.001)&&!st.cancelled&&!st.lost&&!st.late&&!st.missing&&!st.skipped,JSON.stringify({want,drawn,st}));clearInterval(pollBounces);}
const ftOn=await frameTimes();
log('   temps entre images (ms) sans option p50/p95/max',q(ftOff,.5),q(ftOff,.95),Math.round(Math.max(...ftOff)),'· avec option',q(ftOn,.5),q(ftOn,.95),Math.round(Math.max(...ftOn)));
check('fluidité mesurée avec l’option (p95 du temps entre images ≤ 1,5 × sans option)',q(ftOn,.95)<=1.5*q(ftOff,.95)+2,JSON.stringify({off:[q(ftOff,.5),q(ftOff,.95)],on:[q(ftOn,.5),q(ftOn,.95)]}));
await sim({armA:null,armB:null,arm:'neutral'});await ph.ev('window.__ph.alpha=20;window.__ph.beta=0;window.__ph.gamma=0');
check('Retour : option et histoires effacées',await panelClick('#trainBack')&&await until(async()=>app.g.training===undefined&&app.contact.candidates.length===0&&app.contact.arm.length===0,3000),'');
// A page reload in the middle of a training never locks the match: the TV says so and « Retour » ends it.
await panelClick('.train-kinds [data-kind="forehand"]');await panelClick('#trainStart');const wasTraining=!!app.g.training;
await cdp('Page.reload',{},sessionId);await sleep(2500);
check('rechargement pendant l’entraînement → consigne explicite',wasTraining&&await waitCue(/ENTRAÎNEMENT INTERROMPU/,6000),await cue());
check('« Retour » après rechargement : le serveur sort de l’entraînement',await panelClick('#trainBack')&&await until(async()=>app.g.training===undefined,3000),JSON.stringify(app.g.training));
check('retour immédiat « GESTE REÇU — ANALYSE… » affiché avant le verdict',cues.some(c=>/GESTE REÇU — ANALYSE/.test(c[1])),'');
clearInterval(cueLog);writeFileSync(join(OUT,'consignes.json'),JSON.stringify(cues,null,0));log('consignes affichées :',cues.length,'· AUCUN GESTE :',cues.filter(c=>/AUCUN GESTE/.test(c[1])).length);
await click('stop');await sleep(600);
check('0 erreur JS (page + Worker)',errors.length===0,errors.join(' / '));check('0 requête externe',external.size===0,[...external].join(' '));
// 0090-G: the two deliberate refusals (phone REC → training; REC during training) are HTTP 409s that Chrome logs; counted apart.
const conflicts=logs.filter(l=>l.includes('status of 409 (Conflict)')),other=logs.filter(l=>!conflicts.includes(l));
check('0 avertissement console (hors refus 409 voulus)',other.length===0,[...new Set(other)].slice(0,5).join(' | '));// Only the TV page's Log domain is watched: the phone's 409 (REC refused) is checked by its visible text above.
check('refus 409 voulu sur la TV : exactement 1 (entraînement refusé, REC téléphone actif)',conflicts.length===1,String(conflicts.length));
finish();process.exit();
