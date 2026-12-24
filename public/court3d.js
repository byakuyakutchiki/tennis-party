import {add,sub,mul,dot,cross,unit,tubeGeometry,athleteWorld,compactAthleteWorld,idlePose,drawRacket,racketGeometry} from './athlete3d.js';
import {skinBuffers,skinMatrices,athletePalette,SKIN_BONES} from './athlete-model.js';
import {roomLine,heldBall,roomBase,BASELINE_HALF,SERVICE_HALF,BALL_SIZES} from './room-rules.js';
import {flight,glide} from './ball-physics.js';
import {windowBounds,strikeWindow} from './strike-window.js';
const I=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],X=[1,0,0],Y=[0,1,0],Z=[0,0,1];
// P1.9 impact visible: the ball meets the strings in HIT_IN ms, stays flattened on them DWELL_MS (3 images at 60 Hz), FIBRES felt
// fibres come off for FIBRE_MS, then it rejoins its true path in HIT_OUT ms. P1.9d: DWELL_MS 50 → 70 (4 images at 60 Hz) and the
// racket gives way RECOIL_M along the ball's travel, back in RECOIL_MS. Live match view only (ballAge given, not exact).
const hex=c=>[1,3,5].map(k=>parseInt(c.slice(k,k+2),16)),mix=(a,b,t)=>'#'+hex(a).map((v,k)=>Math.round(v+(hex(b)[k]-v)*t).toString(16).padStart(2,'0')).join('');
const HIT_IN=70,DWELL_MS=70,HIT_OUT=150,FIBRE_MS=160,FIBRES=6,RECOIL_MS=120,RECOIL_M=.03,ease=x=>{const t=Math.min(1,Math.max(0,x));return t*t*(3-2*t);};
const matMul=(a,b)=>Array.from({length:16},(_,i)=>{const c=i>>2,r=i%4;return [0,1,2,3].reduce((s,k)=>s+a[k*4+r]*b[c*4+k],0);});
export function perspective(fov,aspect,n,f){const s=1/Math.tan(fov/2);return [s/aspect,0,0,0,0,s,0,0,0,0,(f+n)/(n-f),-1,0,0,2*f*n/(n-f),0];}
export function lookAt(eye,target){const z=unit(sub(eye,target)),x=unit(cross(Y,z)),y=cross(z,x);return [x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1];}
export const courtPoint=(x,y,z=0)=>[(y-270)/40,z/40,(480-x)/40];
// Follow depth with a consistent shoulder/back view; partial lateral follow
// keeps actual left/right motion apparent against the fixed court markings.
// P1.6a: the framing is anchored on the player's DEFAULT position (1 m behind the real baseline), so the
// player is framed exactly as before; only the court in front of him is longer.
const HOME=(480-roomBase(0))/40,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const vec3=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
const validView=v=>!!v&&vec3(v.eye)&&vec3(v.target)&&Number.isFinite(v.fov)&&v.fov>0&&v.fov<Math.PI&&Array.isArray(v.vp)&&v.vp.length===16&&v.vp.every(Number.isFinite);
const validRacket=o=>{try{return !!o&&vec3(o.shaft)&&vec3(o.normal)&&Math.hypot(...o.shaft)>1e-6&&Math.hypot(...o.normal)>1e-6&&Math.hypot(...cross(o.shaft,o.normal))>1e-6;}catch{return false;}};
const frameView=(eye,target,fov,aspect)=>({eye,target,fov,vp:matMul(perspective(fov,aspect,.1,65),lookAt(eye,target))});
const viewFov=(aspect,base,cap=1.12)=>aspect<1.2?Math.min(cap,base*1.2/aspect):base;
export function roomView(anchor,side,aspect){
 if(!vec3(anchor)||![1,-1].includes(side)||!Number.isFinite(aspect)||aspect<=0)return null;
 const cameraX=anchor[0]*.56,depthAnchor=side*HOME+(anchor[2]-side*HOME)*.68,eye=[cameraX,3.05,depthAnchor+side*6.35];
 const target=[cameraX,.10,depthAnchor-side*5];
 return frameView(eye,target,viewFov(aspect,.78,1.05),aspect);
}
// Optional racket-centred immersion. The camera follows a BOUNDED head position, never the phone's roll or normal:
// world-up stays vertical, a fast swing cannot flip the court, and an outlier cannot send the camera across the court.
export function racketView(anchor,side,aspect,geo){
 const head=geo?.head;
 if(!vec3(anchor)||!vec3(head)||![1,-1].includes(side)||!Number.isFinite(aspect)||aspect<=0)return null;
 const focus=[anchor[0]+clamp(head[0]-anchor[0],-1.25,1.25),clamp(head[1],.45,2.5),anchor[2]+clamp(head[2]-anchor[2],-1.8,1.2)];
 const eye=[anchor[0]+(focus[0]-anchor[0])*.72+side*.72,clamp(focus[1]+.48,1.55,2.65),focus[2]+side*1.35];
 const target=[anchor[0]+(focus[0]-anchor[0])*.35,clamp(focus[1]*.65,.55,1.5),focus[2]-side*4.8];
 const view=frameView(eye,target,viewFov(aspect,.86),aspect);return validView(view)?view:null;
}
export function projectPoint(p,vp){
 const q=[...p,1],v=[0,1,2,3].map(r=>q.reduce((n,x,c)=>n+x*vp[c*4+r],0));if(v[3]<=0)return null;
 return {x:.5+v[0]/v[3]*.5,y:.5-v[1]/v[3]*.5,depth:v[2]/v[3]};
}
function sphere(){const positions=[],normals=[],indices=[];const rows=12,cols=20;for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++){const a=i/rows*Math.PI,b=j/cols*2*Math.PI,p=[Math.sin(a)*Math.cos(b),Math.cos(a),Math.sin(a)*Math.sin(b)];positions.push(...p);normals.push(...p);if(i&&j){const k=i*(cols+1)+j;indices.push(k,k-1,k-cols-1,k-1,k-cols-2,k-cols-1);}}return {positions,normals,indices};}
function cube(){const positions=[],normals=[],indices=[];for(const [n,u,v] of [[X,Y,Z],[mul(X,-1),Y,Z],[Y,X,Z],[mul(Y,-1),X,Z],[Z,X,Y],[mul(Z,-1),X,Y]]){const k=positions.length/3;for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]]){positions.push(...add(n,add(mul(u,a),mul(v,b))));normals.push(...n);}indices.push(k,k+1,k+2,k,k+2,k+3);}return {positions,normals,indices};}
const colors=new Map();function rgb(s){if(!colors.has(s))colors.set(s,[1,3,5].map(i=>parseInt(s.slice(i,i+2),16)/255));return colors.get(s);}
// Only the opponent AI may use a prepared pose. The player on the 3D court
// never stands in for missing webcam data, including before room mode starts.
export function courtPlayerDisplay(state,i,{pose=null,tracking=false,hand='right',poseMode='skeleton',strokeAge=Infinity}={}){
 const human=state?.aiSlot===0?1:0,isHuman=i===human;
 if(state?.placement!=='room'||!state.players?.[i])return null;
 const source=isHuman?(tracking?pose:null):i===state.aiSlot?idlePose(strokeAge,0,'right'):null;
 if(!source)return null;
 return {source,hand:isHuman?hand:'right',skin:!isHuman||poseMode!=='skeleton',racket:true,diagnostic:isHuman&&tracking};
}
export function createCourtRenderer(canvas){
 const gl=canvas.getContext('webgl',{antialias:true,alpha:false});if(!gl)throw Error('WebGL indisponible sur ce navigateur');
 const shader=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;};
 const program=gl.createProgram();
 gl.attachShader(program,shader(gl.VERTEX_SHADER,'attribute vec3 p,n; uniform mat4 vp,model; uniform mat3 normal; varying vec3 vNormal,vPos; void main(){vec4 w=model*vec4(p,1.);vPos=w.xyz;vNormal=normalize(normal*n);gl_Position=vp*w;}'));
 const frag='precision mediump float; varying vec3 vNormal,vPos; uniform vec3 color,eye; void main(){vec3 n=normalize(vNormal);vec3 l=normalize(vec3(-.6,.9,.4)),l2=normalize(vec3(.6,.65,-.65));float d=max(0.,dot(n,l));float rim=max(0.,dot(n,l2));float spec=pow(max(0.,dot(n,normalize(l+normalize(eye-vPos)))),28.);vec3 c=color*(.47+.54*d+.20*rim)+vec3(.055)*spec;float fog=smoothstep(27.,55.,distance(vPos,eye));gl_FragColor=vec4(mix(c,vec3(.055,.105,.15),fog),1.);}';
 gl.attachShader(program,shader(gl.FRAGMENT_SHADER,frag));
 gl.bindAttribLocation(program,0,'p');gl.bindAttribLocation(program,1,'n');
 gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);
 const loc={};for(const k of ['vp','model','normal','color','eye'])loc[k]=gl.getUniformLocation(program,k);const ap=gl.getAttribLocation(program,'p'),an=gl.getAttribLocation(program,'n');gl.enableVertexAttribArray(ap);gl.enableVertexAttribArray(an);gl.enable(gl.DEPTH_TEST);
 const make=()=>({p:gl.createBuffer(),n:gl.createBuffer(),i:gl.createBuffer(),count:0});
 function upload(m,data,dynamic=false){const usage=dynamic?gl.DYNAMIC_DRAW:gl.STATIC_DRAW;for(const [k,a] of [['p',data.positions],['n',data.normals]]){gl.bindBuffer(gl.ARRAY_BUFFER,m[k]);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(a),usage);}gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,m.i);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(data.indices),usage);m.count=data.indices.length;return m;}
 const ballMesh=upload(make(),sphere()),boxMesh=upload(make(),cube()),dyn=make();
 function draw(m,model,normal,color){gl.uniformMatrix4fv(loc.model,false,model);gl.uniformMatrix3fv(loc.normal,false,normal);gl.uniform3fv(loc.color,rgb(color));gl.bindBuffer(gl.ARRAY_BUFFER,m.p);gl.vertexAttribPointer(ap,3,gl.FLOAT,false,0,0);gl.bindBuffer(gl.ARRAY_BUFFER,m.n);gl.vertexAttribPointer(an,3,gl.FLOAT,false,0,0);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,m.i);gl.drawElements(gl.TRIANGLES,m.count,gl.UNSIGNED_SHORT,0);}
 // The original authored skin is uploaded ONCE. Vertex skinning runs on GPU;
 // the main thread sends only the measured bone transforms, never 11k vertices.
 const skinProgram=gl.createProgram(),num=SKIN_BONES.length;
 const skinVert='attribute vec3 p,n,center,weights; uniform mat4 vp,bones['+num+']; uniform mat3 rots['+num+']; varying vec3 vNormal,vPos; void main(){int a=int(weights.x+.5),b=int(weights.y+.5);float t=weights.z;vec3 c=mix((bones[a]*vec4(center,1.)).xyz,(bones[b]*vec4(center,1.)).xyz,t);vec3 delta=p-center;vec3 d=mix(rots[a]*delta,rots[b]*delta,t);if(t>0.&&t<1.&&length(d)>0.000001)d*=length(delta)/length(d);vPos=c+d;vNormal=normalize(mix(rots[a]*n,rots[b]*n,t));gl_Position=vp*vec4(vPos,1.);}';
 gl.attachShader(skinProgram,shader(gl.VERTEX_SHADER,skinVert));gl.attachShader(skinProgram,shader(gl.FRAGMENT_SHADER,frag));
 for(const [i,n] of ['p','n','center','weights'].entries())gl.bindAttribLocation(skinProgram,i,n);
 gl.linkProgram(skinProgram);if(!gl.getProgramParameter(skinProgram,gl.LINK_STATUS))throw Error('Skinning GPU : '+gl.getProgramInfoLog(skinProgram));
 const sl={};for(const k of ['vp','color','eye','bones[0]','rots[0]'])sl[k]=gl.getUniformLocation(skinProgram,k);
 const skinMeshes=skinBuffers().map(part=>{
  const m=upload(make(),part);for(const k of ['centers','weights']){const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(part[k]),gl.STATIC_DRAW);m[k]=b;}
  return {...m,name:part.name,needed:part.needed};
 });
 function renderSkin(world,style,vp,eye){
  const skin=skinMatrices(world);if(!skin)return;const palette=athletePalette(style);
  gl.useProgram(skinProgram);gl.uniformMatrix4fv(sl.vp,false,vp);gl.uniform3fv(sl.eye,eye);
  gl.uniformMatrix4fv(sl['bones[0]'],false,new Float32Array(skin.matrices));gl.uniformMatrix3fv(sl['rots[0]'],false,new Float32Array(skin.rotations));
  gl.enableVertexAttribArray(2);gl.enableVertexAttribArray(3);
  for(const m of skinMeshes){if(!m.needed.every(k=>skin.available.has(k)))continue;
   gl.uniform3fv(sl.color,rgb(palette[m.name]));
   for(const [i,b] of [m.p,m.n,m.centers,m.weights].entries()){gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.vertexAttribPointer(i,3,gl.FLOAT,false,0,0);}
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,m.i);gl.drawElements(gl.TRIANGLES,m.count,gl.UNSIGNED_SHORT,0);
  }
  gl.disableVertexAttribArray(2);gl.disableVertexAttribArray(3);gl.useProgram(program);
 }
 const ident3=[1,0,0,0,1,0,0,0,1];
 function shape(mesh,p,s,color,axes=[X,Y,Z]){const a=axes.map(unitAxis=>unit(unitAxis));const columns=a.flatMap((v,i)=>[...mul(v,s[i]),0]);draw(mesh,[...columns,...p,1],a.flatMap((v,i)=>mul(v,1/Math.max(.0001,s[i]))),color);}
 const r={ellipsoid:(p,s,c,a)=>shape(ballMesh,p,s,c,a),tube:(p,s,c,n,ref)=>draw(upload(dyn,tubeGeometry(p,s,n,ref),true),I,ident3,c),segment:(a,b,ra,rb,c)=>{const axis=unit(sub(b,a)),u=unit(cross(axis,Math.abs(axis[1])>.9?X:Y)),v=cross(axis,u);shape(ballMesh,mul(add(a,b),.5),[ra,Math.hypot(...sub(b,a))*.5,rb],c,[u,axis,v]);}};
 const box=(p,s,c)=>shape(boxMesh,p,s,c);
 function line(x1,y1,x2,y2,c='#d9e8e4'){const a=courtPoint(x1,y1,.15),b=courtPoint(x2,y2,.15);box(mul(add(a,b),.5),[Math.abs(a[0]-b[0])/2+.024,.012,Math.abs(a[2]-b[2])/2+.024],c);}
 // P1.6a: real length (23.77 m), baselines at 480 ∓ 475, service lines at 480 ∓ 256; run-off and stands follow.
 const B0=480-BASELINE_HALF,B1=480+BASELINE_HALF,S0=480-SERVICE_HALF,S1=480+SERVICE_HALF,L=BASELINE_HALF/40,W=L+6;
 function court(side){box([0,-.31,0],[24,.15,W+4],'#263744');box([0,-.095,0],[7.25,.05,L+5.5],'#1b666b');box([0,-.012,0],[5.375,.012,L+.4],'#297886');for(const y of [55,485])line(B0,y,B1,y);for(const x of [B0,B1,S0,S1,480])line(x,55,x,485);line(S0,270,S1,270);
  for(const s of [-1,1]){box([s*7.9,.45,0],[.22,.45,W],'#263b4a');for(let i=0;i<4;i++){box([s*(8.4+i*.88),.25+i*.27,0],[.43,.25+i*.27,W],'#344958');for(let j=-15;j<=15;j+=2)box([s*(8.3+i*.88),.58+i*.54,j],[.27,.14,.7],i%2?'#41596a':'#2e4657');}}
  for(const s of [-side]){box([0,2.1,s*(W+1)],[12,2.1,.16],'#233745');box([0,.52,s*(W+.78)],[12,.52,.06],'#182e3c');box([0,1.08,s*(W+.7)],[12,.035,.03],'#6c9c9b');for(let j=-9;j<=9;j+=3){box([j,2.7,s*(W+.65)],[.97,.65,.035],'#2d4a59');box([j,3.57,s*(W+.72)],[.95,.055,.09],'#c4e0e1');}}
  // Real mesh net and posts: depth-tested with players and ball.
  for(const s of [-1,1])box([s*5.7,.52,0],[.045,.52,.045],'#b5c3c6');box([0,.94,0],[5.7,.027,.027],'#e8eede');
  for(let i=0;i<=36;i++)box([-5.7+i*11.4/36,.45,0],[.009,.45,.009],'#92afb6');for(let i=1;i<=6;i++)box([0,i*.135,0],[5.7,.008,.009],'#92afb6');
 }
 const strokes=[null,null];let lastState=null,receivedAt=0,lastDraw=null,hitSeq,hitFx=null,prevBall=null,impacts={drawn:0,missed:0},cameraPrev=null,cameraAt=-Infinity,cameraKey=null,cameraLast=null;
 function presentCamera(desired,aspect,now,key){
  // Display-only 90 ms smoothing. A bad clock/state or another player resets instead of interpolating across the court.
  const time=Number.isFinite(now)?now:null,reset=cameraKey!==key||!validView(cameraPrev)||time===null||!Number.isFinite(cameraAt)||time<cameraAt||time-cameraAt>250;
  if(reset)cameraPrev=desired;
  else{const t=1-Math.exp(-Math.max(0,time-cameraAt)/90),mixVec=(v,w)=>v.map((x,k)=>x+(w[k]-x)*t);
   cameraPrev=frameView(mixVec(cameraPrev.eye,desired.eye),mixVec(cameraPrev.target,desired.target),cameraPrev.fov+(desired.fov-cameraPrev.fov)*t,aspect);}
  if(!validView(cameraPrev))cameraPrev=desired;
  cameraKey=key;cameraAt=time??-Infinity;return cameraPrev;
 }
 // exact (P1.6.4): the state is already AT the instant to show (delayed common view) — no extrapolation at all.
