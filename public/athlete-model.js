// Original Tennis Party athlete, a rest-pose surface with explicit skin weights.
// All vertices are authored in metres; the live joints drive the deformation.
// No third-party artwork, animation, texture or anthropometric identity.
import {GARMENTS} from './athlete-garments.js';
import {add,sub,mul,dot,cross,unit,len,lerp,mid} from './athlete3d.js';
const X=[1,0,0],Y=[0,1,0],Z=[0,0,1],F=[0,0,-1];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
export const REST={11:[-.22,1.37,0],12:[.22,1.37,0],23:[-.144,.89,0],24:[.144,.89,0],13:[-.405,1.11,0],14:[.405,1.11,0],15:[-.553,.858,-.038],16:[.553,.858,-.038],25:[-.169,.485,-.014],26:[.169,.485,-.014],27:[-.185,.085,.014],28:[.185,.085,.014]};
const hips=mid(REST[23],REST[24]),shoulders=mid(REST[11],REST[12]);
const restBones={torso:[hips,shoulders],head:[shoulders,add(shoulders,[0,.28,0])]};
for(const [a,b,c] of [[11,13,15],[12,14,16],[23,25,27],[24,26,28]]){
 restBones['b'+b]=[REST[a],REST[b]];restBones['b'+c]=[REST[b],REST[c]];
 restBones['end'+c]=[REST[c],add(REST[c],unit(sub(REST[c],REST[b])))];
}
const weights=(bone,other,t=0)=>other?[[bone,1-t],[other,t]]:[[bone,1]];
const parts=[];
function profile(name,rows,{sides=24,ref=X,cap=true}={}){
 const positions=[],centers=[],normals=[],indices=[],influences=[],needed=new Set();
 let prev=ref;
 for(let i=0;i<rows.length;i++){
  const {p,rx,rz=rx,w,shape}=rows[i],axis=unit(sub(rows[Math.min(i+1,rows.length-1)].p,rows[Math.max(0,i-1)].p)),u=unit(sub(prev,mul(axis,dot(prev,axis))),unit(cross(axis,Math.abs(axis[2])<.9?Z:X))),v=unit(cross(axis,u));prev=u;
  for(let j=0;j<sides;j++){
   const a=j*2*Math.PI/sides,c=Math.cos(a),s=Math.sin(a),q=shape?.(c,s)??[1,1];
   const offset=add(mul(u,c*rx*q[0]),mul(v,s*rz*q[1]));
   positions.push(add(p,offset));centers.push(p);normals.push(unit(add(mul(u,c/Math.max(.0001,rx)),mul(v,s/Math.max(.0001,rz)))));influences.push(w);for(const [b] of w)needed.add(b);
  }
  if(i)for(let j=0;j<sides;j++){const a=(i-1)*sides+j,b=(i-1)*sides+(j+1)%sides,c=i*sides+j,d=i*sides+(j+1)%sides;indices.push(a,b,c,b,d,c);}
 }
 if(cap){for(const i of [0,rows.length-1]){const k=positions.length,w=rows[i].w;positions.push(rows[i].p);centers.push(rows[i].p);normals.push(unit(sub(rows[i].p,rows[i===0?1:i-1].p)));influences.push(w);for(let j=0;j<sides;j++)indices.push(k,i*sides+j,i*sides+(j+1)%sides);}}
 const part={name,positions,centers,normals,influences,indices,needed:[...needed]};parts.push(part);return part;
}
const row=(p,rx,rz,w,shape)=>({p,rx,rz,w,shape});
const tor=weights('torso'),head=weights('head');
function torso(name,rs){return profile(name,rs.map(([y,rx,rz,z=0])=>row([0,y,z],rx,rz,tor)),{sides:40});}
function ellipsoid(name,p,r,w,axes=[X,Y,Z],sides=20,rows=12){
 const rs=[];for(let i=0;i<=rows;i++){const a=Math.PI*i/rows;const center=add(p,mul(axes[1],-Math.cos(a)*r[1])),s=Math.max(.001,Math.sin(a));rs.push(row(center,r[0]*s,r[2]*s,w));}
 return profile(name,rs,{sides,ref:axes[0]});
}
// Sculpted jersey: pelvis, taper at waist, rib cage, shoulder girdle and collar.
torso('shorts',[[.748,.095,.075],[.782,.181,.113],[.82,.23,.123],[.87,.227,.128],[.91,.198,.121],[.94,.173,.108]]);
torso('shirt',[[.904,.177,.114],[.93,.184,.119],[.975,.178,.111],[1.015,.170,.107],[1.045,.168,.105],[1.09,.178,.110],[1.12,.185,.117],[1.20,.212,.133],[1.28,.234,.13],[1.34,.237,.108],[1.375,.219,.091],[1.398,.169,.075],[1.418,.077,.054]]);
torso('hem',[[.906,.178,.115],[.922,.184,.119],[.932,.185,.120]]);
torso('collar',[[1.398,.083,.061],[1.416,.081,.057],[1.431,.073,.052]]);
// Neck, modeled jaw, temples and crown. The head isn't a ball on a stick.
profile('skin',[[1.377,.075,.061,0],[1.424,.063,.056,0],[1.465,.058,.055,-.008],[1.48,.073,.063,-.012]].map(([y,rx,rz,z])=>row([0,y,z],rx,rz,head)),{sides:28});
profile('skin',[[1.455,.041,.046,-.032],[1.48,.065,.069,-.021],[1.52,.083,.083,-.012],[1.56,.092,.096,-.003],[1.60,.096,.102,0],[1.638,.092,.103,.005],[1.675,.079,.087,.013],[1.708,.054,.062,.015],[1.726,.008,.015,.013]].map(([y,rx,rz,z])=>row([0,y,z],rx,rz,head,(c,s)=>[1,s<0?1:.98])),{sides:40});
profile('hair',[[1.605,.094,.103,.011],[1.635,.098,.107,.008],[1.668,.091,.102,.008],[1.699,.074,.084,.013],[1.725,.044,.055,.013],[1.737,.007,.012,.014]].map(([y,rx,rz,z])=>row([0,y,z],rx,rz,head)),{sides:36});
// Ears, eyes, brows and nose are modeled in the original head coordinates.
for(const s of [-1,1]){
 ellipsoid('skin',[s*.096,1.565,.002],[.019,.034,.022],head);
 ellipsoid('ear',[s*.105,1.566,-.004],[.009,.022,.012],head);
 ellipsoid('eye',[s*.036,1.59,-.094],[.024,.009,.009],head);
 ellipsoid('iris',[s*.036,1.59,-.103],[.009,.008,.004],head);
 ellipsoid('hair',[s*.036,1.607,-.094],[.026,.006,.007],head);
}
ellipsoid('skin',[0,1.569,-.105],[.019,.033,.026],head);
ellipsoid('lip',[0,1.518,-.087],[.026,.005,.006],head);
function limbRows(a,b,c,spec){
 const p=REST[a],q=REST[b],r=REST[c],upper='b'+b,lower='b'+c;
 return spec.map(([half,t,rx,rz])=>{
  const center=half===0?lerp(p,q,t):lerp(q,r,t);
  const k=half===0?smooth((t-.72)/.28)*.5:.5+.5*smooth(t/.28);
  return row(center,rx,rz,weights(upper,lower,k));
 });
}
for(const [a,b,c] of [[11,13,15],[12,14,16]]){
 // Upper arm is enveloped by the shirt sleeve; the whole bare arm is ONE mesh
 // with skin weights blended across the actual elbow, no separate joint ball.
 const upper=REST[a],elbow=REST[b],wr=REST[c],u='b'+b,l='b'+c,handbone='end'+c;
 profile('shirt',limbRows(a,b,c,[[0,-.34,.009,.011],[0,-.22,.041,.045],[0,-.1,.063,.071],[0,0,.085,.088],[0,.16,.092,.090],[0,.32,.091,.088],[0,.46,.088,.084]]),{sides:26,ref:Z});
 profile('sleeveTrim',limbRows(a,b,c,[[0,.40,.093,.088],[0,.445,.091,.086],[0,.47,.088,.084]]),{sides:26,ref:Z});
 profile('skin',limbRows(a,b,c,[[0,.38,.081,.076],[0,.51,.085,.078],[0,.66,.077,.071],[0,.82,.063,.060],[0,.96,.057,.055],[0,1,.057,.054],[1,.09,.063,.057],[1,.24,.069,.061],[1,.40,.061,.055],[1,.63,.050,.044],[1,.87,.039,.033],[1,1,.034,.029]]),{sides:28,ref:Z});
 profile('wristband',limbRows(a,b,c,[[1,.77,.044,.039],[1,.86,.043,.037],[1,.92,.039,.034]]),{sides:24,ref:Z});
 const d=unit(sub(wr,elbow)),w=weights(handbone),uaxis=unit(cross(d,Z),X),v=unit(cross(uaxis,d),Z);
 // Palm is flattened with tapered knuckles; fingers and thumb curled around grip.
 const pp=(t)=>add(wr,mul(d,t));
 profile('skin',[[0,.033,.029],[.03,.044,.028],[.067,.046,.026],[.093,.040,.024],[.111,.028,.021],[.119,.010,.011]].map(([t,rx,rz])=>row(pp(t),rx,rz,w)),{sides:22,ref:uaxis});
 for(let j=0;j<4;j++){const p=add(pp(.075),add(mul(uaxis,(j-1.5)*.021),mul(v,-.017)));ellipsoid('skin',p,[.011,.036,.014],w,[uaxis,d,v],12,8);}
 ellipsoid('skin',add(pp(.042),mul(uaxis,c===15?-.041:.041)),[.020,.036,.020],w,[uaxis,d,v],16,8);
}
for(const [a,b,c] of [[23,25,27],[24,26,28]]){
 const up='b'+b,low='b'+c,ank='end'+c;
 profile('shorts',limbRows(a,b,c,[[0,-.30,.014,.017],[0,-.18,.050,.060],[0,-.04,.086,.099],[0,.10,.108,.115],[0,.22,.115,.115],[0,.44,.112,.104],[0,.63,.103,.094],[0,.69,.096,.088]]),{sides:30,ref:X});
 profile('hem',limbRows(a,b,c,[[0,.64,.105,.096],[0,.68,.102,.094],[0,.70,.099,.091]]),{sides:28,ref:X});
 profile('skin',limbRows(a,b,c,[[0,.61,.087,.081],[0,.79,.078,.073],[0,.94,.069,.066],[0,1,.067,.064],[1,.08,.063,.064],[1,.22,.067,.073],[1,.39,.066,.071],[1,.58,.051,.056],[1,.79,.041,.045],[1,1,.034,.039]]),{sides:28,ref:X});
 profile('sock',limbRows(a,b,c,[[1,.74,.050,.053],[1,.8,.050,.052],[1,.91,.044,.044],[1,1,.043,.043]]),{sides:24,ref:X});
 const p=REST[c],w=weights(ank),q=add(p,[0,-.022,-.072]);
 // Athletic shoe, sole, heel counter, toe cap and lacing.
 const shoeRows=[[-.143,.008,.009,-.028],[-.128,.043,.027,-.02],[-.10,.066,.032,-.013],[-.055,.071,.037,-.004],[0,.066,.046,.006],[.047,.06,.053,.012],[.088,.058,.053,.01],[.125,.045,.039,.001],[.138,.008,.012,-.015]];
 profile('shoe',shoeRows.map(([z,rx,ry,y])=>row(add(q,[0,y,z]),rx,ry,w)),{sides:28,ref:X});
 profile('sole',shoeRows.map(([z,rx])=>row(add(q,[0,-.044,z]),rx*1.04,.012,w)),{sides:24,ref:X});
 for(let j=0;j<4;j++){const z=-.05+j*.023;ellipsoid('lace',add(q,[0,.041+j*.002,z]),[.036,.005,.006],w,[X,Y,Z],12,6);}
}
// Each transform maps a rest bone's endpoint exactly onto the same measured
// endpoint. Axial scale is separate from width, so limb girth doesn't stretch.
// Rotation is the shortest arc from the body-oriented rest direction.
function rotation(a,b){
 const c=clamp(dot(a,b),-1,1),v=cross(a,b),s=len(v);
 if(s<1e-7){if(c>0)return p=>p;const axis=unit(cross(a,Math.abs(a[0])<.8?X:Y));return p=>sub(mul(axis,2*dot(axis,p)),p);}
 const axis=mul(v,1/s);return p=>add(add(mul(p,c),mul(cross(axis,p),s)),mul(axis,dot(axis,p)*(1-c)));
}
function frame(p){
 const h=mid(p[23],p[24]),s=mid(p[11],p[12]),y=unit(sub(s,h)),x0=unit(sub(p[12],p[11])),x=unit(sub(x0,mul(y,dot(x0,y))),X),z=unit(cross(x,y),Z);
 return {h,s,x,y,z,rotate:v=>add(add(mul(x,v[0]),mul(y,v[1])),mul(z,v[2]))};
}
export function athleteTransforms(p){
 if(!p||![11,12,23,24].every(i=>p[i]?.every(Number.isFinite)))return null;const f=frame(p),out={};
 function bone(name,a,b,{rigid=false,rot=null}={}){
  if(!a||!b)return;const [r0,r1]=restBones[name],ra=unit(sub(r1,r0)),d=sub(b,a),dl=len(d);if(dl<.005)return;
  const turn=rot??rotation(f.rotate(ra),unit(d)),scale=rigid?1:dl/len(sub(r1,r0)),rotate=v=>turn(f.rotate(v));
  out[name]={point:v=>{const q=sub(v,r0);return add(a,rotate(add(q,mul(ra,dot(q,ra)*(scale-1)))));},rotate};
 }
 // Skin the trunk using observed hip and shoulder width without moving its center.
 const sx0=clamp(len(sub(p[24],p[23]))/len(sub(REST[24],REST[23])),.6,1.45),sx1=clamp(len(sub(p[12],p[11]))/len(sub(REST[12],REST[11])),.6,1.45),sy=len(sub(f.s,f.h))/.48;
 out.torso={point:v=>{const q=sub(v,hips),sx=(sx0+sx1)/2;return add(f.h,f.rotate([q[0]*sx,q[1]*sy,q[2]]));},rotate:f.rotate};
 const n=p[0],headUp=n?unit(add(mul(f.y,.72),mul(unit(sub(n,f.s),f.y),.28)),f.y):f.y;
 bone('head',f.s,add(f.s,mul(headUp,.28)),{rigid:true});
 for(const [a,b,c] of [[11,13,15],[12,14,16],[23,25,27],[24,26,28]]){
  bone('b'+b,p[a],p[b]);bone('b'+c,p[b],p[c]);
  if(p[c]&&p[b]){
   if(c===27||c===28){ // shoes stay grounded; foot yaw follows measured pelvis direction
    const base=REST[c],forward=unit([f.z[0],0,f.z[2]],Z),right=unit(cross(Y,forward),X);
    const rotate=v=>add(add(mul(right,v[0]),mul(Y,v[1])),mul(forward,v[2]));
    out['end'+c]={point:v=>add(p[c],rotate(sub(v,base))),rotate};
   }else bone('end'+c,p[c],add(p[c],unit(sub(p[c],p[b]))),{rigid:true});
  }
 }
 return out;
}
export function skinAthlete(p){
 const transforms=athleteTransforms(p);if(!transforms)return [];
 return skinBuffers().filter(g=>g.needed.every(k=>transforms[k])).map(group=>{
  const positions=[],normals=[];
  for(let i=0;i<group.positions.length;i+=3){
   const v=group.positions.slice(i,i+3),center=group.centers.slice(i,i+3),offset=sub(v,center),normal=group.normals.slice(i,i+3),[a,b,t]=group.weights.slice(i,i+3),first=transforms[SKIN_BONES[a]],second=transforms[SKIN_BONES[b]]??first;
   const c=lerp(first.point(center),second.point(center),t),d0=lerp(first.rotate(offset),second.rotate(offset),t),d=t>0&&t<1&&len(d0)>1e-6?mul(d0,len(offset)/len(d0)):d0;
   positions.push(...add(c,d));normals.push(...unit(lerp(first.rotate(normal),second.rotate(normal),t)));
  }
  return {name:group.name,positions,normals,indices:group.indices};
 });
}
export const MODEL_INFO={parts:parts.length,vertices:parts.reduce((s,p)=>s+p.positions.length,0),triangles:parts.reduce((s,p)=>s+p.indices.length/3,0)};
export const athletePalette=({shirt='#17647b',skin='#a77555',hair='#26252a'}={})=>({shirt,skin,hair,shorts:'#26313e',hem:'#1b2532',collar:'#dbe9ec',accent:'#b5db74',sleeveTrim:'#e6edf0',wristband:'#edf3f4',sock:'#e9eff2',shoe:'#e4e9ec',shoePanel:'#87999f',sole:'#28333b',lace:'#f7f9f9',eye:'#e0d8c6',iris:'#34271e',ear:'#925d49',lip:'#805047'});

