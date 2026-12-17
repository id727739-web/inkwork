"""Original segmented android shell library. Dimensions in metres. Front faces -Y, local Z up."""
import bpy,bmesh,json,math,sys
from pathlib import Path
from math import sin,cos,tau,pi,sqrt
from mathutils import Vector,Quaternion
ROOT=Path(__file__).resolve().parents[2]
scene=bpy.context.scene
assert set(o.name for o in scene.objects)=={'Cube','Light','Camera'}
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
scene.unit_settings.system='METRIC';scene.unit_settings.scale_length=1
scene.render.engine='CYCLES';scene.cycles.samples=6;scene.cycles.use_denoising=True
scene.render.resolution_percentage=100
prefs=bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type='OPTIX';prefs.get_devices()
for d in prefs.devices:d.use=d.type=='OPTIX'
if any(d.use for d in prefs.devices):scene.cycles.device='GPU'
world=scene.world;world.use_nodes=True;bg=world.node_tree.nodes.get('Background');bg.inputs[0].default_value=(.026,.041,.067,1);bg.inputs[1].default_value=.85
styles=[
 ('Gemini','edf3ff','acbbdb','4aa8ff',1.,1.),
 ('ChatGPT','e7efef','314456','50ecc1',.94,1.03),
 ('Claude','cc8753','673827','ffb34e',.97,1.),
 ('DeepSeek','173969','a8bbce','62c8ff',1.09,1.025),
 ('Grok','20262e','dae7f0','e5f6ff',1.13,1.04),
 ('Qwen','6555b5','28378c','d0a6ff',.91,.99),
 ('Llama','5a9c7d','c4e6d3','81ffb3',1.11,1.),
 ('Mistral','a49481','514638','ff9744',.94,.88),
 ('Copilot','7c8fc1','33395b','88dbff',.98,.96)]
def mat(name,h,metal,rough,emit=0):
 c=tuple((int(h[i:i+2],16)/255)**2.2 for i in [0,2,4])+(1,)
 m=bpy.data.materials.new(name);m.use_nodes=True;m.diffuse_color=c
 shader=m.node_tree.nodes.get('Principled BSDF')
 for n,v in [('Base Color',c),('Metallic',metal),('Roughness',rough),('Emission Color',c),('Emission Strength',emit)]:shader.inputs[n].default_value=v
 return m
joint=mat('Articulation · carbon elastomer','111d2a',.26,.43)
silver=mat('Joint · brushed titanium','a2b3c5',.84,.22)
visor=mat('Optics · obsidian','061527',.5,.105)
gold=mat('Sockets · brass','bf9758',.7,.32)
def section(c,kind,levels,n=28,rot=None,power=1):
 off=len(vertices);R=rot or Quaternion()
 def sign(x):return math.copysign(abs(x)**power,x)
 for z,rx,ry in levels:
  for i in range(n):
   a=tau*i/n;vertices.append(tuple(Vector(c)+R@Vector((rx*sign(cos(a)),ry*sign(sin(a)),z))))
 for j in range(len(levels)-1):
  for i in range(n):
   v=off+j*n+i;w=off+j*n+(i+1)%n;faces.append((kind,(v,w,w+n,v+n),True))
 for q,idx in [(0,0),(1,len(levels)-1)]:
  st=off+n*idx;center=len(vertices);vertices.append(tuple(Vector(c)+R@Vector((0,0,levels[idx][0]))))
  for i in range(n):
   a=st+i;b=st+(i+1)%n;faces.append((kind,(center,a,b) if q else (center,b,a),False))
def ball(c,kind,w,d,h,n=24):
 section(c,kind,[(h*sin(t),w*cos(t),d*cos(t)) for t in [-1.52+3.04*i/14 for i in range(15)]],n)
def bar(a,b,kind,r,tip=None,n=12,power=1):
 v=Vector(b)-Vector(a);h=v.length;tip=tip or r;e=min(.012,h*.13,r*.26,tip*.26)
 section(a,kind,[(0,r-e,r-e),(e,r,r),(h-e,tip,tip),(h,tip-e,tip-e)],n,v.to_track_quat('Z','Y'),power)
