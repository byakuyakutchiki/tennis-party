// SYNTHÉTIQUE — contre-expertise 0120-C : reproduit les constats de l'audit physique sur le code réel (aucune modification).
// usage : node scripts/audit-physique/repro.mjs (racine du dépôt déduite)
import {pathToFileURL,fileURLToPath} from 'node:url';
import {join} from 'node:path';
const R=process.argv[2]??fileURLToPath(new URL('../..',import.meta.url)),imp=p=>import(pathToFileURL(join(R,p)).href);
const E=await imp('engine.mjs'),RR=await imp('public/room-rules.js'),SW=await imp('public/strike-window.js'),CR=await imp('public/contact-resolver.js');
const {newGame,reset,setPlacement,bodyPosition,tick}=E,{launchRoom,roomBase,roomLine,GRAVITY,NET_HEIGHT,BASELINE_HALF,BALL_SIZES}=RR;
const m=u=>u/40,f=(x,n=2)=>x===null||x===undefined?'—':(+x).toFixed(n);
// Entraînement : le coach (IA) ne renvoie pas, la mesure porte sur UN vol.
function room(){const g=newGame();g.mode='solo';g.players=['Ludo','IA'];g.aiSlot=1;setPlacement(g,'room');reset(g);bodyPosition(g,0,1000,{depth:0});g.training={kind:'forehand',ball:true,last:null};return g;}
// Vol complet au pas de 1/120 s par le vrai tick : apex, filet, 1er rebond (x et t), passage à la ligne de l'adversaire.
function fly(g,{lineOf=null}={}){let t=0;const r={apex:g.ball.z,net:null,bounce:null,tb:null,line:null,end:null};const L=lineOf===null?null:roomLine(g,lineOf);
 for(let k=0;k<2000&&g.phase==='playing';k++){const x0=g.ball.x,b0=g.ball.bounces;g.body.at=1000+t*1000;tick(g,1/120,g.body.at);t+=1/120;const b=g.ball;
  if(g.phase!=='playing'){r.end=t;break;}r.apex=Math.max(r.apex,b.z);if(r.net===null&&(x0-480)*(b.x-480)<=0)r.net=b.z;if(b0===0&&b.bounces===1){r.bounce=b.x;r.tb=t;}
  if(L!==null&&r.line===null&&(x0-L)*(b.x-L)<=0){r.line={t,z:b.z,vz:b.vz};break;}}
 return r;}
const out=[];const say=s=>{out.push(s);console.log(s);};

say('## C1 — puissance 0/50/100 %, frappe du joueur (J1) à 1,20 m');
for(const x0 of [roomBase(0),480-BASELINE_HALF]){say(`départ x=${x0} (${f(m(480-x0))} m du filet)`);
 for(const power of [0,.5,1]){const g=room();g.phase='playing';g.ball={x:x0,y:270,z:48,vx:-300,vy:0,vz:0,bounces:0,hitter:1};launchRoom(g,0,0,power,'return');const v={...g.ball};
  const r=fly(g);say(`  P=${power*100}% : vx=${f(m(v.vx))} m/s vz=${f(m(v.vz))} m/s angle=${f(Math.atan2(v.vz,v.vx)*180/Math.PI,1)}° apex=${f(m(r.apex))} m filet=${f(m(r.net))} m rebond x=${f(r.bounce,1)} (${f(m(r.bounce-480),2)} m après filet) t=${f(r.tb,3)} s`);}}

say('\n## C1b — la hauteur et la vitesse ENTRANTES ne changent pas la sortie (P=50 %)');
for(const [z,vx,vz] of [[20,-470,-100],[48,-470,0],[100,-300,150],[48,-800,-300]]){const g=room();g.phase='playing';g.ball={x:roomBase(0),y:270,z,vx,vy:0,vz,bounces:0,hitter:1};launchRoom(g,0,0,.5,'return');const v={...g.ball},r=fly(g);
 say(`  entrée z=${f(m(z))} m v=(${f(m(vx))}, ${f(m(vz))}) m/s → sortie v=(${f(m(v.vx))}, ${f(m(v.vz))}) m/s rebond x=${f(r.bounce,1)} apex=${f(m(r.apex))} m`);}

say('\n## C1c — l\'orientation du tamis et la vitesse de la tête ne sont pas des entrées de launchRoom');
say('  signature : launchRoom(g,i,aim,power,kind,{slow,atLine}) — '+launchRoom.length+' paramètres positionnels ; server.mjs:82 passe c.aim, c.power (téléphone), jamais r.normal ni r.headToward');

say('\n## C2 — rebond → ligne du joueur : balle normale vs balle lente (ravitaillement coach)');
for(const slow of [false,true]){const g=room();if(slow)g.depths[1]=480+256;g.phase='ready';g.serve=1;
 launchRoom(g,1,0,.32,'serve',{slow,atLine:roomLine(g,0)});const r=fly(g,{lineOf:0});
 say(`  ${slow?'lente ':'normale'} : 1er rebond x=${f(r.bounce,1)} à t=${f(r.tb,3)} s ; ligne joueur à t=${f(r.line?.t,3)} s z=${f(m(r.line?.z))} m → rebond→ligne ${f((r.line.t-r.tb)*1000,0)} ms ; vol total ${f(r.line.t,2)} s`);}

say('\n## C3 — rebond au sol : centre vs surface');
{const g=room();g.phase='playing';g.ball={x:400,y:270,z:40,vx:-400,vy:0,vz:-200,bounces:0,hitter:1};let t=0,prev=null,low=null;
 for(let k=0;k<200&&g.phase==='playing';k++){const z0=g.ball.z,b0=g.ball.bounces;g.body.at=1000+t*1000;tick(g,1/120,g.body.at);t+=1/120;if(b0===0&&g.ball.bounces===1){low={zBefore:z0,t};break;}}
 for(const [n,R] of Object.entries(BALL_SIZES))say(`  rayon ${n} ${R} m : le moteur rebondit centre à 0 ; la surface est déjà ${f(R*100,1)} cm sous le sol ; court3d dessine z=max(R·40, z) → la balle dessinée glisse à plat sur ${f(R*100,1)} cm de hauteur`);
 say(`  sous-pas où le rebond est détecté : z avant = ${f(m(low.zBefore)*100,2)} cm ; le rebond remet z=0 sans recaler x au contact (erreur ≤ vx·h = ${f(m(400)/120*100,1)} cm)`);}

say('\n## C4 — filet : test sur le CENTRE (z ≤ 37 u = 0,925 m), sans rayon');
for(const dz of [-1,1,2]){const g=room();g.phase='playing';const z=NET_HEIGHT+dz;g.ball={x:479,y:270,z,vx:600,vy:0,vz:0,bounces:0,hitter:0};const r=fly(g);
 say(`  centre au filet ≈ ${f(m(r.net??z)*100,1)} cm (filet 92,5 cm) : ${r.bounce!==null?'passe':'faute'} — avec rayon visible 5 cm, la balle couvre ${f(m(r.net??z)*100-5,1)}–${f(m(r.net??z)*100+5,1)} cm`);}

say('\n## C5 — vitesses de sortie (P=0 → 100 %) comparées au tennis réel');
say(`  vx sortie : ${f(m(425))} → ${f(m(570))} m/s (${f(m(425)*3.6,0)} → ${f(m(570)*3.6,0)} km/h) ; aucun frottement d'air, aucun effet`);

say('\n## C6 — le geste ne choisit que aim∈[−1,1] (latéral) et power∈[0,1] ; profondeur fixée à DEEP_TARGET=430 (rebond à '+f(m(430),2)+' m du filet)');
console.log('\nFIN');
