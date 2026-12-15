import {add,sub,mul,dot,cross,unit,tubeGeometry,athleteWorld,idlePose,drawAthlete} from './athlete3d.js';
import {roomLine,heldBall} from './room-rules.js';
import {windowBounds,strikeWindow} from './strike-window.js';
const I=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],X=[1,0,0],Y=[0,1,0],Z=[0,0,1];
const matMul=(a,b)=>Array.from({length:16},(_,i)=>{const c=i>>2,r=i%4;return [0,1,2,3].reduce((s,k)=>s+a[k*4+r]*b[c*4+k],0);});
export function perspective(fov,aspect,n,f){const s=1/Math.tan(fov/2);return [s/aspect,0,0,0,0,s,0,0,0,0,(f+n)/(n-f),-1,0,0,2*f*n/(n-f),0];}
export function lookAt(eye,target){const z=unit(sub(eye,target)),x=unit(cross(Y,z)),y=cross(z,x);return [x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1];}
export const courtPoint=(x,y,z=0)=>[(y-270)/40,z/40,(480-x)/40];
function sphere(){const positions=[],normals=[],indices=[];const rows=12,cols=20;for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++){const a=i/rows*Math.PI,b=j/cols*2*Math.PI,p=[Math.sin(a)*Math.cos(b),Math.cos(a),Math.sin(a)*Math.sin(b)];positions.push(...p);normals.push(...p);if(i&&j){const k=i*(cols+1)+j;indices.push(k,k-1,k-cols-1,k-1,k-cols-2,k-cols-1);}}return {positions,normals,indices};}
function cube(){const positions=[],normals=[],indices=[];for(const [n,u,v] of [[X,Y,Z],[mul(X,-1),Y,Z],[Y,X,Z],[mul(Y,-1),X,Z],[Z,X,Y],[mul(Z,-1),X,Y]]){const k=positions.length/3;for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]]){positions.push(...add(n,add(mul(u,a),mul(v,b))));normals.push(...n);}indices.push(k,k+1,k+2,k,k+2,k+3);}return {positions,normals,indices};}
const colors=new Map();function rgb(s){if(!colors.has(s))colors.set(s,[1,3,5].map(i=>parseInt(s.slice(i,i+2),16)/255));return colors.get(s);}
export function createCourtRenderer(canvas){
 const gl=canvas.getContext('webgl',{antialias:true,alpha:false});if(!gl)throw Error('WebGL indisponible sur ce navigateur');
 const shader=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;};
 const program=gl.createProgram();
 gl.attachShader(program,shader(gl.VERTEX_SHADER,'attribute vec3 p,n; uniform mat4 vp,model; uniform mat3 normal; varying vec3 vNormal,vPos; void main(){vec4 w=model*vec4(p,1.);vPos=w.xyz;vNormal=normalize(normal*n);gl_Position=vp*w;}'));
 gl.attachShader(program,shader(gl.FRAGMENT_SHADER,'precision mediump float; varying vec3 vNormal,vPos; uniform vec3 color,eye; void main(){vec3 n=normalize(vNormal);vec3 l=normalize(vec3(-.6,.9,.4));float d=max(0.,dot(n,l));float spec=pow(max(0.,dot(n,normalize(l+normalize(eye-vPos)))),24.);vec3 c=color*(.50+.62*d)+vec3(.11)*spec;float fog=smoothstep(27.,55.,distance(vPos,eye));gl_FragColor=vec4(mix(c,vec3(.055,.105,.15),fog),1.);}'));
 gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);
 const loc={};for(const k of ['vp','model','normal','color','eye'])loc[k]=gl.getUniformLocation(program,k);const ap=gl.getAttribLocation(program,'p'),an=gl.getAttribLocation(program,'n');gl.enableVertexAttribArray(ap);gl.enableVertexAttribArray(an);gl.enable(gl.DEPTH_TEST);
 const make=()=>({p:gl.createBuffer(),n:gl.createBuffer(),i:gl.createBuffer(),count:0});
 function upload(m,data,dynamic=false){const usage=dynamic?gl.DYNAMIC_DRAW:gl.STATIC_DRAW;for(const [k,a] of [['p',data.positions],['n',data.normals]]){gl.bindBuffer(gl.ARRAY_BUFFER,m[k]);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(a),usage);}gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,m.i);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(data.indices),usage);m.count=data.indices.length;return m;}
 const ballMesh=upload(make(),sphere()),boxMesh=upload(make(),cube()),dyn=make();
 function draw(m,model,normal,color){gl.uniformMatrix4fv(loc.model,false,model);gl.uniformMatrix3fv(loc.normal,false,normal);gl.uniform3fv(loc.color,rgb(color));gl.bindBuffer(gl.ARRAY_BUFFER,m.p);gl.vertexAttribPointer(ap,3,gl.FLOAT,false,0,0);gl.bindBuffer(gl.ARRAY_BUFFER,m.n);gl.vertexAttribPointer(an,3,gl.FLOAT,false,0,0);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,m.i);gl.drawElements(gl.TRIANGLES,m.count,gl.UNSIGNED_SHORT,0);}
 const ident3=[1,0,0,0,1,0,0,0,1];
 function shape(mesh,p,s,color,axes=[X,Y,Z]){const a=axes.map(unitAxis=>unit(unitAxis));const columns=a.flatMap((v,i)=>[...mul(v,s[i]),0]);draw(mesh,[...columns,...p,1],a.flatMap((v,i)=>mul(v,1/Math.max(.0001,s[i]))),color);}
 const r={ellipsoid:(p,s,c,a)=>shape(ballMesh,p,s,c,a),tube:(p,s,c,n,ref)=>draw(upload(dyn,tubeGeometry(p,s,n,ref),true),I,ident3,c),segment:(a,b,ra,rb,c)=>{const axis=unit(sub(b,a)),u=unit(cross(axis,Math.abs(axis[1])>.9?X:Y)),v=cross(axis,u);shape(ballMesh,mul(add(a,b),.5),[ra,Math.hypot(...sub(b,a))*.5,rb],c,[u,axis,v]);}};
 const box=(p,s,c)=>shape(boxMesh,p,s,c);
 function line(x1,y1,x2,y2,c='#d9e8e4'){const a=courtPoint(x1,y1,.15),b=courtPoint(x2,y2,.15);box(mul(add(a,b),.5),[Math.abs(a[0]-b[0])/2+.024,.012,Math.abs(a[2]-b[2])/2+.024],c);}
 function court(){box([0,-.17,0],[24,.15,26],'#253744');box([0,-.055,0],[7.25,.04,12.5],'#237b83');box([0,-.012,0],[5.375,.012,10.05],'#246b78');for(const y of [55,485])line(80,y,880,y);for(const x of [80,880,280,680,480])line(x,55,x,485);line(280,270,680,270);
  for(const s of [-1,1]){box([s*7.9,.45,0],[.22,.45,13],'#263b4a');for(let i=0;i<4;i++){box([s*(8.4+i*.88),.25+i*.27,0],[.43,.25+i*.27,13],'#344958');for(let j=-11;j<=11;j+=2)box([s*(8.3+i*.88),.58+i*.54,j],[.27,.14,.7],i%2?'#41596a':'#2e4657');}}
  for(const s of [-1,1]){box([0,2.1,s*14],[12,2.1,.16],'#293e4b');for(let j=-9;j<=9;j+=3)box([j,3.8,s*13.8],[.9,.06,.12],'#b4d2d7');}
  // Real mesh net and posts: depth-tested with players and ball.
  for(const s of [-1,1])box([s*5.7,.52,0],[.045,.52,.045],'#b5c3c6');box([0,.94,0],[5.7,.027,.027],'#e8eede');
  for(let i=0;i<=36;i++)box([-5.7+i*11.4/36,.45,0],[.009,.45,.009],'#92afb6');for(let i=1;i<=6;i++)box([0,i*.135,0],[5.7,.008,.009],'#92afb6');
 }
 const strokes=[null,null];let lastState=null,receivedAt=0;
 function render(state,{pose=null,tracking=false,hand='right',guide=true,now=performance.now()}={}){
  if(gl.isContextLost())return;const w=Math.max(1,Math.round(canvas.clientWidth*Math.min(devicePixelRatio||1,1.5))),h=Math.max(1,Math.round(canvas.clientHeight*Math.min(devicePixelRatio||1,1.5)));if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}gl.viewport(0,0,w,h);gl.clearColor(.055,.105,.15,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  const human=state?.aiSlot===0?1:0,side=human===0?1:-1,eye=[0,6.6,side*18.6];gl.uniformMatrix4fv(loc.vp,false,matMul(perspective(.91,w/h,.1,65),lookAt(eye,[0,0,-side*1.6])));gl.uniform3fv(loc.eye,eye);court();if(!state)return;
  if(state!==lastState){lastState=state;receivedAt=now;}
  if(guide&&state.placement==='room'&&tracking){const a=windowBounds(human,state.paddles[human],state),cue=strikeWindow(state,human),c=cue?.status==='in_window'?'#d7f65d':'#62a6a4';line(a.near,a.left,a.near,a.right,c);line(a.far,a.left,a.far,a.right,c);line(a.near,a.left,a.far,a.left,c);line(a.near,a.right,a.far,a.right,c);}
  for(const i of [0,1]){
   if(!state.players[i])continue;const isHuman=i===human,s=i===0?1:-1,anchor=courtPoint(roomLine(state,i),state.paddles[i]);const e=state.strokes?.[i];if(e&&strokes[i]?.at!==e.at)strokes[i]={at:e.at,now};if(!e)strokes[i]=null;
   const source=isHuman&&state.placement==='room'?tracking?pose:null:idlePose(strokes[i]?now-strokes[i].now:Infinity,0,hand);
   if(!source)continue;const world=athleteWorld(source,anchor,s);if(world){r.ellipsoid([anchor[0],.022,anchor[2]],[.44,.009,.27],'#20535b');drawAthlete(r,world,{side:s,hand:isHuman?hand:'right',angle:state.poses?.[i]?.angle??0,shirt:isHuman?'#246bb0':'#b75d3e',skin:isHuman?'#b9825c':'#d9ad88'});}
  }
  if(state.phase==='ready'||state.phase==='playing'){let b=state.phase==='ready'?heldBall(state,state.serve):{...state.ball};if(state.phase==='playing'&&tracking&&state.placement==='room'){const dt=Math.min(.045,Math.max(0,(now-receivedAt)/1000));b.x+=b.vx*dt;b.y+=b.vy*dt;b.z=Math.max(0,(b.z??0)+(b.vz??0)*dt-197.5*dt*dt);}const p=courtPoint(b.x,b.y,Math.max(4,b.z??8));r.ellipsoid([p[0],.027,p[2]],[.12,.01,.12],'#294e49');r.ellipsoid(p,[.10,.10,.10],'#d2f53d');}
 }
 return {render};
}
