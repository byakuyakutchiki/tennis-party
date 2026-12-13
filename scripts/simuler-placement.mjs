// Recette G1b : balles synthétiques reproductibles envoyées vers J1 puis J2, sans geste humain.
// Mesure si la raquette est à portée (|Δy| ≤ 75 px, règle du serveur) quand la balle franchit la ligne du joueur,
// en placement assisté et avec l'ancien suivi automatique (bouton tactile, 490 px/s), plus les demi-tours et la course
// de la raquette (un placement lisible va droit au point d'arrivée). Aucune donnée réelle.
// Usage : node scripts/simuler-placement.mjs [nombre de balles]
import {pathToFileURL} from 'node:url';
import {newGame,reset,tick,setPlacement,W,H} from '../engine.mjs';

function rng(seed){return()=>{seed=(seed*1664525+1013904223)>>>0;return seed/2**32;};}

// Une balle part du côté opposé ; on avance le moteur par pas de 33 ms (cadence serveur) jusqu'à la ligne du joueur.
export function essai(slot,placement,r){
  const g=newGame();g.players=['A','B'];g.mode='solo';g.aiSlot=1-slot;reset(g);
  if(placement!=='touch')setPlacement(g,placement);else setPlacement(g,'tilt');
  g.phase='playing';g.paddles[slot]=55+r()*(H-110);const dir=slot===0?-1:1;
  g.ball={x:slot===0?W-110:110,y:25+r()*(H-50),vx:dir*(430+r()*290),vy:(r()*2-1)*340};
  const line=slot===0?100:W-100;let now=0,prev=g.paddles[slot],sens=0,demi=0,course=0;
  for(let k=0;k<200;k++){const before=g.ball.x;now+=33;tick(g,.033,now);const d=g.paddles[slot]-prev;prev=g.paddles[slot];course+=Math.abs(d);if(Math.abs(d)>.5){if(sens&&Math.sign(d)!==sens)demi++;sens=Math.sign(d);}
    if(g.phase!=='playing')return {portee:false,ecart:Infinity};
    if((before-line)*(g.ball.x-line)<=0){const ecart=Math.abs(g.ball.y-g.paddles[slot]);return {portee:ecart<=75,ecart,demi,course};}}
  return {portee:false,ecart:Infinity};
}

export function campagne(n=2000,seed=7){
  const out={};
  for(const placement of ['assist','touch'])for(const slot of [0,1]){const r=rng(seed+slot);let ok=0,demi=0,course=0;const e=[];
    for(let i=0;i<n;i++){const x=essai(slot,placement,r);if(x.portee)ok++;if(Number.isFinite(x.ecart))e.push(x.ecart);demi+=x.demi??0;course+=x.course??0;}
    e.sort((a,b)=>a-b);out[placement+'_J'+(slot+1)]={aPortee:Math.round(ok/n*1000)/10+' %',ecartMedianPx:Math.round(e[e.length>>1]),ecartP95Px:Math.round(e[Math.floor(e.length*.95)]),demiToursParBalle:Math.round(demi/n*100)/100,courseMoyennePx:Math.round(course/n)};}
  return out;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)console.log(JSON.stringify(campagne(Number(process.argv[2])||2000),null,1));
