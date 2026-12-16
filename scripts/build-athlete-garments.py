"""Generate the original fitted garment mesh from the authored rest profiles.
Usage: node scripts/export-athlete-garments.mjs rest.json
       blender -b -t 3 -P scripts/build-athlete-garments.py -- rest.json public/athlete-garments.js
No downloaded mesh; all source shapes are in public/athlete-model.js.
"""
import bpy, json, sys, struct, base64, math
from mathutils import Vector
args=sys.argv[sys.argv.index('--')+1:]
source=json.load(open(args[0]))
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
def encode(fmt,values): return base64.b64encode(struct.pack('<'+fmt*len(values),*values)).decode()
def smooth(t):
 t=max(0,min(1,t));return t*t*(3-2*t)
output=[]
for name in ['shirt','shorts']:
 verts=[];faces=[]
 for g in source:
  if g['name']!=name:continue
  p=g['positions'];idx=g['indices'];base=len(verts)
  verts.extend([tuple(p[i:i+3]) for i in range(0,len(p),3)])
  faces.extend([tuple(base+x for x in idx[i:i+3]) for i in range(0,len(idx),3)])
 me=bpy.data.meshes.new(name);me.from_pydata(verts,[],faces);me.update()
 ob=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(ob);bpy.context.view_layer.objects.active=ob;ob.select_set(True)
 bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.normals_make_consistent(inside=False);bpy.ops.object.mode_set(mode='OBJECT')
 ob.data.remesh_voxel_size=.012;ob.data.use_remesh_preserve_volume=True;bpy.ops.object.voxel_remesh()
 mod=ob.modifiers.new('Fitted cloth seam smoothing','SMOOTH');mod.factor=.62;mod.iterations=5;bpy.ops.object.modifier_apply(modifier=mod.name)
 mod=ob.modifiers.new('Game mesh','DECIMATE');mod.ratio=.32;bpy.ops.object.modifier_apply(modifier=mod.name)
 me=ob.data;me.calc_loop_triangles()
 # Material is part of the continuous garment surface (not separate plastic rings).
 groups={}
 def classify(v):
  x,y,z=v
  if name=='shirt':
   # sleeve weights use the same two bones as the limb, with a continuous
   # torso to upper-arm seam. Collar and cuff materials share this topology.
   t=smooth((abs(x)-.145)/.15)
   bone=2 if x<0 else 5
   # bone order is torso/head, left upper/lower/hand, right upper/lower/hand, left thigh/shin/foot, right...
   return (bone,t)
  return (8 if x<0 else 11,smooth((.90-y)/.20))
 def material(v):
  x,y,z=v
  if name=='shirt':
   if y>1.396 and abs(x)<.10:return 'collar'
   t=((abs(x)-.22)*.185-(y-1.37)*.26)/(.185**2+.26**2)
   if abs(x)>.25 and t>.405:return 'sleeveTrim'
   return 'shirt'
  return 'hem' if y<.647 else 'shorts'
 for tri in me.loop_triangles:
  ids=list(tri.vertices);mid=sum((me.vertices[i].co for i in ids),Vector())/3
  mat=material(mid);bones=sorted({classify(me.vertices[i].co)[0] for i in ids if classify(me.vertices[i].co)[1]>.0001})
  key=mat+':'+','.join(map(str,bones));group=groups.setdefault(key,{'name':mat,'bones':bones,'map':{},'p':[],'n':[],'w':[],'i':[]})
  for i in ids:
   if i not in group['map']:
    v=me.vertices[i];x,y,z=v.co;bone,t=classify(v.co)
    group['map'][i]=len(group['p'])//3;group['p'] += [round(a*10000) for a in v.co];group['n'] += [round(max(-1,min(1,a))*127) for a in v.normal];group['w'] += [bone,round(t*255)]
   group['i'].append(group['map'][i])
 for g in groups.values():
  # 16-bit millimetre-subdivision coordinates, 8-bit normals/weights.
  output.append({'name':g['name'],'bones':g['bones'],'p':encode('h',g['p']),'n':encode('b',g['n']),'w':encode('B',g['w']),'i':encode('H',g['i'])})
 print(name, len(me.vertices),len(me.loop_triangles),len(groups))
 bpy.data.objects.remove(ob,do_unlink=True)
open(args[1],'w').write('// Generated original fitted surfaces. See scripts/build-athlete-garments.py.\nexport const GARMENTS='+json.dumps(output,separators=(',',':'))+';\n')
