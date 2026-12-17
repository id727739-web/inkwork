"""Encrypted local snapshots, streamed in authenticated 1 MiB frames with a required end marker."""
import os,sys,subprocess,sqlite3,tempfile,zipfile,hashlib,struct,shutil,json
from contextlib import closing
from datetime import datetime,timezone
from pathlib import Path
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from backend.store import ROOT,home,uid,atomic
from deployment.mirror import digest
HEADER=b'KITT1'
def key():
 if os.environ.get('KITT_BACKUP_KEYFILE'):
  p=Path(os.environ['KITT_BACKUP_KEYFILE']).resolve()
  if p.is_relative_to(ROOT) or p.is_relative_to(home()) or (os.name!='nt' and p.stat().st_mode&0o077):raise PermissionError('use a separate private 32 byte key file')
  raw=p.read_bytes()
  if len(raw)!=32:raise ValueError('key length')
  return raw
 if os.name!='nt':raise PermissionError('configure a private key file outside the project')
 # A protected key stays in local state. The original Windows user profile is required for decryption.
 p=home()/'backup.dpapi'
 script="""Add-Type -AssemblyName System.Security
 $p=$env:KITT_PROTECTED_KEY
 if(-not [IO.File]::Exists($p)){
  $bytes=New-Object Byte[] 32
  [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  $b=[Security.Cryptography.ProtectedData]::Protect($bytes,$null,'CurrentUser')
  $f=[IO.File]::Open($p,'CreateNew','Write','None')
  try{$f.Write($b,0,$b.Length)} finally{$f.Dispose()}
 }
 $raw=[Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($p),$null,'CurrentUser')
 [Console]::OpenStandardOutput().Write($raw,0,32)
 """
 result=subprocess.run(['powershell.exe','-NoProfile','-NonInteractive','-Command',"$ErrorActionPreference='Stop';"+script],env=dict(os.environ,KITT_PROTECTED_KEY=str(p)),capture_output=True,creationflags=subprocess.CREATE_NO_WINDOW)
 if result.returncode or len(result.stdout)!=32:raise RuntimeError('DPAPI unavailable')
 return result.stdout
def encrypt(src,dst,key):
 aes=AESGCM(key);prefix=os.urandom(8);dst.write(HEADER+prefix)
 for i in range(2**32):
  raw=src.read(1048576)
  block=aes.encrypt(prefix+struct.pack('>I',i),raw,HEADER)
  dst.write(struct.pack('>I',len(block)));dst.write(block)
  if not raw:return
 raise ValueError('snapshot too large')
def decrypt(src,dst,key):
 if src.read(len(HEADER))!=HEADER:raise ValueError('header')
 aes=AESGCM(key);prefix=src.read(8)
 for i in range(2**32):
  size=src.read(4)
  if len(size)!=4:raise ValueError('truncated')
  n=struct.unpack('>I',size)[0]
  if not 16<=n<=1048592:raise ValueError('frame size')
  data=aes.decrypt(prefix+struct.pack('>I',i),src.read(n),HEADER)
  if not data:
   if src.read(1):raise ValueError('trailing bytes')
   return
  dst.write(data)
 raise ValueError('missing final record')
def snapshot(state,folder):
 paths=[]
 for name in ('desk','research','paper','feed','learning'):
  source=state/(name+'.sqlite')
  if not source.exists():continue
  out=folder/source.name
  with closing(sqlite3.connect(source.as_uri()+'?mode=ro',uri=True)) as src,closing(sqlite3.connect(out)) as dest:
   src.backup(dest,pages=64,sleep=.1)
   if dest.execute('PRAGMA integrity_check').fetchone()[0]!='ok':raise ValueError('integrity check failed')
  paths.append(out)
 return paths
def verify(path,key,restore=False):
 parent=ROOT/'recovery_snapshots' if os.name=='nt' else home()/'restore'
 parent.mkdir(parents=True,exist_ok=True)
 with tempfile.TemporaryFile(dir=parent) as file,path.open('rb') as src:
  decrypt(src,file,key);file.seek(0)
  with zipfile.ZipFile(file) as z:
   bad=z.testzip()
   if bad:raise ValueError('CRC error')
   mapping=json.loads(z.read('hashes.json'))
   if set(mapping)|{'hashes.json'}!=set(z.namelist()):raise ValueError('manifest')
   if restore:
    target=parent/uid();target.mkdir(mode=0o700)
   for name,d in mapping.items():
    if Path(name).name!=name or ':' in name or name in ('.','..'):raise ValueError('path')
    data=z.read(name)
    if digest(data)!=d:raise ValueError('content hash')
    if restore:(target/name).write_bytes(data)
   if restore:return str(target)
   return list(mapping)
def backup():
 secret=key()
 root=ROOT/'backups' if os.name=='nt' else home()/'backups'
 root.mkdir(exist_ok=True,mode=0o700)
 name=datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')+'-'+uid()[:6]
 dest=root/(name+'.kitt')
 with tempfile.TemporaryDirectory(dir=root) as tmp:
  folder=Path(tmp);files=snapshot(home(),folder)
  if (ROOT/'.git').is_dir():
   bundle=folder/'source.bundle'
   subprocess.run(['git','bundle','create',str(bundle),'--all'],cwd=ROOT,check=True)
   files.append(bundle)
  else:
   release=folder/'release.json'
   atomic(release,dict(version=(ROOT/'VERSION').read_text() if (ROOT/'VERSION').exists() else 'local'))
   files.append(release)
  for sub in ('outbox','queue'):
   path=home()/sub
   if path.exists():
    out=folder/(sub+'.zip')
    with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as z:
     for p in path.rglob('*'):
      if p.is_file() and not p.is_symlink() and p.resolve().is_relative_to(path.resolve()) and not p.name.endswith('.tmp'):z.write(p,p.relative_to(path))
    files.append(out)
  package=folder/'snapshot.zip'
  with zipfile.ZipFile(package,'w',zipfile.ZIP_DEFLATED,compresslevel=2) as z:
   for file in files:z.write(file,file.name)
   z.writestr('hashes.json',json.dumps({f.name:digest(f.read_bytes()) for f in files}))
  partial=folder/'snapshot.kitt'
  with package.open('rb') as src,partial.open('xb') as f:encrypt(src,f,secret);f.flush();os.fsync(f.fileno())
  print('Verified',verify(partial,secret))
  partial.replace(dest)
 print('Encrypted snapshot',dest.name,dest.stat().st_size)
 return dest
if __name__=='__main__':
 if len(sys.argv)==1:backup()
 elif sys.argv[1] in ('restore','verify'):print(verify(Path(sys.argv[2]).resolve(),key(),sys.argv[1]=='restore'))
 else:raise ValueError('command')
