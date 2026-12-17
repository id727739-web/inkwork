"""Isolated simulation timing, no external traffic or live ledger. Supports a Linux stdlib run."""
import time,os,json,sys,tempfile,statistics,platform,subprocess,threading,hashlib,random,urllib.request,shutil,contextlib,socket
from pathlib import Path
from backend.store import *
from trading_engine.engine import Engine
def pct(x,q):return round(sorted(x)[int((len(x)-1)*q)],4)
def compact(data):
 return {f'p{q}':pct(data,q/100) for q in (50,95,99)}|dict(n=len(data),maximum=round(max(data),4))
def sample(e,n):
 data=[];orders=[];start=time.perf_counter();cpu=time.process_time()
 tick=get(e.c,'heartbeat');tick=tick if tick else time.time()-120000
 for _ in range(n):
  tick+=1
  pending=get(e.c,'pending')
  t=time.perf_counter_ns()
  e.tick(tick)
  ms=(time.perf_counter_ns()-t)/1e6
  data.append(ms)
  if pending:orders.append(ms)
 elapsed=time.perf_counter()-start
 return data,orders,dict(seconds=round(elapsed,4),process_core_percent=round((time.process_time()-cpu)/elapsed*100,2))
def linux():
 import resource
 with tempfile.TemporaryDirectory() as tmp:
  os.environ['KITT_STATE']=tmp
  c=connect();e=Engine(c);sample(e,300)
  d,t,m=sample(e,12000)
  print(json.dumps(dict(system=platform.platform(),tick_ms=compact(d),settlement_tick_ms=compact(t),metrics=m,max_rss_kib=resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,integrity=c.execute('PRAGMA integrity_check').fetchone()[0],orders=c.execute('SELECT COUNT(*) FROM orders').fetchone()[0])))
  c.close()
def load(kind):
 import psutil
 if sys.platform=='win32':psutil.Process().nice(psutil.BELOW_NORMAL_PRIORITY_CLASS)
 if kind=='sync':
  from deployment.mirror import queue,pull
  mirror=home()/'replica';mirror.mkdir(exist_ok=True)
  def fetch(k,d):return (home()/'queue'/k/d).read_bytes()
 while True:
  if kind=='sync':
   idx=queue();pull(idx,fetch,mirror);time.sleep(.4)
  if kind=='download':
   for i in range(1,164):
    with urllib.request.urlopen(os.environ['KITT_ORIGIN']+'/directory/'+str(i)+'.json',timeout=4) as r:r.read()
    time.sleep(.09)
  if kind=='export':
   with contextlib.closing(connect(readonly=True)) as c:
    atomic(home()/'outbox/stats.json',rows(c,'SELECT * FROM audit ORDER BY id DESC LIMIT 2000'))
   time.sleep(.13)
  if kind=='pressure':
   memory=bytearray(96*1024*1024)
   for i in range(110):hashlib.sha256(memory).digest()
def windows():
 from playwright.sync_api import sync_playwright
 import psutil
 from backend.launch import issue
 with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
  with socket.socket() as test:
   test.bind(('127.0.0.1',0));port=test.getsockname()[1]
  origin='http://127.0.0.1:'+str(port)
  os.environ.update(KITT_STATE=tmp,KITT_ORIGIN=origin)
  c=connect();e=Engine(c);sample(e,350)
  r=connect('research');init(r);r.close()
  def spawn(*args):
   env={k:v for k,v in os.environ.items() if not any(w in k for w in ('GEMINI','APCA','ALLOW_PAPER','ALLOW_PAID'))}
   return subprocess.Popen([sys.executable,'-m',*args],cwd=ROOT,env=env,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0),stdout=subprocess.DEVNULL,stderr=None)
  api=spawn('uvicorn','backend.api:app','--host','127.0.0.1','--port',str(port),'--no-access-log')
  b=pw.chromium.launch(channel='chromium',headless=True,args=['--enable-gpu'])
  extra=None;p=None
  report=dict(system=platform.platform(),note='Isolated accelerated synthetic engine, WAL FULL, wall time including transaction. No vendor quote freshness or broker acknowledgement available. Per-scenario time series interleaved with adjacent closed-view samples. One desktop, no VPS inference.',cases={})
  try:
   for _ in range(50):
    try:
     with urllib.request.urlopen(origin+'/api/health',timeout=.4) as resp:break
    except Exception:time.sleep(.12)
   for kind in (['download','population','sync','export'] if 'recheck' in sys.argv else ['closed','dashboard','ultra','download','population','sync','export','interrupted','pressure','crashed']):
    if p:p.close();p=None
    if extra:extra.terminate();extra.wait();extra=None
    sample(e,200)
    ref,_,_=sample(e,1300)
    if kind in ('dashboard','ultra','population','interrupted','crashed'):
     p=b.new_page(viewport=dict(width=1220,height=820));p.goto(issue())
     if kind=='dashboard':p.locator('nav button').nth(1).click();p.locator('.chart.large').wait_for()
     else:
      p.locator('nav button').nth(2).click()
      if kind=='ultra':
       p.locator('button[aria-label="Settings"]').click();p.locator('.options select').first.select_option('4');p.locator('button[aria-label="Close panel"]').click()
      p.get_by_role('button',name='Trading',exact=True).click()
      p.locator('.viewport.ready[data-room="112"]').wait_for()
      p.wait_for_timeout(1450)
      if kind=='interrupted':p.context.set_offline(True)
      if kind=='crashed':api.kill();api.wait()
    elif kind!='closed':extra=spawn('tools.bench','load',kind);time.sleep(.45)
    sample(e,180)
    data,orders,m=sample(e,2400)
    if extra and extra.poll() is not None:raise RuntimeError('load failed '+kind)
    m['engine_rss_mib']=round(psutil.Process().memory_info().rss/2**20,2)
    if api.poll() is None:m['api_rss_mib']=round(sum(proc.memory_info().rss for proc in [psutil.Process(api.pid),*psutil.Process(api.pid).children(recursive=True)])/2**20,2)
    if p and p.locator('.perf').count():m['graphics']=p.locator('.perf').inner_text()
    if p:p.close();p=None
    if extra:extra.terminate();extra.wait();extra=None
    sample(e,160)
    ref2,_,_=sample(e,1300)
    change=round(100*(pct(data,.95)/pct(ref+ref2,.95)-1),2)
    report['cases'][kind]=dict(tick_ms=compact(data),closed_ms=compact(ref+ref2),delta_p95_percent=change,within_5_percent=change<=5,settlement_tick_ms=compact(orders),**m)
    atomic(ROOT/('reports/benchmark-recheck.json' if 'recheck' in sys.argv else 'reports/benchmark.json'),report)
    print(kind,pct(data,.95),change,flush=True)
   report.update(integrity=c.execute('PRAGMA integrity_check').fetchone()[0],steps=get(c,'seq'),orders=c.execute('SELECT COUNT(*) FROM orders').fetchone()[0])
   atomic(ROOT/('reports/benchmark-recheck.json' if 'recheck' in sys.argv else 'reports/benchmark.json'),report)
  finally:
   if extra:extra.terminate();extra.wait()
   if api.poll() is None:api.terminate();api.wait()
   b.close();c.close()
if __name__=='__main__':
 if 'linux' in sys.argv:linux()
 elif 'load' in sys.argv:load(sys.argv[-1])
 else:windows()