// lastDraw: the human racket and the ball exactly as handed to drawRacket / the sphere (read back to check an impact).
 function render(state,{pose=null,tracking=false,hand='right',guide=true,poseMode='skeleton',compact=false,racket=null,racketTrusted=true,viewMode='court',now=performance.now(),ballRadius=BALL_SIZES.visible,exact=false,ballAge=null}={}){lastDraw={racket:null,ball:null};const live=Number.isFinite(ballAge)&&!exact;
  // A malformed phone sample falls back to the historical forearm racket; it must never poison WebGL matrices or stop tracking.
  racket=validRacket(racket)?racket:null;
  if(gl.isContextLost())return;
  const dpr=Number.isFinite(globalThis.devicePixelRatio)&&globalThis.devicePixelRatio>0?Math.min(globalThis.devicePixelRatio,1.5):1;
  const size=(value,fallback)=>Number.isFinite(value)&&value>0?Math.max(1,Math.round(value*dpr)):fallback,w=size(canvas.clientWidth,960),h=size(canvas.clientHeight,540);
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}gl.viewport(0,0,w,h);gl.clearColor(.055,.105,.15,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  const human=state?.aiSlot===0?1:0,side=human===0?1:-1,anchor=courtPoint(state?roomLine(state,human):100,state?.paddles?.[human]??270),aspect=w/h;
  let baseView=roomView(anchor,side,aspect);if(!validView(baseView))baseView=roomView([0,0,side*HOME],side,aspect);
  let desired=baseView,cameraMode='court',cameraReason='';
  if(viewMode==='racket'){
   cameraReason=!state||state.placement!=='room'?'partie':!tracking||!pose?'corps':!racket||!racketTrusted?'orientation':'';
   if(!cameraReason)try{const world=(compact?compactAthleteWorld:athleteWorld)(pose,anchor,side),j=hand==='left'?15:16;
    if(!vec3(world?.[j])||!vec3(world[j-2]))cameraReason='poignet';
    else{const geo=racketGeometry(world[j],world[j-2],side,state.poses?.[human]?.angle??0,racket),candidate=racketView(anchor,side,aspect,geo);
     if(candidate){desired=candidate;cameraMode='racket';}else cameraReason='données';}}
   catch{cameraReason='données';}
  }
  if(!validView(desired)){desired=baseView;cameraMode='court';if(viewMode==='racket')cameraReason='données';}
  const {eye,target,fov,vp}=presentCamera(desired,aspect,now,side);cameraLast={requested:viewMode==='racket'?'racket':'court',mode:cameraMode,reason:cameraReason,eye,target,fov,vp};
  gl.useProgram(program);gl.uniformMatrix4fv(loc.vp,false,vp);gl.uniform3fv(loc.eye,eye);court(side);if(!state)return null;
  let diagnostic=null;
  if(state!==lastState){lastState=state;receivedAt=now;}
  if(guide&&state.placement==='room'&&tracking){const a=windowBounds(human,state.paddles[human],state),cue=strikeWindow(state,human),c=cue?.status==='in_window'?'#d7f65d':'#62a6a4';line(a.near,a.left,a.near,a.right,c);line(a.far,a.left,a.far,a.right,c);line(a.near,a.left,a.far,a.left,c);line(a.near,a.right,a.far,a.right,c);}
  for(const i of [0,1]){
   if(!state.players[i])continue;const isHuman=i===human,s=i===0?1:-1,anchor=courtPoint(roomLine(state,i),state.paddles[i]);const e=state.strokes?.[i];if(e&&strokes[i]?.at!==e.at)strokes[i]={at:e.at,now};if(!e)strokes[i]=null;
   const player=courtPlayerDisplay(state,i,{pose,tracking,hand,poseMode,strokeAge:strokes[i]?now-strokes[i].now:Infinity});
   if(!player)continue;const world=(isHuman&&compact?compactAthleteWorld:athleteWorld)(player.source,anchor,s);if(world){
    r.ellipsoid([anchor[0],.022,anchor[2]],[.44,.009,.27],'#20535b');
    const style={shirt:isHuman?'#17647b':'#b75d3e',skin:isHuman?'#a77555':'#d9ad88'};
    if(player.skin&&!(isHuman&&compact))renderSkin(world,style,vp,eye);
    const j=player.hand==='left'?15:16;
    if(player.racket&&world[j]&&world[j-2]){let wr=world[j],el=world[j-2];
     // P1.9d: the racket gives way under the ball (a few cm along its travel) and comes back — the ball's weight on the strings.
     if(isHuman&&live&&hitFx?.n){const a=now-hitFx.t0-HIT_IN;if(a>=0&&a<RECOIL_MS){const o=mul(hitFx.n,RECOIL_M*Math.sin(Math.PI*a/RECOIL_MS));wr=add(wr,o);el=add(el,o);}}
     drawRacket(r,wr,el,s,state.poses?.[i]?.angle??0,style.skin,false,isHuman?racket:null);if(isHuman)lastDraw.racket={wrist:wr,elbow:el,side:s,angle:state.poses?.[i]?.angle??0,orient:racket};}
    if(player.diagnostic)diagnostic=Object.fromEntries(Object.entries(world).map(([k,p])=>[k,projectPoint(p,vp)]));
   }
  }
  if(state.phase==='ready'||state.phase==='playing'){let b=state.phase==='ready'?heldBall(state,state.serve):{...state.ball};if(!exact&&state.phase==='playing'&&tracking&&state.placement==='room'){
   // P1.8: with the state's age on the SERVER clock (ballAge, ms), the ball is drawn where it is now — across a whole tick
   // interval (states every ~47 ms on Windows), net and ground respected — instead of from its arrival, capped at 45 ms.
   if(Number.isFinite(ballAge)){const f=glide(b,Math.min(.1,Math.max(0,ballAge/1000)));b.x=f.x;b.y=f.y;b.z=f.z;}
   else{const dt=Math.min(.045,Math.max(0,(now-receivedAt)/1000));const f=flight({x:b.x,y:b.y,z:b.z??0,vx:b.vx,vy:b.vy,vz:b.vz??0},dt);b.x=f.x;b.y=f.y;b.z=Math.max(0,f.z);}}// A1: the exact (« Contact tamis ») frame draws the TRUE centre — no floor that would hide a ball under the ground.
  const R=ballRadius;let p=courtPoint(b.x,b.y,exact&&state.phase==='playing'&&Number.isFinite(b.z)?b.z:Math.max(R*40,b.z??8)),hit=null,squash=null;
   // P1.9 impact visible (match, Ludovic 20/12) — réaliste, pas de dessin animé. When the server accepts the human's stroke,
   // the drawn ball goes on along its incoming flight into the centre of the DRAWN strings (HIT_IN), stays on them flattened
   // against the string bed (DWELL_MS, like a broadcast frame of the contact) while a few felt fibres come off, then leaves
   // from the strings and rejoins its true path (HIT_OUT). Drawing only: the server, its engine and the judge never see it.
   const hs=state.strokes?.[human],rk=lastDraw.racket,geo=rk?racketGeometry(rk.wrist,rk.elbow,rk.side,rk.angle,rk.orient):null;
   if(hitSeq===undefined)hitSeq=hs?.seq??null;
   else if(hs&&hs.seq!==hitSeq){hitSeq=hs.seq;hitFx=!exact&&geo&&prevBall&&['serve','return'].includes(hs.kind)?{t0:now,from:prevBall.p,v:prevBall.v,n:unit(prevBall.v,mul(geo.v,-1)),offset:null,shown:false}:null;}
   const pTrue=p;
   if(hitFx){const age=now-hitFx.t0;
    // 0160-G §4b: an impact is counted DRAWN only on a frame that really puts the ball on the strings; an effect that ends
    // without such a frame is counted MISSED.
    if(exact||!geo||age<0||age>HIT_IN+DWELL_MS+HIT_OUT){if(!hitFx.shown)impacts.missed++;hitFx=null;}
    else if(age<HIT_IN){const q=add(hitFx.from,mul(hitFx.v,age/1000));p=add(q,mul(sub(geo.head,q),ease(age/HIT_IN)));hit='in';}
    else if(age<HIT_IN+DWELL_MS){p=geo.head;squash=geo;hit=hitFx.shown?'dwell':'contact';if(!hitFx.shown){hitFx.shown=true;impacts.drawn++;}}
    else{const first=!hitFx.offset;if(first)hitFx.offset=sub(geo.head,p);p=add(p,mul(hitFx.offset,first?1:1-ease((age-HIT_IN-DWELL_MS)/HIT_OUT)));hit='out';
     // no frame fell in the dwell (heavy load): this first frame after it still draws the ball ON the strings — that is the contact.
     if(!hitFx.shown&&first){hitFx.shown=true;impacts.drawn++;hit='contact';}}
    const fa=age-HIT_IN;if(hitFx&&fa>=0&&fa<FIBRE_MS&&geo){const k=fa/FIBRE_MS;// felt fibres: small, pale, few, slowing down and vanishing
     for(let j=0;j<FIBRES;j++){const a=j/FIBRES*2*Math.PI+.7,d=add(mul(geo.u,Math.cos(a)),add(mul(geo.axis,Math.sin(a)),mul(geo.v,.6))),rad=.012*(1-k);
      r.ellipsoid(add(geo.head,mul(d,.05+.22*Math.sqrt(k))),[rad,rad,rad],'#e6ebcf');}}}
   if(!hitFx)prevBall={p:pTrue,v:state.phase==='playing'?[(b.vy??0)/40,(b.vz??0)/40,-(b.vx??0)/40]:[0,0,0]};
   // P1.9d (live match view only): the shadow tells the height — tight and dark on the ground, wider and paler up to 3 m; the ball
   // flattens a little against the court at a bounce; a fast ball is drawn slightly drawn out along its travel (camera motion blur).
   let shape=squash?'strings':null,stretch=1;
   if(live){const h=Math.max(0,p[1]-R),f=Math.min(1,h/3),sr=R*1.2*(1+.9*f);r.ellipsoid([p[0],.027,p[2]],[sr,.01,sr],mix('#1f4f57','#297886',.65*f));lastDraw.shadow={radius:sr,height:h};}
   else r.ellipsoid([p[0],.027,p[2]],[R*1.2,.01,R*1.2],'#294e49');
   if(squash)r.ellipsoid(p,[R*1.22,R*1.22,R*.62],'#d2f53d',[squash.u,squash.axis,squash.v]);
   else if(live&&state.phase==='playing'&&!hit&&p[1]<=R*1.02){shape='ground';r.ellipsoid([p[0],R*.8,p[2]],[R*1.15,R*.8,R*1.15],'#d2f53d');}
   else if(live&&state.phase==='playing'&&!hit){const v=[(b.vy??0)/40,(b.vz??0)/40,-(b.vx??0)/40];stretch=1+Math.min(.5,Math.hypot(...v)*.03);
    if(stretch>1.02){const d=unit(v),u=unit(cross(d,[0,1,0]),[1,0,0]);shape='stretch';r.ellipsoid(p,[R,R,R*stretch],'#d2f53d',[u,cross(u,d),d]);}else{stretch=1;r.ellipsoid(p,[R,R,R],'#d2f53d');}}
   else r.ellipsoid(p,[R,R,R],'#d2f53d');lastDraw.ball={p,radius:R,...(hit?{hit}:{}),...(shape?{shape,stretch}:{})};}
  return diagnostic;
 }
 return {render,lastDraw:()=>lastDraw,camera:()=>cameraLast,impacts:()=>({...impacts})};
}
