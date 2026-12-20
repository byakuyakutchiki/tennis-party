// Faux MediaPipe P1.6.3 (SYNTHÉTIQUE) : + geste continu entre deux poses (armA → armB, départ t0 en Date.now(), durée dur).
// Faux MediaPipe P1.4 (SYNTHÉTIQUE) : buste vu de face, pieds facultatifs, bras pilotés. Jamais la webcam réelle.
// BroadcastChannel('sim') : present, x, s, arm, feet (false = bas du corps hors cadre), wrist (false = poignets masqués), jitter, delay.
const sim=globalThis.__sim={present:true,x:.5,foot:.865,s:.875,arm:'neutral',feet:false,wrist:true,jitter:0,delay:0,calls:0};
try{new BroadcastChannel('sim').onmessage=e=>Object.assign(sim,e.data);}catch{}
const BASE={0:[0,-.40],11:[.08,-.25],12:[-.08,-.25],13:[.12,-.12],14:[-.12,-.12],15:[.13,-.02],16:[-.13,-.02],23:[.05,0],24:[-.05,0],25:[.05,.12],26:[-.05,.12],27:[.05,.24],28:[-.05,.24],29:[.05,.26],30:[-.05,.26],31:[.06,.265],32:[-.06,.265]};
// Image x négatif = côté DROIT du joueur (caméra face à lui, image non miroir).
const ARMS={neutral:{},
 'fh-back':{14:[-.2,-.18,.05],16:[-.3,-.2,-.05]},'fh-through':{14:[.02,-.2,.1],16:[.14,-.24,.2]},
 'bh-back':{14:[.04,-.16,.05],16:[.18,-.12,0]},'bh-through':{14:[-.18,-.2,.1],16:[-.3,-.26,.15]},
 'up-back':{14:[-.14,-.4,0],16:[-.12,-.58,-.05]},'up-through':{14:[-.1,-.42,.1],16:[-.05,-.62,.15]},
 'push-back':{14:[-.14,-.14,-.05],16:[-.17,-.12,-.15]},'push-through':{14:[-.14,-.14,.15],16:[-.17,-.12,.35]}};
const mix=(A,B,k)=>{const o={};for(const i of new Set([...Object.keys(A),...Object.keys(B)])){const a=A[i]??[...BASE[i],0],b=B[i]??[...BASE[i],0];o[i]=a.map((v,j)=>v+((b[j]??0)-v)*k);}return o;};
function pose(){
 const s=sim.s,hy=sim.foot-.26*s,hx=sim.x,img=[],world=[];const arm=sim.armA&&sim.armB?mix(ARMS[sim.armA],ARMS[sim.armB],Math.max(0,Math.min(1,(Date.now()-sim.t0)/sim.dur))):ARMS[sim.arm]||{};
 for(let i=0;i<33;i++){img.push({x:hx,y:hy-.4*s,z:0,visibility:.1});world.push({x:0,y:-.8,z:0});}
 for(const [i,v] of Object.entries(BASE)){const a=arm[i]??[...v,0],j=sim.jitter?(Math.random()-.5)*sim.jitter:0,hidden=(!sim.feet&&+i>=23)||(!sim.wrist&&(+i===15||+i===16));
  img[i]={x:hx+a[0]*s+j,y:hy+a[1]*s+j,z:-(a[2]??0),visibility:hidden?.1:.95};world[i]={x:a[0]*2,y:a[1]*2,z:-(a[2]??0)*2};}
 return {img,world};}
export const FilesetResolver={forVisionTasks:async()=>({})};
export const PoseLandmarker={createFromOptions:async()=>({detectForVideo(){sim.calls++;if(sim.delay){const t=performance.now();while(performance.now()-t<sim.delay);}if(!sim.present)return{landmarks:[],worldLandmarks:[]};const p=pose();return{landmarks:[p.img],worldLandmarks:[p.world]};},close(){}})};
