"""Local Linux replay. File service, dashboard reader and client share the second logical CPU."""
from tools.bench import compact,sample
from tools.linux_load import constrain,reader
from backend.store import ROOT,connect
from trading_engine.engine import Engine
import os,json,platform,resource,tempfile,multiprocessing as mp,threading,shutil,http.client,functools
from http.server import HTTPServer,SimpleHTTPRequestHandler
from pathlib import Path
class Quiet(SimpleHTTPRequestHandler):
 protocol_version='HTTP/1.1'
 def log_message(self,*args):pass
def serve(core,path,done,flag,stats):
 constrain(core,256);os.nice(10)
 assets=['atlas.png','t0_0.bin','t0_0.png','t-3_3.bin','t-3_3.png','t-2_2.bin','t-2_2.png']
 server=HTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(path)))
 th=threading.Thread(target=server.serve_forever,args=(.01,),daemon=True);th.start()
 conn=http.client.HTTPConnection(*server.server_address,timeout=10)
 size=requests=0
 try:
  while not done.is_set():
   for a in assets:
    conn.request('GET','/'+a)
    r=conn.getresponse();assert r.status==200
    while part:=r.read(65536):
     size+=len(part);flag.set()
     if done.wait(len(part)/(8*1024**2)):break
    if done.is_set():
     r.read()  # Drain the final response before closing the keep-alive connection.
     break
    requests+=1
 finally:
  conn.close();server.shutdown();server.server_close()
  stats.send(dict(bytes=size,requests=requests,rss_kib=resource.getrusage(resource.RUSAGE_SELF).ru_maxrss));stats.close()
def execute():
 cores=sorted(os.sched_getaffinity(0))[:2]
 assert len(cores)==2
 ctx=mp.get_context('fork')
 with tempfile.TemporaryDirectory() as tmp:
  os.environ['KITT_STATE']=tmp
  p=Path(tmp)/'dubai'
  shutil.copytree(ROOT/'frontend/dist/dubai',p)
  constrain(cores[0],256)
  db=connect();e=Engine(db);sample(e,1800)
  results={'closed':[],'stream':[]};runs=[]
  for mode in ['closed','stream','stream','closed']*2:
   if mode=='stream':
    done=ctx.Event();a=ctx.Event();b=ctx.Event()
    incoming,outgoing=ctx.Pipe(False)
    children=[ctx.Process(target=reader,args=(cores[1],done,a)),ctx.Process(target=serve,args=(cores[1],p,done,b,outgoing))]
    for child in children:child.daemon=True;child.start()
    assert a.wait(10) and b.wait(10)
   sample(e,300);data,orders,meta=sample(e,6500)
   results[mode].extend(data)
   if mode=='stream':
    done.set()
    for child in children:child.join(10);assert child.exitcode==0
    meta['http']=incoming.recv()
   runs.append(dict(mode=mode,ticks=compact(data),submission=compact(orders),**meta))
  integrity=db.execute('PRAGMA integrity_check').fetchone()[0];db.close()
  summary={key:compact(all_ms) for key,all_ms in results.items()}
  delta=round(100*(summary['stream']['p95']/summary['closed']['p95']-1),2)
  print(json.dumps(dict(system=platform.platform(),method='Local Linux, ABBA twice. Synthetic engine isolated to one logical CPU. 10 Hz SQLite snapshot, 8 MiB/s loopback HTTP tile reads and server share a second logical CPU. 256 MiB address space per engine and HTTP process, 192 MiB for reader. No remote, graphics or paper broker.',cores=cores,runs=runs,summary=summary,delta_p95_percent=delta,within_5_percent=delta<=5,engine_rss_kib=resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,integrity=integrity)))
if __name__=='__main__':execute()
