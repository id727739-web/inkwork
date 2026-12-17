"""Deterministic metadata, individual room packages and searchable workforce database."""
from pathlib import Path
import math,random,sqlite3,json,collections,itertools
from virtual_office.footprint import profile,perimeter
from backend.store import ROOT,atomic,encode
EXEC=[
 ('Prime','Executive Intelligence','organization and priorities','measured','#f2f6ff','#4cafff',152),
 ('Atlas','Strategy','challengers and comparisons','analytical','#273749','#ffcb63',143),
 ('Aegis','Risk','independent controls','direct','#2c343e','#fa665b',108),
 ('Oracle','Forecasting','calibration and uncertainty','probabilistic','#a4a8cc','#bc80f8',94),
 ('Nexus','Communication','information flow','concise','#254cca','#44e1ff',80),
 ('Architect','Engineering','software and deployment','technical','#c7d4da','#43658a',126),
 ('Sage','Research','evidence and validation','reflective','#eff7ed','#40cb82',100),
 ('Sentinel','Systems','health and anomalies','alert','#364453','#ed944d',135)]
CORE=['Gemini','ChatGPT','Claude','DeepSeek','Grok','Qwen','Llama','Mistral','Copilot']
COLORS=['#61bdfc','#9ef1da','#ffae59','#4d8cff','#e2f1ff','#ad84fc','#78dd9a','#ff7b51','#da73fb']
DIV=['Services','Market data','Technical analysis','Strategies','Laboratory','Learning','Management','News','Forecasting','Risk','Paper trading','Engineering','Systems','Advanced intelligence','Executive','Technical','Core']
SERVICE=['Engine','Market','Strategy','Strategy','Research','Research','Atlas','News','Oracle','Risk','Gateway','Engineering','Systems','Research','Portfolio','Systems','Oracle']
BOSSES=[1,5,2,2,7,7,1,5,4,3,2,6,8,7,1,8,1]
CATEGORIES={'Financial analyst':650,'Quantitative researcher':400,'Systems engineer':300,'Economic researcher':200,'Trading and risk specialist':200,'Scientist':150,'Security officer':100,'Hospitality associate':100,'Operations coordinator':200}
FIRST='Amara Amir Anja Arun Aya Ben Bilal Clara Dara David Elena Elias Emma Farah Finn Gabriel Hana Hassan Hugo Ines Ivan Jade Jia Joel Jonas Kai Karla Kenji Kiara Leila Lena Leo Lina Luis Luca Maia Malik Mara Mia Mira Nadia Nia Noah Nora Noor Omar Priya Quinn Rafael Rami Remi Ren Rhea Sam Sara Sofia Tara Theo Uma Yasmin Yuki Zara Zoe'.split()
LAST='Abbas Adler Ahn Ali Alonso Anders Aziz Bauer Bell Bennett Braun Brooks Carter Chandra Chen Costa Cruz Das Davis Diaz Dubois Ellis Evans Fischer Flores Ford Garcia Green Gupta Haddad Hahn Hall Hansen Hassan Hayashi Imani Ito Jackson Jain Jones Kapoor Keller Khan Kim Klein Lee Lin Liu Martin Meyer Miller Moreno Novak Park Patel Quinn Reyes Rossi Saleh Santos Schmidt Schneider Shah Silva Singh Tanaka Taylor Tran Wang White Wilson Wolf Wong Yamada Zhang'.split()
def division(n):
 if n<0:return 16
 return next(i for i,end in enumerate([10,20,30,50,60,70,80,90,100,110,120,130,140,150,154,163]) if n<=end)
def kind(n,key):
 if n<0:return 'reactor' if key=='B1-D' else 'pod' if 'B1-F'<=key<='B1-N' else 'network' if key in ['B1-E','B1-R','B1-W'] else 'tunnel' if key in ['B1-A','B1-B','B1-C','B1-Y'] else 'underground'
 if n in [1,2,43,76,123]:return 'lobby'
 if n in [8,38,39,122,153]:return 'cafe'
 if n in [124,125,148,154]:return 'observation'
 if n in [40,41,42,73,74,75,109,110,131,132,133,134,135,136,137,138] or n>=155:return 'technical'
 if n in [7,10,37,100,150,151]:return 'board'
 if n in [121,152]:return 'suite'
 if 11<=n<=20 or 101<=n<=120:return 'trading'
 if 51<=n<=80 or 91<=n<=99 or 141<=n<150:return 'lab'
 return 'office'
