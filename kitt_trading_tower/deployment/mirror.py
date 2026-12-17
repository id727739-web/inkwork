"""Content-addressed server outbox. SSH stdout carries original bytes. Never execute incoming files."""
import hashlib,os,re,sys,subprocess,json,time,shutil,platform,stat,tempfile
from pathlib import Path,PurePosixPath
from backend.store import ROOT,home,uid,get,rows,connect,atomic,events,encode
from contextlib import closing
DIGEST=re.compile('[a-f0-9]{64}')
CATEGORIES={'backend','backtesting','deployment','gemini_workers','market_data','news','risk_engine','strategies','trading_engine','virtual_office','research','frontend','tools','tests','knowledge','reports','training_results','exports','monitoring'}
TOP={'requirements.in','requirements.txt','requirements-linux.txt','package.json','package-lock.json','AGENTS.md','README.md','VERSION','release.json'}
TYPES={'.md','.py','.toml','.jsx','.js','.mjs','.json','.html','.css','.txt','.in','.timer','.service','.sh','.csv','.svg','.glb','.woff2','.woff','.glsl','.bin','.png'}
IGNORE={'external','__pycache__','node_modules','.git','.venv','.pytest_cache','backups','runtime'}
MAX=16*1024*1024
def digest(b):return hashlib.sha256(b).hexdigest()
def allowed(name):
 p=PurePosixPath(name)
 if not p.parts or name!=p.as_posix() or len(name)>240 or p.is_absolute() or p.suffix not in TYPES and name not in TOP:return False
 if p.suffix in ('.png','.bin') and not re.fullmatch(r'frontend/(?:dist|public)/dubai/(?:atlas[.]png|t-?\d+_-?\d+(?:m?[.]bin|[.]png))', name):return False
 if name not in TOP and (len(p.parts)<2 or p.parts[0] not in CATEGORIES):return False
 if p.parts[0]=='frontend' and p.parts[1] not in ('dist','src','public','index.html'):return False
 return all(re.fullmatch('[a-zA-Z0-9_-][a-zA-Z0-9._-]{0,112}',n) and n not in IGNORE and n[-1]!='.' and not re.fullmatch('CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9]',n.split('.')[0],re.I) and not re.search('credential|secret|password|token[.]|private[-_]key',n,re.I) for n in p.parts)
def clean(name,b):
 if not allowed(name) or len(b)>MAX:raise ValueError('denied path or size')
 if name.endswith('.bin') and b.startswith(b'\x1f\x8b'):return
 if name.endswith('.png') and b.startswith(b'\x89PNG\r\n\x1a\n'):return
 if name.endswith(('.glb','.woff2','.woff')):return
 if b'\0' in b or re.search(rb'-----BEGIN (?:OPENSSH |EC |RSA |DSA |ENCRYPTED )?PRIVATE KEY-----|AIza[A-Za-z0-9_-]{33,}|(?:^|\n)\s*(?:export\s+)?(?:KITT_\w*(?:KEY|SECRET)|APCA_API_KEY_ID)\s*=\s*\S+|(?:ghp_|github_pat_)[a-zA-Z0-9_]{24,}',b):raise ValueError('sensitive content blocked in '+name)
def candidates(root,outbox):
 for prefix,base in [('',root),('exports/',outbox)]:
  if not base.exists():continue
  if base.is_symlink():raise ValueError('unsafe base')
  for path,dirs,files in os.walk(base,followlinks=False):
   parent=Path(path)
   dirs[:]=sorted(n for n in dirs if n not in IGNORE and not n.startswith('.') and (parent!=root or n in CATEGORIES) and not (parent/n).is_symlink())
   for name in sorted(files):
    p=parent/name;k=prefix+p.relative_to(base).as_posix()
    if allowed(k) and p.is_file() and not p.is_symlink():
     if not p.resolve().is_relative_to(base.resolve()):raise ValueError('escape')
     if p.stat().st_size>MAX:raise ValueError('large object needs review')
     yield k,p
def head(root):
 try:return subprocess.check_output(['git','-C',str(root),'rev-parse','HEAD'],timeout=4,stderr=subprocess.DEVNULL,text=True).strip()
 except Exception:return (root/'VERSION').read_text().strip() if (root/'VERSION').is_file() else 'unversioned'
