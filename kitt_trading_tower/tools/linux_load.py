"""WSL or Linux isolated replay with two logical CPUs, bounded address space, no broker calls."""
from tools.bench import *
import resource,multiprocessing as mp
def constrain(core,limit):
 os.sched_setaffinity(0,{core})
 resource.setrlimit(resource.RLIMIT_AS,(limit*2**20,limit*2**20))
def reader(core,done,flag):
 constrain(core,192);os.nice(10)
 c=connect(readonly=True);flag.set()
 while not done.is_set():
  snap={}
  c.execute('BEGIN')
  try:
   for name,col,limit in [('bars','seq',90),('orders','ts',50),('history','seq',200),('audit','id',35)]:
    snap[name]=rows(c,f'SELECT * FROM {name} ORDER BY {col} DESC LIMIT {limit}')
   snap['account']=get(c,'account')
  finally:c.rollback()
  b=encode(snap).encode()
  hashlib.sha256(b).hexdigest()
  done.wait(.1)
 c.close()
def execute():
 cores=sorted(os.sched_getaffinity(0))[:2]
 if len(cores)<2:raise RuntimeError('requires two available logical CPUs')
 ctx=mp.get_context('fork');constrain(cores[0],256)
 with tempfile.TemporaryDirectory() as tmp:
  os.environ['KITT_STATE']=tmp
  c=connect();e=Engine(c);sample(e,1800)
  results={'closed':[],'readers':[]};all_stats=[]
  for i in range(4):
   for label in (['closed','readers'] if i%2==0 else ['readers','closed']):
    if label=='readers':
     done=ctx.Event();flag=ctx.Event()
     child=ctx.Process(target=reader,args=(cores[1],done,flag));child.start()
     if not flag.wait(5):raise RuntimeError('reader start')
    sample(e,300);data,orders,meta=sample(e,4000);results[label].extend(data)
    if label=='readers':
     done.set();child.join(timeout=10)
     if child.exitcode!=0:raise RuntimeError('reader failed')
    all_stats.append(dict(kind=label,latency=compact(data),submission_ticks=compact(orders),**meta))
  c.close()
  summary={key:compact(values) for key,values in results.items()}
  change=round(100*(summary['readers']['p95']/summary['closed']['p95']-1),2)
  record=dict(host=platform.platform(),platform=platform.python_version(),method='Local Linux isolated cores. Synthetic simulation with 256 MiB address space. Auxiliary SQLite snapshot reader capped at 192 MiB, 10 Hz. ABBA order repeated twice. No remote or broker path.',affinity=cores,runs=all_stats,summary=summary,delta_p95_percent=change,passed=change<=5,rss_kib=resource.getrusage(resource.RUSAGE_SELF).ru_maxrss)
  print(json.dumps(record))
if __name__=='__main__':execute()
