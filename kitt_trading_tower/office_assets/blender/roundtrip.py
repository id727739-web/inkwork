from pathlib import Path
import bpy,bmesh,json,sys
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[2]
arg=sys.argv[sys.argv.index('--')+1:]
name=arg[0] if arg else 'tower'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(ROOT/f'office_assets/exported/{name}.glb'))
items=[o for o in bpy.context.scene.objects if o.type=='MESH']
v=[o.matrix_world@Vector(p) for o in items for p in o.bound_box]
bounds=[[min(p[i] for p in v),max(p[i] for p in v)] for i in range(3)]
bad=[];triangles=0
for ob in items:
 bm=bmesh.new();bm.from_mesh(ob.data);bmesh.ops.remove_doubles(bm,verts=bm.verts[:],dist=.00001)
 triangles+=sum(len(f.verts)-2 for f in bm.faces)
 if any(not e.is_manifold or not e.is_contiguous for e in bm.edges) or bm.calc_volume(signed=True)<=0 or any(f.calc_area()<1e-10 for f in bm.faces):bad.append((ob.name,sum(not e.is_manifold or not e.is_contiguous for e in bm.edges),bm.calc_volume(signed=True),min(f.calc_area() for f in bm.faces)))
 bm.free()
data=dict(bounds=bounds,meshes=len(items),triangles=triangles,issues=bad,materials=len(bpy.data.materials))
if name=='tower':
 levels=sorted((int(o.name[1:4]),o.dimensions.x) for o in items if o.name.startswith('F'))
 data['widths']={str(n):levels[n-1][1] for n in [54,109,158]}
 assert [n for n,_ in levels]==list(range(1,164))
 assert abs(bounds[2][1]-828)<.001 and len(items)==167
 assert triangles==json.load(open(ROOT/'evidence/tower.json'))['triangles']
(ROOT/f'evidence/{name}-roundtrip.json').write_text(json.dumps(data,indent=2))
print(str(data)[:600])
assert not bad

