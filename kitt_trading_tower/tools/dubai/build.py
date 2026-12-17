"""Convert the local, trusted extractor output to indexed geographic tiles. Units are metres.
The raster channel codes drive material selection, including water, land, asphalt and green space.
All generated map data is made available under ODbL 1.0, © OpenStreetMap contributors.
"""
import json,gzip,math,sys,hashlib,time,re,pickle,collections,random
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw
from shapely import LineString,Polygon,Point,box
from shapely.ops import polygonize,unary_union
ROOT=Path(__file__).resolve().parents[2];W=Path(sys.argv[1])
OUT=ROOT/'frontend/public/dubai';OUT.mkdir(exist_ok=True,parents=True)
S=4096
LEFT,TOP=-11,-4
RIGHT,BOTTOM=9,12
X0,Z0=(LEFT-.5)*S,(TOP-.5)*S
X1,Z1=(RIGHT-.5)*S,(BOTTOM-.5)*S
extent=box(X0,Z0,X1,Z1)
tiles=collections.defaultdict(lambda:dict(b=[],r=[]))
mask=collections.defaultdict(list);coast=[];landmarks=[];stats=collections.Counter()
def rows():
 with (W/'dubai.pkl').open('rb') as f:
  while True:
   try:yield pickle.load(f)
   except EOFError:return
def tile(x):return math.floor(x/S+.5)
def push(kind,p,w=0):
 bounds=min(a for a,b in p),min(b for a,b in p),max(a for a,b in p),max(b for a,b in p)
 for x in range(max(LEFT,tile(bounds[0]-w)),min(RIGHT,tile(bounds[2]+w)+1)):
  for z in range(max(TOP,tile(bounds[1]-w)),min(BOTTOM,tile(bounds[3]+w)+1)):
   mask[x,z].append((kind,p,w))
def coords(pts,x,z):
 return [round(4*(a-offset)) for p in pts for a,offset in zip(p,(x*S,z*S))]
def number(t,k):
 m=re.match(r'^\s*([0-9]+\.?[0-9]*)',t.get(k,''))
 return float(m[1]) if m else 0
def simplify(p,tol,polygon):
 if len(p)<7:return p
 g=LineString(p).simplify(tol,preserve_topology=polygon)
 return list(g.coords)
def height(info,area,n,x,z):
 h=number(info,'height')
 if 2<=h<=500:stats['tagged_height']+=1;return h
 levels=number(info,'building:levels')
 if levels:stats['estimated_from_levels']+=1;return min(425,levels*3.4+1.6)
 typ=info['building']
 stats['inferred_height']+=1
 if typ in ('garage','roof','hut','shed','service','garages') or area<105:return 3.8
 if typ in ('warehouse','industrial','retail','commercial') and area>3800:return 9+n%7
 if typ in ('house','villa','detached','residential') and area<580:return 6+n%3
 if area>11000:return 14+n%12
 # Name and area gates reduce false skyscrapers in unmapped low-rise areas.
 inner=min(math.hypot(x,z),math.hypot(x+14650,z-12800),math.hypot(x+1150,z+2220))
 if typ in ('apartments','hotel','office') or inner<1700 and area>400:
  if area>300 and inner<1750:return 48+n%93
  return 16+n%24
 return 5+n%5 if area<700 else 9+n%7
