"""Download reference observations for offline research only. Never feed an execution quote."""
import csv,hashlib,datetime as dt,json,sys,urllib.request
from defusedxml.ElementTree import fromstring
from pathlib import Path
URL='https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist.xml'
def parse(data):
 rows=[]
 for group in fromstring(data).findall('.//{*}Cube[@time]'):
  day=dt.date.fromisoformat(group.attrib['time'])
  if day.year<2015 or day>dt.date.today(): continue
  rates={c.attrib['currency']:float(c.attrib['rate']) for c in group}
  if not all(0<rates[c]<10000 for c in ('USD','JPY','GBP')): raise ValueError(day)
  rows.append([day.isoformat(),rates['USD'],rates['JPY']/rates['USD'],rates['GBP']])
 rows.sort()
 if len({r[0] for r in rows})!=len(rows) or len(rows)<2000:raise ValueError('bad coverage')
 return rows
if __name__=='__main__':
 data=Path(sys.argv[1]).read_bytes() if len(sys.argv)>1 else urllib.request.urlopen(URL,timeout=45).read(32_000_000)
 rows=parse(data)
 f=Path('research/ecb.csv')
 with f.with_suffix('.tmp').open('w',newline='') as out:
  w=csv.writer(out);w.writerow(['date','EURUSD','USDJPY_cross','EURGBP']);w.writerows(rows)
 f.with_suffix('.tmp').replace(f)
 meta={'source':'European Central Bank','url':URL,'raw_sha256':hashlib.sha256(data).hexdigest(),'csv_sha256':hashlib.sha256(f.read_bytes()).hexdigest(),'date':str(dt.date.today()),'rows':len(rows),'first':rows[0][0],'last':rows[-1][0],'scope':'USD and GBP per EUR, JPY per USD derived. Information only.'}
 f.with_suffix('.json').write_text(json.dumps(meta,indent=2));print(meta)