def ring(c,kind,r,t,rot=None,n=40):
 R=rot or Quaternion();base=len(vertices)
 for j in range(n):
  a=tau*j/n
  for i in range(8):
   b=tau*i/8
   vertices.append(tuple(Vector(c)+R@Vector(((r+t*cos(b))*cos(a),(r+t*cos(b))*sin(a),t*sin(b)))))
 for j in range(n):
  for i in range(8):
   a=base+8*j+i;b=base+8*((j+1)%n)+i
   faces.append((kind,(a,b,b-7 if i==7 else b+1,a-7 if i==7 else a+1),True))
def component(label,pivot):
 mesh=bpy.data.meshes.new(label)
 mesh.from_pydata([((x-pivot[0])*width,(y-pivot[1])*width,(z-pivot[2])*height) for x,y,z in vertices],[],[f for k,f,s in faces])
 for m in materials:mesh.materials.append(m)
 for p,(kind,_,smooth) in zip(mesh.polygons,faces):p.material_index=kind;p.use_smooth=smooth
 mesh.update();bm=bmesh.new();bm.from_mesh(mesh)
 report=dict(name=label,triangles=sum(len(f.verts)-2 for f in bm.faces),bad_edges=sum(not e.is_manifold or not e.is_contiguous for e in bm.edges),slivers=sum(f.calc_area()<1e-12 for f in bm.faces),volume=bm.calc_volume(signed=True))
 bm.free();checks.append(report)
 if report['bad_edges'] or report['slivers'] or report['volume']<=0:raise ValueError(report)
 obj=bpy.data.objects.new(label,mesh);collection.objects.link(obj)
 obj.location=(pivot[0]*width,pivot[1]*width,pivot[2]*height)
 obj['role']='fictional visual identity';obj['provider']=title;obj['piece']=label.split('_')[0]
 parts.append(obj);vertices.clear();faces.clear()
