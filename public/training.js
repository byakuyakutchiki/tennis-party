// P1.5 solo gesture training (0087-G). Pure logic shared by /play and the tests: no DOM, no network.
// The REQUESTED gesture is never given to the classifier: it only decides how the TV explains the result.
// Nothing is recorded: training works without the PC or phone REC.
export const TRAINING_KINDS=['forehand','backhand','serve','smash'];
export const TRAINING_NAMES={forehand:'COUP DROIT',backhand:'REVERS',serve:'SERVICE',smash:'SMASH'};
const READ_NAMES={forehand:'COUP DROIT',backhand:'REVERS',serve:'SERVICE',smash:'SMASH',no_stroke:'PAS DE FRAPPE',unknown:'GESTE INDÉTERMINÉ'};
// UX proposals, not validated thresholds: rest before each cue, time to answer, verdict display, repetitions.
export const REST_MS=1000,ANSWER_MS=6000,BALL_ANSWER_MS=7000,SWING_WAIT_MS=1500,FEEDBACK_MS=2200,REPS=5;
const OVERHEAD=['serve','smash'];
// Engine refusal reasons → what the player can change.
export const REFUSAL_HELP={too_far:'balle hors de portée à cet instant : frappe un peu plus tôt ou plus tard',out_of_reach:'balle trop loin sur le côté : décale-toi vers elle',
 height:'balle pas à bonne hauteur : attends qu’elle redescende ou remonte',cooldown:'deux frappes trop rapprochées : un seul geste',other_turn:'la balle ne venait pas vers toi',
 other_serve:'ce n’est pas à toi de servir',tracking_lost:'corps perdu par la caméra au moment de frapper',practice_no_ball:'exercice sans balle',
 contact_miss:'ton tamis est passé à côté de la balle : place la raquette sur sa trajectoire',contact_gesture:'la balle a rencontré un tamis immobile ou qui reculait : avance la raquette vers la balle',
 contact_unobservable:'contact non observable (bras ou téléphone perdu) : reste dans le champ de la caméra',contact_late:'décision trop tardive pour être montrée à temps : essaie un délai D plus grand',
 contact_angle:'face du tamis tournée de côté : la balle serait repartie à travers la raquette',contact_discontinuity:'la balle avait déjà rebondi ou le point était fini',contact_duplicate:'un seul geste par balle',
 contact_no_clock:'heure du geste inconnue : recentre le téléphone'};
