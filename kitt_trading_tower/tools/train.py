from backend.store import *
from backtesting.lab import *
import csv,hashlib
def train(file=ROOT/'research/ecb.csv'):
 with file.open() as f:data=list(csv.DictReader(f))
 assert all(a['date']<b['date'] for a,b in zip(data,data[1:]))
 p=[float(row['EURUSD']) for row in data]
 a=len(p)*3//5;b=len(p)*4//5
 digest=hashlib.sha256(file.read_bytes()).hexdigest()
 history=ROOT/'training_results';history.mkdir(exist_ok=True)
 seen=any(digest in f.name for f in history.glob('*.json'))
 report={'source':'ECB · observation scenarios, USD per EUR · not execution prices','sha256':digest,'generated':time.time(),'first':data[0]['date'],'last':data[-1]['date'],'sample':len(p),'validation_start':data[a]['date'],'evaluation_start':data[b]['date'],'reuse':'previously evaluated' if seen else 'first recorded evaluation','version':'1.0','assumptions':asdict(Friction()),'strategies':{},'role':'shadow lab only'}
 report['local']=local_model(p)
 report['walk']=walk(p[:b]);report['correlations']={};report['regimes']={}
 baseline=series(p,'trend')
 for kind in ['cash','hold','trend','cross','momentum','slices','breakout','reversion','vol','regime','ensemble']:
  s=series(p,kind)
  report['correlations'][kind]={'signal':corr(baseline[a:b],s[a:b]),'conflicts':sum(i!=j for i,j in zip(baseline[a:b],s[a:b])),'both_long':sum(i*j>0 for i,j in zip(baseline[a:b],s[a:b]))}
  tests={}
  for key,start,end,fr in [('train',0,a,Friction()),('validation',a,b,Friction()),('evaluation',b,len(p),Friction()),('stress',b,len(p),Friction(6,4,10,2,1,.6))]:
   result=simulate(p[start:end],s[start:end],fr)
   returns=result.pop('returns')
   if key=='evaluation':result['bootstrap']=stress(returns)
   tests[key]=result
  report['strategies'][kind]=tests
 report['sensitivity']={str(n):simulate(p[a:b],series(p,'trend',n)[a:b])['sharpe'] for n in (10,15,20,25,30,40,50,100)}
 for i in range(21,len(p)):
  name=regime(p[i-21:i])
  ag=report['regimes'].setdefault(name,{'n':0,'next_return_sum':0.})
  ag['n']+=1;ag['next_return_sum']+=p[i]/p[i-1]-1
 path=history/f'{digest}_{time.time_ns()}.json'
 atomic(path,report);atomic(ROOT/'reports/lab.json',report)
 c=connect('research');init(c)
 with tx(c):
  c.execute('INSERT INTO runs VALUES(?,?,?,?)',(uid(),time.time(),'chronological',encode(report)))
  remember(c,'ECB · derived observation study','1.0','Chronological research, no automatic promotion',dict(file=path.name,sha256=digest,capabilities=list(range(51,61)),confidence='unverified',outcome=report['local']['evaluation']))
  log(c,uid(),'Research','experiment recorded',scenarios=len(p),data=digest)
 c.close()
 print(path.name,len(data),report['local']['evaluation']['brier'],report['local']['naive']['brier'])
 return report
if __name__=='__main__':train()

