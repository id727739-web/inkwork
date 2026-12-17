"""Use systemd-analyze on disposable copies with the staged interpreter path for local Linux QA."""
from tempfile import TemporaryDirectory
from pathlib import Path
import subprocess,sys
def main():
 with TemporaryDirectory() as folder:
  files=[]
  for file in sorted(Path('deployment/systemd').glob('kitt-*')):
   temp=Path(folder)/file.name
   temp.write_text(file.read_text().replace('/opt/kitt/current/.venv/bin/python',sys.executable))
   temp.chmod(0o644);files.append(str(temp))
  subprocess.run(['systemd-analyze','verify',*files],check=True)
  print(len(files),'systemd files parsed with local interpreter substitution. Remote paths require provisioning.')
if __name__=='__main__':main()
