// SYNTHÉTIQUE — hauteur DESSINÉE au rebond par la vue retardée (view-time.ballAt, interpolation linéaire entre ticks).
// usage : node scripts/audit-physique/rebond-vue.mjs (racine du dépôt déduite)
import {pathToFileURL,fileURLToPath} from 'node:url';import {join} from 'node:path';
const R=process.argv[2]??fileURLToPath(new URL('../..',import.meta.url)),imp=p=>import(pathToFileURL(join(R,p)).href);
const {newGame,reset,setPlacement,bodyPosition,tick}=await imp('engine.mjs'),{launchRoom,roomLine}=await imp('public/room-rules.js'),V=await imp('public/view-time.js');
for(const tickMs of [33,47]){const res=[];
 for(let phase=0;phase<tickMs;phase+=3){const g=newGame();g.mode='solo';g.players=['Ludo','IA'];g.aiSlot=1;setPlacement(g,'room');reset(g);bodyPosition(g,0,1000,{depth:0});g.training={kind:'forehand',ball:true,last:null};
  g.phase='ready';g.serve=1;launchRoom(g,1,0,.32,'serve',{atLine:roomLine(g,0)});const v=V.createViewTrack();let t=1000+phase;
  // avance de `phase` ms pour décaler la grille des ticks par rapport au rebond
  g.body.at=t;tick(g,phase/1000,t);let tb=null;
  for(let k=0;k<200&&g.phase==='playing';k++){V.pushBall(v,t,{...g.ball});const b0=g.ball.bounces;t+=tickMs;g.body.at=t;tick(g,tickMs/1000,t);if(b0===0&&g.ball.bounces===1&&tb===null)tb=t;}
  let minZ=Infinity;for(let T=tb-tickMs;T<=tb+tickMs;T+=1){const p=V.ballAt(v,T);if(p)minZ=Math.min(minZ,p.z);}res.push(minZ/40*100);}
 res.sort((a,b)=>a-b);console.log(`ticks ${tickMs} ms : hauteur minimale du CENTRE dessiné autour du rebond, sur ${res.length} calages : min ${res[0].toFixed(1)} cm, médiane ${res[res.length>>1].toFixed(1)} cm, max ${res.at(-1).toFixed(1)} cm (rayon visible 5 cm)`);}
