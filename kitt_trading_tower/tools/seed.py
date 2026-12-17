from pathlib import Path
import re, json,shutil
for d in '''backend trading_engine risk_engine market_data gemini_workers research strategies backtesting predictions news knowledge database frontend virtual_office deployment monitoring tests reports backups documentation addons server_mirror deployment_history training_results model_evaluations strategy_versions knowledge_exports research_archive office_assets sync_manifests recovery_snapshots research/architecture reference_images'''.split()+['office_assets/'+d for d in 'blender exterior interiors elevators characters furniture electronics decorations dubai_environment sky lighting animations references materials textures exported optimized licenses previews source_models source_textures animation_library optimized_models floors characters exterior asset_manifests benchmark_results floors/B1_core characters/gemini_management characters/scientists characters/core_entities animations/management animations/core_lab workforce gemini_executives underground_complex ai_core_models neural_visualization employee_schedules employee_workstations optimized_assets'.split()]+['knowledge/'+d for d in 'capabilities training_examples market_cases mistakes validated_findings predictions research_papers strategy_mutations workforce management core_entities'.split()]+['reports/visual_performance','reports/workforce_evaluation','frontend/public/assets','frontend/src']:
 Path(d).mkdir(exist_ok=True,parents=True)
index=json.load(open('spec/index.json'))
for file in index:
 s=Path(file+'.md').read_text(encoding='utf8')
 for dest in re.findall(r'(?m)^addons/.*\.md$',s):shutil.copyfile(file+'.md',dest)
def numbered(file,n):
 s=Path(file+'.md').read_text(encoding='utf8')
 rows=re.findall(r'(?m)^(\d+)\. (.*)\.$',s)
 begin=next(i for i,row in enumerate(rows) if int(row[0])==n)-n+1
 rows=rows[begin:begin+n]
 assert [int(r[0]) for r in rows]==list(range(1,n+1))
 return dict(rows)
caps={str(int(k)):v for k,v in numbered('ADDON_001',100).items()}
Path('knowledge/capabilities/registry.json').write_text(json.dumps(caps,indent=2))
floors=numbered('ADDON_002',163)
floors.update(re.findall(r'(?m)^(B1-[A-Y]): (.*)\.$',Path('ADDON_004.md').read_text(encoding='utf8')))
assert len(floors)==188
Path('office_assets/floors/names.json').write_text(json.dumps(floors,indent=2))
print(len(caps),len(floors))

