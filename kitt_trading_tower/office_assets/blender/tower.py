"""Deterministic architectural source, separate from city/set dressing. Run with tools/blend.py."""
import bpy,bmesh,sys,math,json,random,time
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT))
from virtual_office.footprint import *
scene=bpy.context.scene
assert set(o.name for o in scene.objects)=={'Cube','Light','Camera'}
stage=ROOT/'runtime/build';stage.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(stage/'factory.blend'),copy=True)
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
scene.unit_settings.system='METRIC';scene.unit_settings.scale_length=1
scene.render.engine='CYCLES';scene.cycles.samples=6;scene.cycles.use_denoising=True
scene.render.resolution_percentage=100
prefs=bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type='OPTIX';prefs.get_devices()
for d in prefs.devices:d.use=d.type=='OPTIX'
if any(d.use for d in prefs.devices):scene.cycles.device='GPU'
collection=bpy.data.collections.new('KITT · 828 m | above grade')
scene.collection.children.link(collection)
rng=random.Random(828163)
def material(name,col,metal,rough,emission=0):
 m=bpy.data.materials.new(name);m.use_nodes=True;m.diffuse_color=(*col,1)
 node=m.node_tree.nodes.get('Principled BSDF')
 for key,value in [('Base Color',(*col,1)),('Roughness',rough),('Metallic',metal),('Emission Color',(*col,1)),('Emission Strength',emission)]:node.inputs[key].default_value=value
 return m
