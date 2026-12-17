import json,sys,io,hashlib,concurrent.futures,urllib.request
from pathlib import Path
from PIL import Image,ImageDraw
refs=json.load(open('reference_images/links.json'))
out=Path(sys.argv[1])
def get(pair):
 i,url=pair
 try:
  assert url.startswith('https://images.openai.com/')
  with urllib.request.urlopen(urllib.request.Request(url,headers={"User-Agent":"KITTResearch/1.0 shared image reader"}),timeout=20) as f:
   data=f.read(12582912)
  im=Image.open(io.BytesIO(data))
  wh=im.size
  im.thumbnail((225,164))
  return {'status':'decoded','size':wh,'sha256':hashlib.sha256(data).hexdigest()},im.convert('RGB')
 except Exception as e:return {'status':str(e)},None
jobs=[(i,u) for i,r in enumerate(refs) for u in r['variants']]
sheet=Image.new('RGB',(5*230,((len(jobs)+4)//5)*190),'#222222')
with concurrent.futures.ThreadPoolExecutor(5) as pool:
 for n,((i,u),(meta,im)) in enumerate(zip(jobs,pool.map(get,jobs))):
  x=n%5*230;y=n//5*190
  if im:sheet.paste(im,(x,y))
  ImageDraw.Draw(sheet).text((x,y+165),f'{n+1} ({i+1}) '+meta['status'],fill='white')
  refs[i].setdefault('results',[]).append(meta)
sheet.save(out/'inspection.jpg',quality=90)
Path('reference_images/inspection.json').write_text(json.dumps(refs,indent=2))
print(len(jobs),sum(z['status']=='decoded' for r in refs for z in r['results']))


