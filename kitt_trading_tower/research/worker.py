"""Independent, low priority. No imported UI code. No API billing without explicit enablement."""
from backend.store import *
from research.online import learn
from gemini_workers.advisor import analyze,Google,evaluate,comparison,spent
from news.collector import fed,ingest,alpaca
import psutil,statistics
def report(c,d):
 today=day();account=get(d,'account',{})
 stats=rows(d,"SELECT status,COUNT(*) orders,SUM(pnl) pnl,SUM(cost) fees FROM orders WHERE ts>=? GROUP BY status",(time.time()-86400,))
 closed=rows(d,"SELECT pnl FROM orders WHERE status='filled' AND side='sell' ORDER BY ts DESC LIMIT 100")
 problems=rows(c,"SELECT ts,service,kind FROM audit WHERE kind='error' ORDER BY id DESC LIMIT 10")
 pnl=sum(r['pnl'] for r in closed)
 advice='Test higher turnover penalties and require wider separation' if pnl<0 else 'Check lag and spread sensitivity on new observations'
 out=dict(ts=time.time(),version=1,source='offline simulation',account=account,orders_24h=stats,model_scores=comparison(c),last_100_exits=pnl,issues=problems,proposal=advice,status='pending',cost_micro_usd=spent(c))
 with tx(c):
  key=remember(c,'simulation daily report','1',advice,dict(out,capabilities=[51,53,68,96],confidence='pending review',strategy='dual-6-24/v1'))
  log(c,key,'Research','daily report',date=today,proposal=advice)
  put(c,'reported',today)
 atomic(home()/'outbox'/f'{today}-summary.json',out)
 atomic(home()/'outbox'/f'{today}-job.json',dict(job='local-shadow-evaluation',source=key,approved=False,version=1))
 return out
def cycle(c,d):
 if psutil.virtual_memory().percent>=88 or psutil.cpu_percent()>92:return
 now=time.time()
 learn(c,d)
 if get(c,'reported')!=day():report(c,d)
 if os.getenv('KITT_NEWS')=='YES' and now-get(c,'news_check',0)>1800:
  put(c,'news_check',now)
  for source in [fed]+([alpaca] if os.getenv('KITT_APCA_PAPER_KEY') else []):
   try:ingest(c,source())
   except Exception as e:log(c,uid(),'News','error',category=type(e).__name__)
 if (home()/'feed.sqlite').exists():
  f=connect('feed',True)
  try:
   q=get(f,'quote')
   if q and 0<=now-q['ts']<=5:
    mark=(q['bid']+q['ask'])/2
    evaluate(c,q['asset'],mark,q['ts'])
    if os.getenv('KITT_ALLOW_PAID')=='YES' and now-get(c,'analysis_check',0)>300:
     put(c,'analysis_check',now)
     # Never forward licensed broker headlines or credential-bearing context.
     recent=rows(f,'SELECT c FROM bars WHERE symbol=? ORDER BY ts DESC LIMIT 25',(q['asset'],))
     context={'change':[round(a['c']/b['c']-1,6) for a,b in zip(recent,recent[1:]) if b['c']>0], 'official_headlines':rows(c,"SELECT title,published FROM news WHERE source='Federal Reserve' AND retrieved<=? ORDER BY published DESC LIMIT 3",(now,)),'research':[v['content'][:160] for v in retrieve(c,'trend',2)]}
     # Require separate permission for provider processing of quoted market data.
     if os.getenv('KITT_ALLOW_DATA_TO_GEMINI')=='YES':
      try:
       put(c,'provider','processing')
       analyze(c,Google(),q['asset'],mark,context)
       put(c,'provider','awaiting request')
      except Exception as e:
       put(c,'provider','budget exhausted' if 'budget exhausted' in str(e) else 'offline')
       log(c,uid(),'Oracle','error',category=type(e).__name__)
  finally:f.close()
 put(c,'heartbeat',time.time())
def run():
 c=connect('research');init(c);d=connect(readonly=True)
 while True:
  try:cycle(c,d)
  except Exception as e:log(c,uid(),'Research','error',category=type(e).__name__)
  time.sleep(20)
if __name__=='__main__':run()

