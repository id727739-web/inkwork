"""Run in the staged release directory before installing dependencies or switching symlinks."""
import json,hashlib
from pathlib import Path
root=Path.cwd()
manifest=json.loads((root/'release.json').read_bytes())
if (root/'VERSION').read_text().strip()!=manifest['revision']:raise ValueError('version')
for name,d in manifest['files'].items():
 p=root/name
 if not p.resolve().is_relative_to(root) or p.is_symlink() or hashlib.sha256(p.read_bytes()).hexdigest()!=d:raise ValueError('invalid release file '+name)
print('Verified',len(manifest['files']),'files at',manifest['revision'])