// Preflight: each failing check names the action that fixes it (never a silent disabled button).
export function trainingChecks({phone,sensorsAgeMs,centred,body,room,ball}){
 return [
  {key:'room',ok:!!room,label:'Partie solo 3D',fail:'pas de partie solo 3D',action:'clique sur « Nouveau solo 3D »'},
  {key:'phone',ok:!!phone,label:'Téléphone connecté',fail:'téléphone non connecté',action:'scanne le QR code avec le téléphone et entre ton prénom'},
  {key:'sensors',ok:Number.isFinite(sensorsAgeMs)&&sensorsAgeMs<1000,label:'Capteurs du téléphone actifs',fail:'capteurs du téléphone muets',action:'sur le téléphone, appuie sur « Activer ma raquette »'},
  {key:'centred',ok:!!centred,label:'Raquette centrée',fail:'raquette pas encore centrée',action:'sur le téléphone, appuie sur « Recentrer », haut du téléphone vers la TV'},
  {key:'body',ok:!!body,label:'Corps suivi par la caméra',fail:'corps non suivi par la caméra',action:'active la caméra, calibre une fois, puis replace-toi dans le cadre'},
 ];
}
// Why a cue got no gesture at all: the first broken link, else the gesture was too small or too slow.
export function diagnoseNone({checks=[],swings=0}){
 const bad=checks.find(c=>!c.ok);if(bad)return bad.fail+' — '+bad.action;
 if(swings>0)return 'frappe reçue mais geste non mesuré (capteurs ou horloge du téléphone incomplets)';
 return 'aucun geste assez rapide : fais un geste naturel et ample, sans le ralentir';
}
// 0089-G: a training success needs the CAMERA to corroborate the gesture. Phone-only readings (body or wrist not
// seen), and context-only overhead readings, are never credited and never blamed on the player.
export const CORROBORATED={forehand:['fusion','camera'],backhand:['fusion','camera'],serve:['camera+context'],smash:['camera+context']};
// Verdict of one attempt. gesture: {label, reasons, sources, start, peak} from the classifier (or null); swing:
// the engine answer to the G1 request carried by THAT gesture (or null).
export function judge(kind,ball,{gesture=null,swing=null,diag=''}={}){
 if(!gesture)return {result:'none',success:false,title:'AUCUN GESTE DÉTECTÉ',help:diag};
 const label=gesture.label,why=gesture.reasons?.at(-1)??'';
 if(gesture.untimed)return {result:'unobservable',success:false,title:'? GESTE NON VÉRIFIÉ',help:'horloge du téléphone absente : geste non daté, non compté'};
 if(label!=='no_stroke'&&!(CORROBORATED[label]??['fusion','camera']).includes(gesture.sources))
  return {result:'unobservable',success:false,title:'? GESTE NON VÉRIFIÉ',help:'la caméra n’a pas vu ton bras pendant le geste (lu au téléphone seul) : replace-toi dans le cadre — essai non compté'};
 // Without a ball, serve and smash are the same raised-arm gesture: the game context names them, not the gesture.
 const overheadNoBall=!ball&&OVERHEAD.includes(kind)&&OVERHEAD.includes(label);
 const recognised=label===kind||overheadNoBall;
 if(recognised){
  const out={result:'recognised',title:'✓ '+TRAINING_NAMES[kind]+' RÉUSSI',help:overheadNoBall?'geste haut reconnu — service ou smash se décide par le jeu (à toi de servir / balle haute), pas par le geste':''};
  if(!ball)return {...out,success:true};
  if(!swing)return {...out,success:false,title:'✓ '+TRAINING_NAMES[kind]+' RECONNU',ballLine:'✗ BALLE NON RENVOYÉE',help:'le téléphone n’a pas envoyé de frappe pour ce geste'};
  const ok=swing.reason===(kind==='serve'?'serve':'return');
  return {...out,success:ok,title:'✓ '+TRAINING_NAMES[kind]+(ok?' RÉUSSI':' RECONNU'),ballLine:ok?'✓ BALLE RENVOYÉE'+(swing.contact?(swing.contact.assisted?' (tamis, contact assisté)':' (tamis)'):''):'✗ BALLE NON RENVOYÉE',help:ok?'':REFUSAL_HELP[swing.reason]??swing.reason};
 }
 if(label==='unknown')return {result:'unknown',success:false,title:'? GESTE INDÉTERMINÉ',help:why||'téléphone et caméra ne sont pas d’accord'};
 if(label==='no_stroke')return {result:'small',success:false,title:'? PAS DE FRAPPE LUE',help:'rotation trop faible : geste plus ample et plus franc'};
 const side={forehand:'côté coup droit',backhand:'côté revers'}[label];
 return {result:'wrong',success:false,title:'✗ LU : '+READ_NAMES[label],help:(side?'le geste est parti du '+side:'bras au-dessus de la tête')+(why?' · '+why:'')};
}
// One exercise. Driven by the TV: tick() with the time and the quiet/ready state, stroke() and swing() when the
// game reports them. Only the FIRST gesture after a cue counts; earlier or extra gestures are ignored (counted).
// Phases: rest → cue → feedback → rest … → done; 'paused' whenever a needed source is lost (blocked), from rest
// or cue: the open attempt is void (no verdict, no success), and the exercise resumes with a rest once recovered.
export function createTraining({kind,ball=false,reps=REPS}){
 if(!TRAINING_KINDS.includes(kind))throw Error('Exercice inconnu');
 const s={kind,ball,reps,phase:'rest',restAt:null,successes:0,attempts:0,unverified:0,voided:0,ignored:0,cueAt:null,gesture:null,gestureAt:null,received:null,swing:null,verdict:null,verdictAt:null,pause:null,history:[],swings:[]};
 const finish=(now,diag)=>{s.verdict=judge(kind,ball,{gesture:s.gesture,swing:s.swing,diag});s.verdictAt=now;s.phase='feedback';
  // An unobservable attempt is neither a success nor an attempt of the player: counted apart.
  if(s.verdict.result==='unobservable')s.unverified++;else{s.attempts++;if(s.verdict.success)s.successes++;}
  s.history.push({result:s.verdict.result,success:s.verdict.success,read:s.gesture?.label??null,sources:s.gesture?.sources??null,swing:s.swing?.reason??null});};
 const clear=()=>{s.cueAt=null;s.gesture=null;s.swing=null;s.gestureAt=null;s.received=null;s.swings=[];};
 return {state:s,
  // quietSince: time of the last gesture/swing activity (rest = no activity for REST_MS); ready: the game can
  // present a ball now. Returns 'cue' when a new attempt starts (the TV then feeds the ball if any).
  // blocked: the first failing check ({fail, action}) while running, or null.
  tick(now,{quietSince=-Infinity,ready=true,diag='',blocked=null}={}){
   if(blocked&&(s.phase==='rest'||s.phase==='cue')){if(s.phase==='cue')s.voided++;s.phase='paused';s.pause=blocked;clear();return 'paused';}
   if(s.phase==='paused'){if(blocked){s.pause=blocked;return null;}s.phase='rest';s.restAt=now;s.pause=null;return 'rest';}
   // The rest is SHOWN for at least REST_MS after each verdict, and needs REST_MS without any gesture.
   if(s.phase==='rest'&&s.restAt===null)s.restAt=now;
   if(s.phase==='rest'&&now-s.restAt>=REST_MS&&now-quietSince>=REST_MS&&(!ball||ready)){s.phase='cue';clear();s.cueAt=now;return 'cue';}
   if(s.phase==='cue'){
    if(s.gesture&&(!ball||s.swing||now-s.gestureAt>=SWING_WAIT_MS)){finish(now,diag);return 'verdict';}
    if(!s.gesture&&now-s.cueAt>=(ball?BALL_ANSWER_MS:ANSWER_MS)){finish(now,diag);return 'verdict';}
   }
   if(s.phase==='feedback'&&now-s.verdictAt>=FEEDBACK_MS){s.phase=s.successes>=reps?'done':'rest';s.restAt=now;return s.phase;}
   return null;
  },
  // Only a gesture that STARTED after the cue counts (start ≥ cueAt). An undated gesture (no phone clock) closes
  // the attempt as unobservable; an earlier, late or duplicate one is ignored.
  stroke(g){
   if(s.phase!=='cue'||s.gesture||!g){s.ignored++;return false;}
   const dated=Number.isFinite(g.start)&&Number.isFinite(g.peak);
   if(dated&&g.start<s.cueAt){s.ignored++;return false;}
   if(!dated&&Number.isFinite(g.arrival)&&g.arrival<s.cueAt){s.ignored++;return false;}
   s.gesture=dated?g:{...g,untimed:true};s.gestureAt=g.at??g.peak??g.arrival;s.swing=g.requestId?s.swings.find(w=>w.requestId===g.requestId)??null:null;return true;},
  // Movement received before the classification (shown as « analyse… »): only for a gesture started after the cue.
  received(g,now){if(s.phase==='cue'&&!s.received&&!(Number.isFinite(g?.start)&&g.start<s.cueAt))s.received=now;},
  // The G1 request usually reaches the TV BEFORE the classification (shown after the peak): kept until then.
  swing(w){if(s.phase!=='cue'||!w?.requestId)return false;s.swings.push(w);if(s.gesture&&!s.swing&&w.requestId===s.gesture.requestId)s.swing=w;return true;},
  restart(){Object.assign(s,{phase:'rest',restAt:null,successes:0,attempts:0,unverified:0,voided:0,ignored:0,verdict:null,pause:null,history:[]});clear();}};
}
