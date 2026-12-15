// Floor-plane calibration for a fixed, monocular webcam. Units are normalized to
// the player's explicitly sampled safe rectangle; not absolute metric 3D mocap.
const fin=Number.isFinite,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const CORNERS=[{x:-1,z:-1},{x:1,z:-1},{x:1,z:1},{x:-1,z:1}];
const valid=p=>p&&[p.x,p.y,p.visibility].every(fin)&&p.visibility>=.5&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1;
export function floorPoint(points){
 const feet=[29,30,31,32].map(i=>points?.[i]);
 if(!feet.every(valid)||![23,24,27,28].every(i=>valid(points?.[i])))return null;
 return {x:feet.reduce((a,p)=>a+p.x,0)/4,y:feet.reduce((a,p)=>a+p.y,0)/4};
}
const median=a=>[...a].sort((a,b)=>a-b)[Math.floor(a.length/2)];
export function stableFloor(samples,now,{windowMs=900,minCount=10,maxSpread=.025}={}){
 const a=samples.filter(p=>fin(p.x)&&fin(p.y)&&now-p.t>=0&&now-p.t<=windowMs);
 if(a.length<minCount)return null;
 const xs=a.map(p=>p.x),ys=a.map(p=>p.y);
 if(Math.max(...xs)-Math.min(...xs)>maxSpread||Math.max(...ys)-Math.min(...ys)>maxSpread)return null;
 return {x:median(xs),y:median(ys)};
}
const cross=(a,b,c)=>(b.x-a.x)*(c.y-b.y)-(b.y-a.y)*(c.x-b.x);
function solve(rows){
 const a=rows.map(r=>[...r]),n=a.length;
 for(let i=0;i<n;i++){
  let pivot=i;for(let j=i+1;j<n;j++)if(Math.abs(a[j][i])>Math.abs(a[pivot][i]))pivot=j;
  if(Math.abs(a[pivot][i])<1e-8)throw Error('Zone de jeu trop étroite ou repères alignés');
  [a[i],a[pivot]]=[a[pivot],a[i]];
  const d=a[i][i];for(let k=i;k<=n;k++)a[i][k]/=d;
  for(let j=0;j<n;j++)if(i!==j){const q=a[j][i];for(let k=i;k<=n;k++)a[j][k]-=q*a[i][k];}
 }
 return a.map(r=>r[n]);
}
export function calibrateFloor(points,center){
 if(!Array.isArray(points)||points.length!==4||!points.every(p=>p&&[p.x,p.y].every(fin)&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1))throw Error('Quatre repères visibles nécessaires');
 const signs=points.map((a,i)=>cross(a,points[(i+1)%4],points[(i+2)%4]));
 if(signs.some(x=>Math.abs(x)<.0015||Math.sign(x)!==Math.sign(signs[0])))throw Error('Les quatre coins doivent former un rectangle vu par la caméra');
 const rows=[];
 points.forEach(({x,y},i)=>{const a=CORNERS[i].x,b=CORNERS[i].z;rows.push([x,y,1,0,0,0,-a*x,-a*y,a],[0,0,0,x,y,1,-b*x,-b*y,b]);});
 const matrix=solve(rows),cal={matrix};
 if(!center)throw Error('Le repère central est nécessaire');
 const c=mapFloor(center,cal,{limit:Infinity});
 if(!c||Math.abs(c.x)>.4||Math.abs(c.z)>.4)throw Error('Le centre ne correspond pas aux quatre coins : recommence');
 return cal;
}
export function mapFloor(point,cal,{limit=1.18}={}){
 if(!point||!cal||![point.x,point.y].every(fin)||!Array.isArray(cal.matrix)||cal.matrix.length!==8)return null;
 const [a,b,c,d,e,f,g,h]=cal.matrix,div=g*point.x+h*point.y+1;
 if(Math.abs(div)<1e-6)return null;
 const x=(a*point.x+b*point.y+c)/div,z=(d*point.x+e*point.y+f)/div;
 if(![x,z].every(fin)||Math.abs(x)>limit||Math.abs(z)>limit)return null;
 return {x,z};
}
export function createRoomTracker({tau=45,maxGap=250}={}){
 let cal=null,last=null,at=null;
 return {set(c){cal=c;last=null;at=null;},clear(){cal=null;last=null;at=null;},update(points,t){
  const raw=mapFloor(floorPoint(points),cal);if(!raw||!fin(t)||at!==null&&t<=at)return null;
  const p={x:clamp(raw.x,-1,1),z:clamp(raw.z,-1,1)},a=at===null||t-at>maxGap?1:1-Math.exp(-(t-at)/tau);
  last=last?{x:last.x+(p.x-last.x)*a,z:last.z+(p.z-last.z)*a}:p;at=t;return {...last};
 }};
}
