from backend.store import *
import email.utils,hashlib,urllib.request,re
from defusedxml.ElementTree import fromstring
FED='https://www.federalreserve.gov/feeds/press_all.xml'
def fed(data=None):
 if data is None:
  with urllib.request.urlopen(urllib.request.Request(FED,headers={"User-Agent":"KITTResearch/1.0 RSS client"}),timeout=12) as f:data=f.read(2_000_000)
 for x in fromstring(data).findall('.//item')[:50]:
  date=x.findtext('pubDate')
  if not date:continue
  yield email.utils.parsedate_to_datetime(date).timestamp(),'Federal Reserve',x.findtext('link'),x.findtext('title')
def alpaca():
 from alpaca.data.historical.news import NewsClient
 from alpaca.data.requests import NewsRequest
 from market_data.alpaca_feed import keys,symbol
 data=NewsClient(*keys(),raw_data=True).get_news(NewsRequest(symbols=symbol(),limit=10,include_content=False))
 for item in data.get('news',[]):
  yield dt.datetime.fromisoformat(item['created_at'].replace('Z','+00:00')).timestamp(),item['source'],item.get('url'),item['headline']
def ingest(c,items):
 now=time.time();count=0
 for ts,source,url,title in items:
  if not title or not url or not url.startswith('https://') or not 0<ts<=now:continue
  title=' '.join(title.split())[:300]
  key=hashlib.sha256(re.sub(r'\W','',title.casefold()).encode()).hexdigest()
  count+=c.execute('INSERT OR IGNORE INTO news VALUES(?,?,?,?,?,?)',(key,ts,now,source[:80],url[:512],title)).rowcount
 with tx(c):
  c.execute('DELETE FROM news WHERE id NOT IN (SELECT id FROM news ORDER BY published DESC LIMIT 1000)')
  log(c,uid(),'News','ingested',added=count)
 return count
if __name__=='__main__':
 c=connect('research');init(c);print('new Fed headlines',ingest(c,fed()))