def ydisk(x,y,z,r,kind):bar((x,y+.01,z),(x,y-.01,z),kind,r,n=32)
front=Quaternion((1,0,0),pi/2);side=Quaternion((0,1,0),pi/2)
checks=[];sets=[]
for idx,(title,base,secondary,glow,width,height) in enumerate(styles):
 collection=bpy.data.collections.new(f'B1-{chr(70+idx)} · {title}');scene.collection.children.link(collection)
 materials=[mat(title+' · shell',base,.36,.25),mat(title+' · panels',secondary,.68,.26),joint,silver,visor,mat(title+' · signal',glow,.2,.17,3.8),gold]
 parts=[];vertices=[];faces=[]
 # suspended chassis. Staggered abdominal armour and exposed spinal links.
 section((0,0,0),2,[(.92,.109,.086),(1.04,.183,.107),(1.17,.126,.082),(1.61,.192,.094)],power=.79)
 section((0,0,0),0,[(.941,.101,.096),(.979,.164,.125),(1.074,.211,.13),(1.09,.205,.117)],power=.75)
 for j in range(5):
  z=1.095+j*.057;r=.139+.013*j
  section((0,0,z),1 if j%2 else 3,[(0,r-.021,.105),(.012,r,.111),(.037,r+.006,.11),(.046,r-.009,.102)],22,power=.72)
  bar((0,.112,z),(0,.148,z),2,.024)
  bar((-.04,-.111,z+.019),(.04,-.111,z+.019),5 if j==3 else 2,.006)
 section((0,0,0),0,[(1.36,.174,.104),(1.386,.205,.137),(1.531,.257,.16),(1.604,.284,.138),(1.637,.259,.122),(1.685,.137,.09)],40,power=.79)
 for s in [-1,1]:
  ball((s*.143,-.105,1.53),1,.123,.064,.085)
  bar((s*.074,-.163,1.514),(s*.215,-.15,1.559),5,.005)
  for j in range(4):bar((s*(.106+j*.022),-.137,1.45),(s*(.121+j*.022),-.116,1.42),2,.006)
  bar((s*.144,.134,1.34),(s*.172,.13,1.612),1,.036,.054)
  bar((s*.172,.13,1.625),(s*.172,.13,1.677),3,.032)
  ring((s*.172,.13,1.66),5,.034,.005)
 ydisk(0,-.157,1.54,.103,2);ring((0,-.17,1.54),3,.095,.009,front)
 ring((0,-.173,1.54),5,.069,.006,front)
 for j in range(6+idx):
  a=tau*j/(6+idx);ydisk(.052*cos(a),-.17,1.54+.052*sin(a),.007,6)
 ball((0,-.188,1.54),5,.027,.014,.027)
 for j in range(4):bar((0,0,1.669+j*.025),(0,0,1.697+j*.025),3 if j%2 else 2,.097-j*.006)
 ring((0,0,1.707),5,.094,.005)
 for s in [-1,1]:
  x=.116*s
  ball((x,0,.965),2,.105,.114,.118)
  bar((x,0,.94),(x*1.14,.005,.54),3,.072)
  section((x,0,0),0,[(.589,.075,.069),(.62,.088,.083),(.806,.107,.116),(.889,.114,.102),(.925,.093,.081)],24,power=.78)
  bar((x,-.087,.636),(x,-.117,.842),1,.022,.033)
  bar((x,-.104,.64),(x,-.131,.806),5,.005)
  ball((x,0,.524),2,.082,.084,.085)
  ball((x,-.065,.522),1,.076,.056,.091)
  bar((x,0,.495),(x,.044,.127),3,.061,.042)
  section((x,.023,0),0,[(.151,.048,.052),(.168,.057,.058),(.344,.081,.099),(.443,.085,.092),(.47,.079,.077)],24,power=.75)
  bar((x,-.037,.18),(x,-.078,.41),1,.016,.028)
  for j in range(2):ring((x,.033,.125+j*.022),2,.053,.008)
  ball((x,.009,.093),2,.053,.076,.061)
  section((x,-.047,0),1,[(.022,.069,.127),(.039,.08,.146),(.071,.077,.131),(.118,.054,.084)],22,power=.63)
  ball((x,-.101,.086),0,.072,.097,.038)
  bar((x-.043,-.19,.052),(x+.043,-.19,.052),5,.004)
 component('Chassis_'+title,(0,0,0))
 # Dedicated head pivot and helmet silhouette for each chamber.
 n=24 if idx in [0,1,2,7] else 12
 section((0,0,0),0,[(1.779,.063,.071),(1.82,.108,.103),(1.89,.142,.131),(2.018,.154,.143),(2.089,.115,.117),(2.111,.077,.086),(2.116,.053,.062)],n,power=.73 if idx%2 else .92)
 section((0,-.04,0),4,[(1.855,.09,.08),(1.9,.13,.115),(1.99,.148,.127),(2.039,.111,.094)],28,power=.72)
 for s in [-1,1]:
  bar((s*.127,0,1.948),(s*.174,0,1.948),1,.086,.073,24)
  ring((s*.174,0,1.948),5,.051,.005,side)
  bar((s*.077,-.093,1.804),(s*.145,-.089,1.925),1,.021,.028)
  if idx in (0,3,5,8):
   bar((s*.127,.011,1.99),(s*(.162+idx*.004),.089,2.158+idx*.009),1,.025,.009)
   ball((s*(.162+idx*.004),.089,2.158+idx*.009),5,.009,.01,.012,10)
  if idx in (2,4,6):
   for j in range(2+idx//2):bar((s*.089,-.081+j*.038,2.067),(s*(.113+.014*j),.045+j*.029,2.172-j*.016),1,.021,.009)
  if idx%3==0:bar((s*.019,-.168,1.954),(s*.094,-.152,1.968),5,.008,.004)
  elif idx%3==1:
   for j in range(3):ball((s*(.024+j*.027),-.164+j*.004,1.965),5,.007,.006,.014)
  else:ring((s*.059,-.16,1.95),5,.023,.005,front,22)
 if idx in (1,5,7):ring((0,.083,1.973),1,.188,.009,front);ring((0,.072,1.973),5,.188,.0035,front)
 component('Crown_'+title,(0,0,1.757))
 for s in [-1,1]:
  arm='Left' if s>0 else 'Right';x=s*.297
  ball((x,0,1.55),2,.102,.107,.118)
  ball((s*.326,0,1.587),0,.113,.132,.122)
  bar((s*.398,0,1.57),(s*.442,0,1.57),1,.077,.053,24)
  ring((s*.443,0,1.57),5,.04,.004,side)
  bar((x,0,1.471),(s*.373,.005,1.211),2,.068,.054)
  bar((s*.32,0,1.459),(s*.36,0,1.275),1,.081,.063,20,.75)
  for j in range(3):ring((s*(.347+j*.006),0,1.332-j*.022),3,.067,.004)
  ball((s*.378,.005,1.198),2,.063,.062,.071)
  bar((s*.38,.002,1.173),(s*.406,-.115,.934),0,.078,.045,20,.72)
  bar((s*.38,-.066,1.158),(s*.405,-.155,.975),1,.021,.013)
  ring((s*.405,-.108,.943),5,.044,.005)
  ball((s*.408,-.14,.872),1,.049,.048,.085)
  for j in range(4):
   xx=s*(.366+.027*j);z=.843+abs(j-1.6)*.009
   for m in range(3):
    a=(xx,-.149-.01*m,z-.039*m);b=(xx,-.152-.012*m,z-.039*m-.034)
    bar(a,b,0,.012,.011,10);ball(b,2,.01,.011,.01,8)
  bar((s*.372,-.168,.901),(s*.34,-.204,.818),0,.018,.014)
  component(arm+'_'+title,(x,0,1.552))
 sets.append(parts)
 bpy.ops.object.select_all(action='DESELECT')
 for o in parts:o.select_set(True)
 bpy.context.view_layer.objects.active=parts[0]
 bpy.ops.export_scene.gltf(filepath=str(ROOT/f'office_assets/exported/entity{idx}.glb'),export_format='GLB',use_selection=True,export_extras=True,export_animations=False,export_yup=True)
 for o in parts:o.location.x+=(idx%3-1)*1.44;o.location.z+=(2-idx//3)*2.46
(ROOT/'evidence/entities.json').write_text(json.dumps(checks,indent=2))
def aim(o,t):o.rotation_euler=(Vector(t)-o.location).to_track_quat('-Z','Y').to_euler()
for pos,col,pow,size in [((-3,-4,8),(.59,.81,1),700,4),((4,-3,4),(1,.81,.62),450,4),((1,2,6),(.6,.81,1),1100,4)]:
 bpy.ops.object.light_add(type='AREA',location=pos);o=bpy.context.object;o.data.energy=pow;o.data.color=col;o.data.shape='DISK';o.data.size=size;aim(o,(0,0,3.5))
bpy.ops.object.camera_add();cam=bpy.context.object;cam.data.type='ORTHO';scene.camera=cam;cam.data.ortho_scale=7.65
scene.render.resolution_x=850;scene.render.resolution_y=1180
scene.render.filepath='//../previews/entities.png'
cam.location=(0,-12,3.55);aim(cam,(0,0,3.55))
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'office_assets/blender/CORE_LIBRARY.blend'),compress=True)
for label,position in [('entities',(0,-12,3.55)),('entities-back',(6,12,4.4)),('entities-angle',(-6,-12,5))]:
 cam.location=position;aim(cam,(0,0,3.55));scene.render.filepath=str(ROOT/f'office_assets/previews/{label}.png');bpy.ops.render.render(write_still=True)
print('Verified',len(checks),'articulated pieces')