def stash(store,d,b):
 if not DIGEST.fullmatch(d) or digest(b)!=d:raise ValueError('digest mismatch')
 store.mkdir(parents=True,exist_ok=True)
 p=store/d
 if p.is_symlink():raise ValueError('symlink')
 if p.exists():
  if digest(p.read_bytes())!=d:raise ValueError('corrupt local object')
  return False
 # Pace new durable writes, including initial seeding. Existing hashes need no write.
 if store.name=='objects':
  if shutil.disk_usage(store).free<512*1024**2:raise OSError('low disk reserve')
  time.sleep(.095+len(b)/(8*1024**2))
 t=store/(uid()+'.tmp')
 with t.open('xb') as f:f.write(b);f.flush();os.fsync(f.fileno())
 os.replace(t,p);return True
def queue(root=ROOT,state=None):
 state=state or home();q=state/'queue';store=q/'objects'
 files={}
 for name,path in candidates(root,state/'outbox'):
  b=path.read_bytes();clean(name,b);d=digest(b);stash(store,d,b);files[name]=d
 if len(files)!=len(set(n.casefold() for n in files)):raise ValueError('case collision')
 version=head(root)
 prev=(q/'latest').read_text() if (q/'latest').exists() else None
 if prev:
  prior=json.loads((q/'manifests'/prev).read_bytes())
  if files==prior['files'] and version==prior['revision']:return prev
 data=dict(schema=1,revision=version,created=time.time(),previous=prev,files=files)
 b=encode(data).encode();idx=digest(b);stash(q/'manifests',idx,b)
 t=q/uid();t.write_text(idx);t.replace(q/'latest')
 return idx
def validate(b,d):
 if len(b)>MAX or digest(b)!=d:raise ValueError('bad manifest')
 data=json.loads(b);files=data['files']
 if data['schema']!=1 or not isinstance(files,dict) or len(files)>12000 or len(files)!=len(set(n.casefold() for n in files)):raise ValueError('bad index')
 if data['previous'] is not None and not DIGEST.fullmatch(data['previous']):raise ValueError('chain')
 if any(not allowed(k) or not DIGEST.fullmatch(v) for k,v in files.items()):raise ValueError('bad file entry')
 return data
def pull(idx,fetch,root=ROOT):
 mirror=root/'server_mirror';archive=mirror/'objects';meta=mirror/'manifests'
 for p in (mirror,archive,meta,root/'sync_manifests'):
  if p.is_symlink() or not p.resolve().is_relative_to(root.resolve()):raise ValueError('unsafe mirror')
 pending=[];cursor=idx;seen=set();transferred=0
 while cursor:
  if not DIGEST.fullmatch(cursor) or cursor in seen or len(seen)>20000:raise ValueError('invalid revision chain')
  seen.add(cursor);f=meta/cursor
  if f.is_symlink():raise ValueError('symlink')
  b=f.read_bytes() if f.exists() else fetch('manifests',cursor)
  m=validate(b,cursor)
  if f.exists() and cursor!=idx:break
  pending.append((cursor,b,m));cursor=m['previous']
 changes=[]
 for rev,raw,m in reversed(pending):
  for name,d in m['files'].items():
   path=archive/d
   if path.is_symlink():raise ValueError('symlink')
   b=path.read_bytes() if path.exists() else fetch('objects',d)
   clean(name,b)
   if stash(archive,d,b):transferred+=len(b)
   if rev==idx:
    p=root/name
    if not p.resolve().is_relative_to(root.resolve()):raise ValueError('local escape')
    if not p.is_file():changes.append([name,'remote-only',d])
    elif digest(p.read_bytes())!=d:changes.append([name,'different · review both copies',d])
  stash(meta,rev,raw)
 info=dict(time=time.time(),latest=idx,manifests=len(pending),received_bytes=transferred,review=changes,action='mirror only')
 atomic(root/'sync_manifests'/(str(time.time_ns())+'-'+idx[:12]+'.json'),info)
 return info
