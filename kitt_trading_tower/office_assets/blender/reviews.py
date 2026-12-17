from pathlib import Path
import bpy,sys,json
root=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(Path.home()/'.agents/skills/el-blender-asset-qa/scripts'))
import qa_check
bpy.ops.wm.open_mainfile(filepath=str(root/'office_assets/blender/BURJ_KHALIFA_MASTER.blend'),load_ui=False)
objects=[o.name for o in bpy.context.scene.objects if o.type=='MESH']
report=qa_check.run(objects=objects,profile='game',max_tris=500000)
(root/'evidence/tower-qa.json').write_text(json.dumps(report,indent=2,default=str))
print(report['pass'],len(report['errors']),len(report['warnings']),str(report['errors'])[:500],str(report['warnings'])[:300])

