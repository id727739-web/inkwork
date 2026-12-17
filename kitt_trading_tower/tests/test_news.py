from news.collector import *
from research.worker import report
def test_news(tmp_path,monkeypatch):
 monkeypatch.setenv('KITT_STATE',str(tmp_path))
 c=connect('research');init(c)
 items=list(fed(b'<rss><item><title>A rate decision</title><link>https://www.federalreserve.gov/news</link><pubDate>Wed, 01 Jan 2025 00:00:00 GMT</pubDate></item></rss>'))
 assert ingest(c,items)==1 and ingest(c,items)==0
 assert ingest(c,[(time.time()+300,'bad','https://example.com','future')])==0
 assert report(c,c)['status']=='pending'
 assert len(list((tmp_path/'outbox').glob('*.json')))==2