def health():
 import psutil
 out=dict(revision=head(ROOT),platform=platform.system(),time=time.time(),load=psutil.cpu_percent(.15),memory=psutil.virtual_memory().percent,disk=psutil.disk_usage(str(home())).percent)
 for name in ['desk','paper','research','feed']:
  if not (home()/(name+'.sqlite')).exists():continue
  with closing(connect(name,True)) as c:
   out[name]=dict(heartbeat=get(c,'heartbeat'),mode=get(c,'mode'),account=get(c,'account'),events=events(c,limit=4),orders=rows(c,'SELECT status,COUNT(*) n,SUM(pnl) pnl FROM orders GROUP BY status'),errors=rows(c,"SELECT ts,service,kind FROM audit WHERE kind IN ('error','rejected') ORDER BY id DESC LIMIT 5"),pending=rows(c,"SELECT ts,content FROM knowledge WHERE status='pending' ORDER BY ts DESC LIMIT 5"))
 return out
def serve():
 # read-only protocol exposes allowlisted snapshots only
 q=home()/'queue'
 for line in sys.stdin.buffer:
  cmd=line.decode('ascii').strip().split()
  if cmd==['status']:b=encode(dict(status=health(),latest=(q/'latest').read_text() if (q/'latest').exists() else None)).encode()
  elif len(cmd)==2 and cmd[0] in ('objects','manifests') and DIGEST.fullmatch(cmd[1]):
   p=q/cmd[0]/cmd[1]
   if p.is_symlink() or not p.resolve().is_relative_to(q.resolve()):raise ValueError('path')
   b=p.read_bytes()
   if digest(b)!=cmd[1]:raise ValueError('corruption')
  else:raise ValueError('request')
  sys.stdout.buffer.write(str(len(b)).encode()+b'\n'+b);sys.stdout.buffer.flush()
def ssh_args(config):
 user=config['ssh_user'];host=config['ssh_alias']
 if user in ('root','admin','administrator') or not re.fullmatch('[a-z][a-z0-9_-]{0,30}',user) or not re.fullmatch('[A-Za-z0-9][A-Za-z0-9.-]{0,127}',host):raise ValueError('invalid dedicated account or host')
 if config['remote_root']!='/opt/kitt/current' or config['state']!='/var/lib/kitt':raise ValueError('unrecognized server layout')
 return ['ssh','-T','-o','BatchMode=yes','-o','StrictHostKeyChecking=yes','-o','ForwardAgent=no','-o','ClearAllForwardings=yes','-o','PasswordAuthentication=no','-o','ConnectTimeout=8','-o','ServerAliveInterval=10','-o','ServerAliveCountMax=2',user+'@'+host,'cd /opt/kitt/current && KITT_STATE=/var/lib/kitt .venv/bin/python -m deployment.mirror serve']
def sync():
 path=ROOT/'SERVER_CONNECTION.local.json'
 cfg=json.loads((path if path.exists() else ROOT/'SERVER_CONNECTION.json').read_text('utf-8-sig'))
 if cfg.get('enabled') is not True:print('VPS offline. No configured SSH target. Local studies and simulation remain available.');return
 with subprocess.Popen(ssh_args(cfg),stdin=subprocess.PIPE,stdout=subprocess.PIPE) as p:
  def fetch(*parts):
   p.stdin.write((' '.join(parts)+'\n').encode());p.stdin.flush()
   size=int(p.stdout.readline(12))
   if not 0<=size<=MAX:raise ValueError('unexpected transfer size')
   b=p.stdout.read(size)
   if len(b)!=size:raise IOError('interrupted transfer')
   return b
  try:
   data=json.loads(fetch('status'))
   print(json.dumps(data['status'],indent=2,ensure_ascii=True))
   if data['latest']:
    info=pull(data['latest'],fetch);print('Copied',info['received_bytes'],'bytes · review',len(info['review']),'entries in sync_manifests')
   else:print('No queued snapshots. Check server timer.')
  finally:p.stdin.close()
  if p.wait(timeout=10):raise RuntimeError('SSH failed')
if __name__=='__main__':
 op=sys.argv[1]
 if op=='queue':print(queue())
 elif op=='serve':serve()
 elif op=='health':print(json.dumps(health(),indent=2))
 elif op=='pull':sync()
 else:raise ValueError('unknown operation')