def lifts():
 zones=[(1,43),(43,76),(76,123),(123,154),(154,163)]
 return [dict(id=f'L{i+1:02}',kind='local' if i<45 else 'express' if i<53 else 'service' if i<56 else 'executive',stops=[str(x) for x in range(zones[i//9][0],zones[i//9][1]+1)] if i<45 else ['1','43','76','123','124','148','152','154'] if i<53 else [str(x) for x in range(1,164)] if i<56 else ['1','152','B1-A']) for i in range(57)]
def make():
 rng=random.Random(8282500)
 names=json.loads((ROOT/'office_assets/floors/names.json').read_text())
 elevators=lifts()
 caps=json.loads((ROOT/'knowledge/capabilities/registry.json').read_text())
 floors={}
 for i,(k,name) in enumerate(names.items()):
  n=int(k) if k.isdigit() else -1
  div=division(n);style=kind(n,k)
  group=3 if 41<=n<=50 else [9,0,1,2,5,5,9,4,5,6,7,9,9,5,8,9,9][div]
  profile_data=profile(n) if n>0 else dict(z=-40,top=-4,half=17,wings=[28]*3)
  floor=dict(id=k,name=name,division=DIV[div],type=style,service=SERVICE[div],level=n,seed=3000+i,accent=COLORS[(i*7+div)%len(COLORS)],caps=list(range(10*group+1,10*group+11)),geometry=profile_data,lights=3000+(i*137)%2500,pattern=i%7,staff=[],lifts=[l['id'] for l in elevators if k in l['stops']],assets=['envelope',style,'furniture','people'],objects=['workstation','lift','monitor','directory'],edges=[str(j) for j in (n-1,n+1) if 1<=j<=163] if n>0 else ['B1-'+chr(ord(k[-1])+j) for j in (-1,1) if 65<=ord(k[-1])+j<=89])
  if n<0:
   floor['lifts']=['L57'];floor['height']=36 if style=='reactor' else 14
   if style=='pod':
    idx=ord(k[-1])-70;floor.update(provider=CORE[idx],accent=COLORS[idx],machine=idx)
   floor['path']=['B1-A',k]
  else:
   floor['outline']=[[round(x,4),round(-y,4)] for x,y in perimeter(n)]
   floor['height']=round(profile_data['top']-profile_data['z'],5)
  if n in (1,2,43,76):floor['escalators']=[f'ES{j+1}' for j in range((1,2,43,76).index(n)*2,(1,2,43,76).index(n)*2+2)]
  floors[k]=floor
 staff=[]
 def person(name,role,category,k,boss,rank,**extras):
  i=len(staff)+1;floor=floors[k];r=random.Random(777+i);slot=len(floor['staff'])
  identity=f'K-{i:04}'
  appearance=dict(base=i%28,face=(i*17)%47,hair=(i//7)%14,tone=r.randrange(8),hairColor=r.randrange(9),height=round(1.59+.33*r.random(),3),build=round(.88+.28*r.random(),3),suit=r.randrange(16),tie=r.randrange(12),shoes=r.randrange(5),headset=r.randrange(6),accessory=r.randrange(12),walk=round(.85+.3*r.random(),3))
  data=dict(id=identity,name=name,role=role,category=category,floor=k,manager=f'K-{boss:04}' if boss else None,rank=rank,department=floor['name'],station=k+'-'+str(slot+1).zfill(2),slot=slot,seed=777+i,appearance=appearance,shift=i%3,offset=(i*179)%28800,breakChoice=r.choice(['tea','coffee','stretch','terrace','notes']),voice=r.choice(['brief','precise','warm','formal','reflective']),personality=r.choice(['curious','methodical','practical','sociable','observant']),experience=r.randrange(1,23),contributions=[],capabilities=floor['caps'] if rank<5 else r.sample(floor['caps'],3),service=floor['service'],monitors=1+r.randrange(3))
  data.update(extras)
  floor['staff'].append(identity);staff.append(data);return i
 for j,(name,job,focus,voice,shell,accent,f) in enumerate(EXEC):
  person('Gemini '+name,'Chief '+job+(' Officer' if j else ''),'Gemini',str(f),1 if j else None,1,focus=focus,voice=voice,shell=shell,accent=accent)
 leaders=[]
 for j,d in enumerate(DIV):
  k=next(k for k,f in floors.items() if f['division']==d)
  leaders.append(person('Gemini D-'+str(j+1).zfill(2),d+' director','Gemini',k,BOSSES[j],2))
 for k in [str(i) for i in range(1,164)]+['B1-W']:
  f=floors[k];boss=person('Gemini L-'+k,f['name']+' supervisor','Gemini',k,leaders[division(f['level'])],3)
  f['manager']=f'K-{boss:04}'
 for k in ['11','31','61','81','101','112','B1-D','B1-F','B1-O','B1-T']:
  f=floors[k]
  boss=person('Gemini T-'+k,'Team lead · '+f['name'],'Gemini',k,int(f.get('manager',floors['B1-W']['manager'])[2:]),4)
  f['team']=f'K-{boss:04}'
 person('Gemini Solace','Private executive assistant','Gemini','152',1,4,voice='clear',focus='private portfolio briefing',shell='#ffeed5',accent='#ffb261')
 assert len(staff)==200
 for k,f in floors.items():
  if 'manager' not in f:f['manager']=floors['B1-W']['manager']
  f['capacity']=max(5,int(min(f['geometry']['wings'])*.77)) if f['level']>=1 else 18
  if k=='112':f['capacity']=26
 # Rank staffing by suitability and remaining space, preserving exact population totals.
 candidates=list(itertools.product(FIRST,LAST));rng.shuffle(candidates)
 counts=CATEGORIES.copy()
 prefer=[['Market data','Technical analysis','Strategies','Paper trading','Executive'],['Strategies','Laboratory','Learning','Forecasting','Advanced intelligence'],['Systems','Engineering','Technical','Core'],['News'],['Risk','Paper trading'],['Core','Laboratory','Learning'],['Services','Core'],['Services','Executive'],['Services','Technical','Systems']]
 def assign(k,cat):
  f=floors[k]
  boss=int(f.get('team',f['manager'])[2:])
  person(' '.join(candidates.pop()),cat+' · '+str(1+len(f['staff'])),cat,k,boss,5)
  counts[cat]-=1
 for k,f in floors.items():
  cat='Scientist' if f['level']<0 else next((c for c,p in zip(counts,prefer) if f['division'] in p),'Operations coordinator')
  assign(k,cat)
 for ix in [5,3,4,7,6,2,1,8,0]:
  cat=list(counts)[ix]
  while counts[cat]>0:
   choices=[k for k,f in floors.items() if len(f['staff'])<f['capacity']]
   def cost(k):
    f=floors[k];bonus=4 if f['division'] in prefer[ix] else 1
    if ix==7 and f['type'] in ['lobby','cafe','suite','observation']:bonus*=4
    if ix==5 and k.startswith('B1-'):bonus*=4
    if k=='112' and ix==4:bonus*=4
    return (len(f['staff'])+rng.random()*.95)/(bonus*min(f['capacity'],26))
   assign(min(choices,key=cost),cat)
 assert len(staff)==2500
 return floors,staff,elevators,caps
def build():
 floors,staff,elevators,caps=make()
 target=ROOT/'frontend/public/directory';target.mkdir(parents=True,exist_ok=True)
 dbfile=ROOT/'office_assets/workforce/workforce.sqlite'
 tmp=dbfile.with_suffix('.build');tmp.unlink(missing_ok=True)
 c=sqlite3.connect(tmp)
 c.executescript('CREATE TABLE workers(id TEXT PRIMARY KEY, name TEXT UNIQUE, manager TEXT REFERENCES workers, floor TEXT, station TEXT UNIQUE, profile TEXT); CREATE INDEX by_floor ON workers(floor); CREATE TABLE rooms(id TEXT PRIMARY KEY, layout TEXT);')
 c.executemany('INSERT INTO workers VALUES(?,?,?,?,?,?)',[(p['id'],p['name'],p['manager'],p['floor'],p['station'],encode(p)) for p in staff])
 assert not c.execute('PRAGMA foreign_key_check').fetchall()
 for f in floors.values():
  c.execute('INSERT INTO rooms VALUES(?,?)',(f['id'],encode(f)))
  atomic(target/(f['id']+'.json'),dict(f,people=[staff[int(i[2:])-1] for i in f['staff']]))
 c.commit();c.close();tmp.replace(dbfile)
 summary=[{k:v for k,v in f.items() if k not in ('outline','geometry','objects','assets','path','staff')}|dict(count=len(f['staff'])) for f in floors.values()]
 atomic(target/'index.json',dict(rooms=summary,lifts=elevators,capabilities=caps,people=[[p[k] for k in ('id','name','floor','role','manager','rank')] for p in staff]))
 atomic(ROOT/'office_assets/workforce/roster.json',staff)
 print(len(floors),len(staff),len(elevators),collections.Counter(p['category'] for p in staff))
 print({k:len(floors[k]['staff']) for k in ['1','11','61','112','152','163','B1-A','B1-D']})
if __name__=='__main__':build()

