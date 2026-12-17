"""SQLite WAL and append-only traces. The market process is the only portfolio writer."""
import contextlib,datetime as dt,json,os,sqlite3,time,uuid
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def home():
 p=Path(os.environ.get('KITT_STATE',ROOT/'runtime'))
 p.mkdir(exist_ok=True,parents=True)
 return p
def connect(name='desk',readonly=False):
 path=home()/(name+'.sqlite')
 c=sqlite3.connect(path.as_uri()+'?mode=ro' if readonly else path,uri=readonly,timeout=3,isolation_level=None)
 c.row_factory=sqlite3.Row
 if not readonly:
  c.execute('PRAGMA journal_mode=WAL')
  c.execute('PRAGMA synchronous=FULL')
 c.execute('PRAGMA foreign_keys=ON')
 return c
@contextlib.contextmanager
def tx(c):
 c.execute('BEGIN IMMEDIATE')
 try:
  yield
  c.commit()
 except BaseException:
  c.rollback();raise
def uid():return uuid.uuid4().hex
def encode(value):return json.dumps(value,allow_nan=False,separators=(',',':'))
def atomic(path,value):
 path=Path(path);path.parent.mkdir(parents=True,exist_ok=True)
 temp=path.with_name(path.name+'.'+uid()+'.tmp')
 with temp.open('x',encoding='utf-8') as f:
  f.write(encode(value));f.flush();os.fsync(f.fileno())
 temp.replace(path)
def day(t=None):return dt.datetime.fromtimestamp(time.time() if t is None else t,dt.timezone.utc).date().isoformat()
def init(c):
 c.executescript("""
 CREATE TABLE IF NOT EXISTS state(k TEXT PRIMARY KEY,v TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY AUTOINCREMENT, ts REAL NOT NULL, trace TEXT NOT NULL, service TEXT, kind TEXT, data TEXT);
 CREATE INDEX IF NOT EXISTS audit_trace ON audit(trace,id);
 CREATE TABLE IF NOT EXISTS bars(seq INTEGER PRIMARY KEY, ts REAL, symbol TEXT, o REAL, h REAL, l REAL, c REAL, volume REAL);
 CREATE TABLE IF NOT EXISTS orders(client TEXT PRIMARY KEY, ts REAL, symbol TEXT, side TEXT, quantity REAL, price REAL, cost REAL, status TEXT, reason TEXT, pnl REAL);
 CREATE TABLE IF NOT EXISTS history(seq INTEGER PRIMARY KEY, ts REAL, equity REAL, cash REAL);
 CREATE TABLE IF NOT EXISTS runs(id TEXT PRIMARY KEY, ts REAL, category TEXT, record TEXT);
 CREATE TABLE IF NOT EXISTS knowledge(id TEXT PRIMARY KEY, ts REAL, source TEXT, version TEXT, status TEXT, content TEXT, payload TEXT);
 CREATE VIRTUAL TABLE IF NOT EXISTS search USING fts5(id UNINDEXED,content);
 CREATE TABLE IF NOT EXISTS news(id TEXT PRIMARY KEY, published REAL, retrieved REAL, source TEXT, url TEXT, title TEXT);
 CREATE TABLE IF NOT EXISTS forecasts(id TEXT PRIMARY KEY, ts REAL, due REAL, asset TEXT, model TEXT, price REAL, forecast TEXT, outcome REAL, evaluated REAL);
 CREATE TABLE IF NOT EXISTS charges(id TEXT PRIMARY KEY,ts REAL,model TEXT,held INTEGER,actual INTEGER,tokens INTEGER,latency REAL,status TEXT);
 """)
def get(c,k,default=None):
 row=c.execute('SELECT v FROM state WHERE k=?',(k,)).fetchone()
 return json.loads(row[0]) if row else default
def put(c,k,v):c.execute('INSERT OR REPLACE INTO state VALUES(?,?)',(k,encode(v)))
def log(c,trace,service,kind,**data):
 c.execute('INSERT INTO audit(ts,trace,service,kind,data) VALUES(?,?,?,?,?)',(time.time(),trace,service,kind,encode(data)))
def rows(c,sql,args=()):return [dict(x) for x in c.execute(sql,args)]
def events(c,trace=None,limit=25):
 result=rows(c,'SELECT * FROM audit '+('WHERE trace=? ' if trace else '')+'ORDER BY id DESC LIMIT ?', (trace,limit) if trace else (limit,))
 for x in result:x['data']=json.loads(x['data'])
 return result
def remember(c,source,version,content,payload,status='pending'):
 if status not in ('pending','verified','rejected','superseded'):raise ValueError(status)
 key=uid()
 c.execute('INSERT INTO knowledge VALUES(?,?,?,?,?,?,?)',(key,time.time(),source,version,status,content,encode(payload)))
 c.execute('INSERT INTO search VALUES(?,?)',(key,content))
 return key
def retrieve(c,term,limit=5):
 query='"'+term[:100].replace('"','""')+'"'
 return rows(c,"SELECT k.* FROM search s JOIN knowledge k ON s.id=k.id WHERE search MATCH ? AND status='verified' ORDER BY rank LIMIT ?",(query,min(limit,20))) if term.strip() else []