mats=[material('Argent · horizontal bands',(.55,.65,.73),.72,.24),material('Blue insulated glass',(.055,.175,.28),.72,.16),material('Gulf reflection',(.11,.29,.41),.63,.19),material('Marine glass',(.025,.079,.13),.65,.18),material('Occupied · warm',(.86,.57,.28),.55,.29,.6),material('Service louvres',(.16,.23,.28),.84,.32),material('White fin',(.72,.79,.84),.5,.21),material('Spire · titanium',(.21,.32,.44),.77,.25),material('Podium deck',(.34,.31,.27),.25,.54)]
counts=[]
def shell(name,poly,rings,kind='floor',n=0):
 V=[];F=[];I=[];N=len(poly)
 for z,scale,mat in rings:
  V.extend([(x*scale,y*scale,z) for x,y in poly])
 F.append(tuple(reversed(range(N))));I.append(0 if kind=='floor' else rings[0][2])
 for k,(_,_,mat) in enumerate(rings[1:]):
  for j in range(N):
   a=k*N+j;b=k*N+(j+1)%N
   F.append((a,b,b+N,a+N))
   if mat==-1:
    matid=5 if n in [40,41,42,73,74,75,109,110,136,137,138,155] else (4 if rng.random()<.03 else (3 if j%9==0 else (1 if (j//4+n//8)%4 else 2)))
    I.append(6 if j in fins else matid)
   else:I.append(mat)
 F.append(tuple(range(len(V)-N,len(V))));I.append(8 if kind=='podium' else 0)
 if kind=='floor':
  # Triangulate concave caps explicitly. A radial fan avoids slivers on collinear mullions.
  F=F[1:-1];I=I[1:-1]
  last=len(V)-N
  for center,level,reverse in [(len(V),0,True),(len(V)+1,last,False)]:
   V.append((0.,0.,V[level][2]))
   for j in range(N):
    a=level+j;b=level+(j+1)%N
    F.append((center,b,a) if reverse else (center,a,b));I.append(0)
 mesh=bpy.data.meshes.new(name);mesh.from_pydata(V,[],F);mesh.update()
 # Non-overlapping facade strip below two separately packed planar caps.
 uv=mesh.uv_layers.new(name='Surface')
 span=max(max(abs(x),abs(y)) for x,y,z in V)*2.12
 for face in mesh.polygons:
  j=face.index if kind=='floor' else face.index-1
  if 0<=j<(len(rings)-1)*N:
   row,col=divmod(j,N);h=.46/(len(rings)-1)
   for (dx,dy),li in zip(((0,0),(1,0),(1,1),(0,1)),face.loop_indices):
    uv.data[li].uv=((col+dx)/N,.01+(row+dy)*h)
  else:
   for li in face.loop_indices:
    x,y,z=V[mesh.loops[li].vertex_index]
    uv.data[li].uv=((.25 if z==rings[0][0] else .75)+.49*x/span,.75+.49*y/span)
 indices=sorted(set(I))
 for i in indices:mesh.materials.append(mats[i])
 mesh.polygons.foreach_set('material_index',[indices.index(i) for i in I])
 obj=bpy.data.objects.new(name,mesh);collection.objects.link(obj)
 if n:obj['KITT_floor']=n
 return obj
for n in range(1,164):
 f=profile(n);z=f['z'];top=f['top'];p=panels(n);counts.append(len(p))
 # Split every other bay with a 90 mm bright metal mullion.
 points=[];fins=set()
 for j,((x,y),(u,v)) in enumerate(zip(p,p[1:]+p[:1])):
  points.append((x,y))
  if j%2==0 and hypot(u-x,v-y)>.4:
   ratio=.09/hypot(u-x,v-y);fins.add(len(points)-1)
   points.append((x+(u-x)*ratio,y+(v-y)*ratio))
 p=points
 shell(f'F{n:03} · tier {f["step"]:02}',p,[(z,1.001,0),(z+.18,1.001,0),(z+.25,1,6),(top-.36,1,-1),(top-.21,1,5),(top-.14,1.001,6),(top,1.001,0)],n=n)
def disk(radius,steps=36):return [(radius*cos(2*pi*i/steps),radius*sin(2*pi*i/steps)) for i in range(steps)]
# Crown transition tiers lead into the telescoping mast.
shell('Crown · telescoping steel',disk(1),[(632,10.5,7),(652,10.5,7),(652.25,9.5,6),(669,9.5,7),(669.2,8.5,6),(685,8.5,7),(685.25,7.8,6),(700,7.8,7),(700.3,7.0,6),(714,7.0,7),(714.2,6.0,6),(732,6.0,7),(732.2,4.8,6),(749,4.8,7),(749.2,1.8,6),(771,1.8,7),(771.2,.95,6),(797,.95,7),(797.15,.59,6),(821,.59,7),(821.1,.30,6),(HEIGHT_MM/1000,.30,7)],'crown')
# Podium gallery is an annular set of three elliptical entry pavilions.
for i in range(3):
 ang=math.pi/2+(i+.5)*math.tau/3
 p=[((x*26+29)*cos(ang)-y*15*sin(ang),(x*26+29)*sin(ang)+y*15*cos(ang)) for x,y in disk(1,56)]
 shell(f'Portico {i+1}',p,[(.12,1,8),(1.,1,8),(1.2,.98,0),(8,.98,2),(8.2,1,0),(8.6,1,6),(9,.95,8)],'podium')
# Evaluate closed construction meshes before export.
bpy.context.view_layer.update()
deps=bpy.context.evaluated_depsgraph_get();issues=[];triangles=0
for obj in collection.objects:
 mesh=obj.evaluated_get(deps).data
 bm=bmesh.new();bm.from_mesh(mesh)
 if any(not e.is_manifold or not e.is_contiguous for e in bm.edges) or bm.calc_volume(signed=True)<=0 or any(face.calc_area()<1e-8 for face in bm.faces):issues.append(obj.name)
 triangles+=sum(len(p.vertices)-2 for p in mesh.polygons);bm.free()
bounds=[o.matrix_world@Vector(v) for o in collection.objects for v in o.bound_box]
ranges=[[min(v[i] for v in bounds),max(v[i] for v in bounds)] for i in range(3)]
report=dict(objects=len(collection.objects),units='metres',bounds=ranges,facade_bays=sum(counts),floors=len(counts),triangles=triangles,issues=issues,seed=828163)
(ROOT/'evidence/tower.json').write_text(json.dumps(report,indent=2))
assert not issues and ranges[2]==[0,828],report
scene.world.use_nodes=True
world=scene.world.node_tree
bg=world.nodes.get('Background');bg.inputs[0].default_value=(.18,.31,.52,1);bg.inputs[1].default_value=.85
for a,energy,col in [(35,4,(1,.82,.62)),(210,1.8,(.62,.79,1))]:
 bpy.ops.object.light_add(type='SUN');sun=bpy.context.object;sun.rotation_euler=(math.radians(63),0,math.radians(a));sun.data.energy=energy;sun.data.color=col
bpy.ops.object.camera_add();cam=bpy.context.object;cam.data.type='ORTHO';scene.camera=cam;cam.data.clip_end=5000
def frame(angle,el,focus,size):
 a=math.radians(angle);e=math.radians(el);target=Vector((0,0,focus))
 cam.location=target+Vector((cos(a)*cos(e),sin(a)*cos(e),sin(e)))*1800
 cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler()
 cam.data.ortho_scale=size
frame(-65,8,400,915)
scene.render.resolution_x=540;scene.render.resolution_y=1180
bpy.ops.object.select_all(action='DESELECT')
for ob in collection.objects:ob.select_set(True)
bpy.context.view_layer.objects.active=collection.objects[0]
scene.render.filepath='//../previews/tower.png'
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'office_assets/blender/BURJ_KHALIFA_MASTER.blend'),compress=True)
bpy.ops.export_scene.gltf(filepath=str(ROOT/'office_assets/exported/tower.glb'),export_format='GLB',use_selection=True,export_extras=True,export_animations=False,export_yup=True)
print('BUILD_RESULT',report,flush=True)
for label,a,e,z,size in [('hero',-65,8,400,915),('front',-90,0,414,900),('side',0,0,414,900),('rear',115,6,400,930),('top',-90,90,200,189),('facade',-35,12,175,126)]:
 scene.render.resolution_x=430 if size>800 else 720
 scene.render.resolution_y=1000 if size>800 else 720
 frame(a,e,z,size);scene.render.filepath=str(ROOT/f'office_assets/previews/{label}.png')
 bpy.ops.render.render(write_still=True)

