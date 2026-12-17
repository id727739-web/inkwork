"""Private presentation only. No imports from financial workers except explicit control command."""
import asyncio,collections,hashlib,hmac,os,secrets,socket,time,sqlite3
from pathlib import Path
import psutil
from fastapi import FastAPI,HTTPException,Request,WebSocket
from fastapi.responses import JSONResponse,FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel,ConfigDict,Field
from backend.store import *
from gemini_workers.advisor import spent,comparison
from trading_engine.engine import control
from starlette.middleware.trustedhost import TrustedHostMiddleware
from contextlib import closing
BASE=ROOT/'frontend/dist'
ORIGIN=os.environ.get('KITT_ORIGIN','http://127.0.0.1:8765')
app=FastAPI(docs_url=None,redoc_url=None,openapi_url=None)
from urllib.parse import urlparse
app.add_middleware(TrustedHostMiddleware,allowed_hosts=[urlparse(ORIGIN).hostname])
sessions={};bucket=collections.defaultdict(collections.deque)
def rate(key,n):
 now=time.monotonic();q=bucket[key]
 while q and q[0]<now-60:q.popleft()
 if len(q)>=n:raise HTTPException(429,'slow down')
 q.append(now)
def valid(req):
 token=req.cookies.get('kitt','')
 return sessions.get(token,0)>time.time()