// Static rest buffers shared by both players. Material groups are also split by
// required bones so an occluded arm cannot make the rest of the athlete vanish.
export const SKIN_BONES=Object.keys(restBones);
export function skinBuffers({baked=true}={}){
 const groups=new Map();
 for(const part of parts){
  if(baked&&['shirt','shorts','hem','collar','sleeveTrim'].includes(part.name))continue;
  const key=part.name+':'+part.needed.slice().sort().join(','),baseGroup=groups.get(key)??{name:part.name,needed:part.needed,positions:[],centers:[],normals:[],weights:[],indices:[]};
  const base=baseGroup.positions.length/3;
  for(let i=0;i<part.positions.length;i++){
   const w=part.influences[i],first=SKIN_BONES.indexOf(w[0][0]),second=w.length===2?SKIN_BONES.indexOf(w[1][0]):first;
   baseGroup.positions.push(...part.positions[i]);baseGroup.centers.push(...part.centers[i]);baseGroup.normals.push(...part.normals[i]);baseGroup.weights.push(first,second,w.length===2?w[1][1]:0);
  }
  for(const k of part.indices)baseGroup.indices.push(base+k);groups.set(key,baseGroup);
 }
 const result=[...groups.values()];
 if(baked)for(const g of GARMENTS){
  const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)),pb=decode(g.p),nb=decode(g.n),wb=decode(g.w),ib=decode(g.i);
  const pd=new DataView(pb.buffer),id=new DataView(ib.buffer),positions=Array.from({length:pb.length/2},(_,i)=>pd.getInt16(i*2,true)/10000);
  const normals=Array.from(new Int8Array(nb.buffer),n=>n/127),indices=Array.from({length:ib.length/2},(_,i)=>id.getUint16(i*2,true)),weights=[];
  for(let i=0;i<wb.length;i+=2)weights.push(0,wb[i],wb[i+1]/255);
  result.push({name:g.name,needed:['torso',...g.bones.map(b=>SKIN_BONES[b])],positions,centers:positions,normals,weights,indices});
 }
 return result;
}
export function skinMatrices(p){
 const transforms=athleteTransforms(p);if(!transforms)return null;
 const matrices=[],rotations=[],available=new Set(Object.keys(transforms));
 for(const k of SKIN_BONES){
  const t=transforms[k],origin=t?t.point([0,0,0]):[0,0,0];
  const cols=[X,Y,Z].map(a=>t?sub(t.point(a),origin):a);
  matrices.push(...cols.flatMap(a=>[...a,0]),...origin,1);
  rotations.push(...[X,Y,Z].flatMap(a=>t?t.rotate(a):a));
 }
 return {matrices,rotations,available};
}
