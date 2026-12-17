"""Run a task-owned background Blender pass with bounded runtime and captured logs."""
import os,subprocess,sys
from pathlib import Path
root=Path(__file__).resolve().parents[1]
exe=Path(os.environ.get('KITT_BLENDER','C:/Users/jwill/AppData/Local/BlenderPortable/blender-5.2.4-windows-x64/blender.exe'))
which=sys.argv[1]
if which not in ('tower','roundtrip','reviews','entities'):raise ValueError(which)
log=root/'evidence'/f'{which}.log'
args=[str(exe),'--background','--factory-startup','--disable-autoexec','--python-exit-code','17','--python',str(root/'office_assets/blender'/f'{which}.py'),'--',*sys.argv[2:]]
with log.open('wb') as f:
 result=subprocess.run(args,cwd=root,stdin=subprocess.DEVNULL,stdout=f,stderr=subprocess.STDOUT,timeout=420,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
print(log.read_text(encoding='utf8',errors='replace')[-1000:])
raise SystemExit(result.returncode)