@app.middleware('http')
async def guard(req:Request,call):
 if req.method=='POST' and req.headers.get('origin')!=ORIGIN:return JSONResponse({},403)
 if req.url.path.startswith('/api/') and req.url.path not in ('/api/session','/api/health') and not valid(req):return JSONResponse({},401)
 if req.method=='POST' and ('transfer-encoding' in req.headers or 'content-length' not in req.headers):return JSONResponse({},411)
 size=req.headers.get('content-length','0')
 if not size.isdecimal() or len(size)>6 or int(size)>8192:return JSONResponse({},413)
 response=await call(req)
 response.headers.update({'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; connect-src 'self' "+ORIGIN.replace('http','ws',1)+"; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",'Referrer-Policy':'no-referrer','Cache-Control':'no-store' if req.url.path.startswith('/api/') else 'private, max-age=60'})
 return response
class Login(BaseModel):
 model_config=ConfigDict(extra='forbid')
 key:str=Field(max_length=128,min_length=24)
@app.post('/api/session')
async def login(req:Request,body:Login):
 rate(('login',req.client.host),15)
 path=home()/'login.sha256'
 if not path.is_file() or time.time()-path.stat().st_mtime>300 or not hmac.compare_digest(path.read_text().strip(),hashlib.sha256(body.key.encode()).hexdigest()):raise HTTPException(403)
 path.unlink()
 for k,expiry in list(sessions.items()):
  if expiry<=time.time():sessions.pop(k)
 token=secrets.token_urlsafe(32);sessions[token]=time.time()+12*3600
 res=JSONResponse({'ok':True});res.set_cookie('kitt',token,httponly=True,samesite='strict',secure=ORIGIN.startswith('https'),max_age=43200)
 return res
@app.get('/api/health')
def health(challenge:str=''):
 import re
 secret=os.getenv('KITT_INSTANCE')
 if secret and re.fullmatch('[a-f0-9]{32}',challenge):
  return {'status':'ok','proof':hmac.digest(secret.encode(),challenge.encode(),'sha256').hex()}
 return {'status':'ok'}
@app.post('/api/logout')
async def logout(req:Request):
 sessions.pop(req.cookies['kitt'],None)
 res=JSONResponse({'ok':True});res.delete_cookie('kitt');return res
@app.post('/api/control/{command}')
def controls(command:str,req:Request):
 if command not in ('start','stop','pause','resume','reset-stop'):raise HTTPException(404)
 if command!='stop':rate(('control',req.client.host),20)
 global cache
 with closing(connect()) as c:
  try:
   result=control(c,command);cache=(0,None);return dict(mode=result)
  except ValueError as e:raise HTTPException(409,str(e))
@app.post('/api/research')
def research(req:Request):
 rate(('research',req.client.host),5)
 with closing(connect('research')) as c:
  key=uid()
  with tx(c):
   remember(c,'operator','1','Request a local shadow experiment',dict(trace=key,approved=False,capabilities=[51,52,53]))
   log(c,key,'Research','review requested')
  atomic(home()/'outbox'/f'{key}-job.json',dict(job='local-shadow-evaluation',source=key,approved=False,version=1))
 return {'id':key,'status':'queued for review'}
@app.get('/api/trace/{trace}')
def trace_detail(trace:str):
 if len(trace)>64:raise HTTPException(404)
 with closing(connect(readonly=True)) as c:return events(c,trace,100)[::-1]
@app.get('/api/audit')
def audit(before:int=9223372036854775807):
 with closing(connect(readonly=True)) as c:return rows(c,'SELECT * FROM audit WHERE id<? ORDER BY id DESC LIMIT 100',(before,))
@app.get('/api/report/{name}')
def report(name:str):
 if name not in ('lab','academy','benchmark','visual','acceptance'):raise HTTPException(404)
 path=ROOT/'reports'/(name+'.json')
 if not path.is_file():return {}
 return FileResponse(path)
@app.get('/api/team/{worker}')
def evaluation(worker:str):
 import re
 path=ROOT/'reports/workforce_evaluation/team.json'
 if not re.fullmatch('K-[0-9]{4}',worker) or not path.is_file():return {}
 return json.loads(path.read_bytes())['evaluations'].get(worker,{})
@app.get('/api/sync-status')
def sync_status():
 files=sorted((ROOT/'sync_manifests').glob('*.json'))
 if not files:return {'status':'No Desktop receipt on this host'}
 obj=json.loads(files[-1].read_bytes())
 return dict(status='Mirror received',time=obj.get('time'),pending=len(obj.get('review',[])))
@app.get('/api/search')
def search(q:str):
 q=q.strip()[:80]
 if not q:return []
 with closing(connect('research',True)) as c:items=retrieve(c,q,8)
 with closing(connect(readonly=True)) as c:items+=rows(c,'SELECT * FROM orders WHERE instr(client,?)>0 ORDER BY ts DESC LIMIT 8',(q,))
 return items
def state():
 now=time.time();net=psutil.net_io_counters();memory=psutil.virtual_memory();disk=psutil.disk_usage(str(home()))
 out=dict(ts=now,simulation=True,version='0.1.0',health=dict(cpu=psutil.cpu_percent(),memory=memory.used,total=memory.total,disk=disk.percent,received=net.bytes_recv,sent=net.bytes_sent,uptime=now-psutil.boot_time()),provider='not configured',cost=0,paper=None,feed=None,feedBars=[],news=[],forecasts=[],research=[],evaluations={},charges=[])
 with closing(connect(readonly=True)) as c:
  c.execute('BEGIN')
  out.update({k:get(c,k) for k in ('mode','heartbeat','account','initial','seq','edge','pending')})
  out.update(bars=rows(c,'SELECT * FROM bars ORDER BY seq DESC LIMIT 90')[::-1],curve=rows(c,'SELECT * FROM history ORDER BY seq DESC LIMIT 200')[::-1],orders=rows(c,'SELECT * FROM orders ORDER BY ts DESC LIMIT 50'),events=events(c,limit=35))
  c.rollback()
 for db in ('feed','paper','research'):
  if not (home()/(db+'.sqlite')).exists():continue
  try:
   with closing(connect(db,True)) as c:
    if db=='feed':
     out['feed']=get(c,'quote');out['feedHeartbeat']=get(c,'heartbeat')
     out['feedBars']=rows(c,'SELECT * FROM bars ORDER BY ts DESC LIMIT 120')[::-1]
    elif db=='paper':out['paper']=dict(account=get(c,'account'),heartbeat=get(c,'heartbeat'),orders=rows(c,'SELECT * FROM orders ORDER BY ts DESC LIMIT 10'),problem=get(c,'problem'),partial=get(c,'partial'),broker=get(c,'broker') or {})
    else:
     stamp=get(c,'heartbeat',0)
     out.update(shadow=get(c,'shadow'),researchHeartbeat=stamp,news=rows(c,'SELECT * FROM news ORDER BY published DESC LIMIT 12'),forecasts=rows(c,'SELECT * FROM forecasts ORDER BY ts DESC LIMIT 20'),cost=spent(c)/1e6,provider=get(c,'provider','not configured') if now-stamp<90 else 'offline',research=events(c,limit=12),charges=rows(c,'SELECT model, SUM(tokens) tokens,SUM(COALESCE(actual,held)) micro,COUNT(*) n,AVG(latency) seconds FROM charges GROUP BY model'),evaluations=comparison(c))
  except sqlite3.Error:out[db+'Error']='temporarily unavailable'
 a=out.get('account') or {}
 last=(out.get('bars') or [{}])[-1]
 mark=float(last.get('c') or 0)
 cash=float(a.get('cash') or 0);qty=float(a.get('qty') or 0)
 quote=out.get('feed') or {}
 received=float(quote.get('received') or quote.get('ts') or 0)
 feed_live=bool(quote) and now-received<=15
 feed_configured=os.getenv('KITT_MARKET_FEED')=='YES'
 paper_configured=os.getenv('KITT_PAPER_CONFIGURED')=='YES'
 operator=(os.getenv('KITT_OPERATOR_NAME','CEO').strip() or 'CEO')[:40]
 paper=out.get('paper')
 paper_heartbeat=float(paper.get('heartbeat') or 0) if paper else 0.
 paper_connected=bool(paper and now-paper_heartbeat<12)
 broker=(paper or {}).get('broker') or {}
 broker_at=float(broker.get('fetched') or 0) if broker else 0.
 broker_live=bool(broker.get('account')) and now-broker_at<20
 out['operator']=dict(name=operator,role='CEO',scope='Local KITT operator')
 out['market']=dict(engine='KITT-SIM synthetic',source=quote.get('source') if quote else 'Synthetic',symbol=quote.get('asset','SPY'),feedConfigured=feed_configured,feedLive=feed_live,quote=quote or None)
 out['accounts']={
  'operator':out['operator'],
  'fake':dict(id='simulation',label='Fake money',kind='local simulation',initial=out.get('initial',15.),cash=cash,qty=qty,basis=float(a.get('basis') or 0),equity=cash+qty*mark,realized=float(a.get('realized') or 0),mode=out.get('mode'),engineMarket='KITT-SIM synthetic',alpacaFeed=out['market'],paperConfigured=paper_configured),
  'real':dict(id='live',label='Real money',enabled=False,status='locked',reason='Live-money trading is disabled. KITT never connects to a live Alpaca account or places real orders. Use fake money or the optional Alpaca paper gateway.',liveConnection='disabled'),
  'paper':dict(configured=paper_configured,connected=paper_connected,brokerLive=broker_live,account=broker.get('account') if broker else None,positions=broker.get('positions',[]) if broker else [],orders=broker.get('orders',[]) if broker else [],clock=broker.get('clock') if broker else None,updatedAt=broker_at or None,ledger=paper.get('account') if paper else None,ledgerOrders=paper.get('orders',[]) if paper else [],heartbeat=paper_heartbeat or None,problem=paper.get('problem') if paper else None)
 }
 return out
# Bound optional presentation traffic. Under contention the UI may lag while risk processing continues.
PUSH_INTERVAL=max(1.5,min(15.,float(os.getenv('KITT_PUSH_SECONDS','2.5'))))
cache=(0,None)
lock=asyncio.Lock()
async def snapshot():
 global cache
 async with lock:
  if time.monotonic()-cache[0]>min(2.,PUSH_INTERVAL*.65) or cache[1] is None:cache=(time.monotonic(),await asyncio.to_thread(state))
  return cache[1]
@app.get('/api/state')
async def status(req:Request):
 rate(('state',req.client.host),120)
 return await snapshot()
connections=0
@app.websocket('/api/live')
async def stream(ws:WebSocket):
 global connections
 if ws.headers.get('origin')!=ORIGIN or not valid(ws) or connections>=6:
  await ws.close(code=1008);return
 connections+=1
 try:
  await ws.accept()
  while valid(ws):
   await asyncio.wait_for(ws.send_json(await snapshot()),timeout=3)
   await asyncio.sleep(PUSH_INTERVAL)
  await ws.close(code=1008)
 except Exception:pass
 finally:connections-=1
if BASE.is_dir():app.mount('/',StaticFiles(directory=str(BASE),html=True),name='site')

