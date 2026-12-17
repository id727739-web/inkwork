"""Local build stage only. Input is Geofabrik's public GCC OSM extract."""
import osmium as osm,pickle,sys,time,collections,hashlib,json
from pathlib import Path
src=Path(sys.argv[1])
dest=src.with_name('dubai.pkl')
OX=55.27439;OY=25.19719
stats=collections.Counter()
def project(p):return (round((p.lon-OX)*100800,2),round((OY-p.lat)*110780,2))
def scale(k):
 return {'motorway':13,'trunk':12,'primary':10,'secondary':9,'tertiary':8,'residential':6,'unclassified':6,'service':4,'pedestrian':3.5,'path':2,'cycleway':2.4,'footway':2.3,'living_street':4,'track':3}.get(k,6 if '_link' in k else 0)
keys='building building:part building:levels height min_height roof:shape colour building:colour building:material name:en name landuse natural water waterway highway amenity leisure tourism aeroway railway bridge tunnel layer lanes oneway surface junction'.split()
def category(t):
 if t.get('natural')=='coastline':return 'coast'
 if t.get('building') and t.get('building')!='no':return 'building'
 if t.get('natural')=='water' or t.get('waterway')=='riverbank' or t.get('landuse') in ('reservoir','basin'):return 'water'
 if t.get('highway') and scale(t.get('highway')):return 'road'
 if t.get('railway') in ('light_rail','rail','monorail','subway','tram'):return 'rail'
 if t.get('aeroway') in ('runway','taxiway'):return 'runway'
 if t.get('leisure') in ('park','garden','pitch','sports_centre','golf_course','playground','nature_reserve') or t.get('natural') in ('wood','grassland','scrub','wetland','mangrove') or t.get('landuse') in ('grass','forest','recreation_ground','village_green','farmland','orchard','meadow','plant_nursery'):return 'park'
 if t.get('natural')=='beach':return 'beach'
 if t.get('amenity')=='parking' or t.get('landuse') in ('residential','industrial','commercial','retail','construction'):return 'land'
 if t.get('building:part') and (t.get('height') or t.get('building:levels')):return 'part'
start=time.time()
with dest.open('wb') as out:
 handler=osm.FileProcessor(src).with_locations().with_filter(osm.filter.EntityFilter(osm.osm.WAY))
 for w in handler:
  if len(w.nodes)<2:continue
  p=w.nodes[0]
  if not p.location.valid() or not (54.65<p.lon<55.83 and 24.62<p.lat<25.59):continue
  k=category(w.tags)
  if not k:continue
  try:points=[project(n) for n in w.nodes]
  except osm.InvalidLocationError:continue
  info={a:w.tags[a] for a in keys if a in w.tags}
  if k=='road':info['width']=scale(info['highway'])
  pickle.dump((k,w.id,points,info),out,protocol=5)
  stats[k]+=1
  if sum(stats.values())%100000==0:print(round(time.time()-start),dict(stats),flush=True)
print(stats,round(time.time()-start))
reader=osm.io.Reader(str(src));header=reader.header()
info=dict(source='https://download.geofabrik.de/asia/gcc-states-latest.osm.pbf',sha256=hashlib.file_digest(src.open('rb'),'sha256').hexdigest(),replication=header.get('osmosis_replication_timestamp'),counts=dict(stats))
reader.close()
src.with_name('input.json').write_text(json.dumps(info,indent=2))
print(info)
