"""Inspect public page previews for comparison. No unlicensed source art goes into the project."""
from bs4 import BeautifulSoup
import json,concurrent.futures,io,sys,urllib.request,urllib.parse
from pathlib import Path
from PIL import Image,ImageDraw
refs=json.load(open('reference_images/links.json'))[:24]
urls=[r['source'] for r in refs]+['https://www.burjkhalifa.ae/the-tower/architecture-design/','https://www.burjkhalifa.ae/the-tower/structures/','https://www.som.com/projects/burj-khalifa/','https://www.emaar.com/en/other-emaar-businesses/burj-khalifa']
def read(url):
 if not url.startswith('https://'):raise ValueError('not https')
 with urllib.request.urlopen(url,timeout=12) as res:return res.read(12582912)
def scan(url):
 record={'page':url}
 try:
  b=read(url)
  if b[:2] not in [b'\xff\xd8',b'\x89P']:
   page=BeautifulSoup(b,'html.parser')
   record['title']=page.title.get_text(strip=True)[:110] if page.title else ''
   preview=page.find('meta',property='og:image')
   if not preview:raise ValueError('no public page thumbnail')
   link=urllib.parse.urljoin(url,preview['content'])
   record['preview']=link.split('?')[0];b=read(link)
  im=Image.open(io.BytesIO(b));im.thumbnail((275,176));record['status']='page preview viewed separately'
  return record,im.convert('RGB')
 except Exception as e:record['status']=str(e)[:100];return record,None
sheet=Image.new('RGB',(1120,1400),'#222222');records=[]
with concurrent.futures.ThreadPoolExecutor(5) as pool:
 for n,(r,im) in enumerate(pool.map(scan,urls)):
  x=n%4*280;y=n//4*200
  if im:sheet.paste(im,(x,y))
  ImageDraw.Draw(sheet).text((x,y+177),str(n+1)+' '+r['status'][:40],fill='white')
  records.append(r)
sheet.save(Path(sys.argv[1])/'page_previews.jpg',quality=90)
Path('reference_images/pages.json').write_text(json.dumps(records,indent=2))