start=time.time()
for kind,n,p,t in rows():
 if kind=='coast':
  coast.append(LineString(p));continue
 if kind=='part':continue
 x,z=p[0]
 if not (X0-1800<x<X1+1800 and Z0-1800<z<Z1+1800):continue
 if kind=='building':
  if len(p)<4 or p[0]!=p[-1]:continue
  p=simplify(p,.48,True)
  if len(p)<4:continue
  area=abs(sum(a*d-c*b for (a,b),(c,d) in zip(p,p[1:])))*.5
  if area<12:continue
  x=sum(a for a,b in p[:-1])/(len(p)-1);z=sum(b for a,b in p[:-1])/(len(p)-1)
  tx,tz=tile(x),tile(z)
  if not LEFT<=tx<RIGHT or not TOP<=tz<BOTTOM:continue
  if math.hypot(x,z)<79 or t.get('name:en')=='Burj Khalifa':continue
  h=height(t,area,n,x,z)
  name=t.get('name:en',t.get('name',''))
  if name and (h>110 or any(k in name.lower() for k in ['atlantis','burj al arab','museum of the future','dubai frame','dubai mall','emirates tower','cayan','ain dubai','almas tower','marina 101','address downtown','dubai opera','jumeirah beach hotel'])):
   landmarks.append([name,round(x,2),round(z,2),round(h,1),round(area),n])
  seed=(n*31)%9973
  tiles[tx,tz]['b'].append([round(h,1),seed,coords(p[:-1],tx,tz)])
  stats['buildings']+=1;push(7,p)
 elif kind in ('road','runway','rail'):
  if t.get('tunnel')=='yes' or t.get('layer','0').startswith('-'):continue
  path=kind=='road' and t['width']<4
  speed=0 if path else 2 if t.get('highway') in ('motorway','primary','trunk') else 1
  width=t.get('width',30 if kind=='runway' else 6)
  lanes=number(t,'lanes')
  if lanes and speed:width=max(width,min(lanes*3.62,26))
  if kind=='rail':speed=3
  if kind=='runway':speed=4
  bridge=t.get('bridge') in ('yes','viaduct') or kind=='rail' and t.get('railway') in ('monorail','subway')
  p=simplify(p,.55 if speed else 1.15,False)
  push(6 if path else 9 if bridge else 8,p,width)
  if kind=='runway':continue
  length=sum(math.hypot(a-c,b-d) for (a,b),(c,d) in zip(p,p[1:]))
  if length<6:continue
  # Short coordinate lists bound startup and keep long routes near their owner tile.
  for i in range(0,len(p)-1,70):
   line=p[i:i+71]
   tx,tz=map(tile,line[len(line)//2])
   if not LEFT<=tx<RIGHT or not TOP<=tz<BOTTOM:continue
   code=speed+(8 if bridge else 0)+(16 if t.get('oneway')=='yes' else 0)
   tiles[tx,tz]['r'].append([round(width*10),code,coords(line,tx,tz)])
   stats['path_segments' if path else 'rail_segments' if speed==3 else 'street_segments']+=1
 elif len(p)>3 and p[0]==p[-1]:
  code={'water':2,'park':3,'beach':4,'land':5}[kind]
  push(code,simplify(p,.55,True))
  stats[kind]+=1
print('Geometry',stats,'coast',len(coast),'seconds',round(time.time()-start),flush=True)
(OUT/'places.json').write_text(json.dumps(sorted(landmarks,key=lambda x:-x[3]),ensure_ascii=False),encoding='utf8')
# Polygonize ways against a clipping rectangle, water is connected to the NW corner.
lines=[line.intersection(extent) for line in coast if line.intersects(extent)]
polys=list(polygonize(unary_union([extent.boundary,*lines])))
sea=next(a for a in polys if a.contains(Point(X0+300,Z0+300)))
print('sea',sea.area/1e6,'islands',len(sea.interiors),'origin in water?',sea.contains(Point(0,0)),flush=True)
assert not sea.contains(Point(0,0)) and sea.area>100e6
atlas=Image.new('L',((RIGHT-LEFT)*256,(BOTTOM-TOP)*256))
# red-channel material codes. Coast 0, canal 12, sand 82, low buildings 175, roads 214.
codes={1:86,2:12,3:52,4:108,5:128,6:156,7:175,8:210,9:238}
def draw(x,z):
 land=Image.new('L',(1024,1024),codes[1]);d=ImageDraw.Draw(land)
 ox=(x-.5)*S;oz=(z-.5)*S
 def local(p):return [((a-ox)/4,(b-oz)/4) for a,b in p]
 water=sea.intersection(box(ox,oz,ox+S,oz+S))
 if not water.is_empty:
  for shape in getattr(water,'geoms',[water]):
   if shape.geom_type!='Polygon':continue
   d.polygon(local(shape.exterior.coords),fill=0)
   for ring in shape.interiors:d.polygon(local(ring.coords),fill=codes[1])
 for kind,p,width in sorted(mask[x,z],key=lambda item:{5:1,4:2,3:3,2:4,6:5,7:6,8:7,9:8}[item[0]]):
  if width:
   d.line(local(p),fill=codes[kind],width=max(1,round(width/4)),joint='curve')
  else:d.polygon(local(p),fill=codes[kind])
 return land
def write(name,obj):
 b=gzip.compress(json.dumps(obj,separators=(',',':')).encode(),compresslevel=5,mtime=0)
 (OUT/name).write_bytes(b)
 return len(b)
info={}
for x in range(LEFT,RIGHT):
 for z in range(TOP,BOTTOM):
  stem=f't{x}_{z}'
  data=tiles[x,z]
  image=draw(x,z)
  atlas.paste(image.resize((256,256),Image.Resampling.NEAREST),((x-LEFT)*256,(z-TOP)*256))
  if image.getextrema()[0]==image.getextrema()[1] and not data['b'] and not data['r']:continue
  image.save(OUT/(stem+'.png'),compress_level=4)
  size=write(stem+'.bin',data)
  distant=[b for b in data['b'] if b[0]>=24]
  mid=write(stem+'m.bin',distant) if distant else 0
  info[stem]=[len(data['b']),len(data['r']),size,mid]
atlas.save(OUT/'atlas.png',compress_level=5)
meta=json.loads((W/'input.json').read_text())
meta.update(license='ODbL 1.0',attribution='© OpenStreetMap contributors',bounds=[X0,Z0,X1,Z1],size=S,origin=[55.27439,25.19719],grid=[LEFT,TOP,RIGHT,BOTTOM],stats=stats,tiles=info,coast_area=round(sea.area))
(OUT/'index.json').write_text(json.dumps(meta,separators=(',',':')))
print(len(info),'tiles',sum(f.stat().st_size for f in OUT.iterdir()),round(time.time()-start),flush=True)
