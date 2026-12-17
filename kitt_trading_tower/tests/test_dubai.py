"""Check both sides of the local map build. No credentials, account state or network required."""
from backend.store import ROOT
from deployment.mirror import clean,allowed
import pytest,gzip,json,struct
data=ROOT/'frontend/dist/dubai'
def test_area_and_provenance():
 meta=json.loads((data/'index.json').read_bytes())
 assert meta['replication']=='2026-12-14T21:21:21Z'
 assert meta['sha256']=='8c6777eb264f705237753d963b787e4c0bb418791e3bea065202e295e3637508'
 assert meta['bounds']==[-47104,-18432,34816,47104]
 assert meta['license']=='ODbL 1.0' and 'OpenStreetMap' in meta['attribution']
 assert len(meta['tiles'])==242
 assert sum(meta['stats'][key] for key in ('tagged_height','estimated_from_levels','inferred_height'))==310299
def test_gzip_coverage():
 meta=json.loads((data/'index.json').read_bytes())
 assert struct.unpack_from('>2I',(data/'atlas.png').read_bytes(),16)==(5120,4096)
 count=[0,0,0,0]
 for stem,(n,r,size,mid) in meta['tiles'].items():
  assert struct.unpack_from('>2I',(data/(stem+'.png')).read_bytes(),16)==(1024,1024)
  blob=(data/(stem+'.bin')).read_bytes()
  assert len(blob)==size
  tile=json.loads(gzip.decompress(blob))
  assert len(tile['b'])==n and len(tile['r'])==r
  assert all(0<h<600 and 0<=seed<9973 and len(p)>=6 and len(p)%2==0 for h,seed,p in tile['b'])
  for width,f,p in tile['r']:
   assert len(p)>=4 and len(p)%2==0 and 0<width<=260
   count[f&7]+=1
  if mid:
   m=(data/(stem+'m.bin')).read_bytes()
   assert len(m)==mid and json.loads(gzip.decompress(m))==[b for b in tile['b'] if b[0]>=24]
 assert count[0]==46916 and sum(count[1:3])==155347 and count[3]==511
 assert sum(row[0] for row in meta['tiles'].values())==310299
def test_copies_and_transport():
 files=list(data.iterdir())
 assert len(files)==len(list((ROOT/'frontend/public/dubai').iterdir()))
 for f in files:
  b=f.read_bytes()
  assert b==(ROOT/'frontend/public/dubai'/f.name).read_bytes()
  clean(f.relative_to(ROOT).as_posix(),b)
def test_city_negative_controls():
 for name in ['frontend/dist/evil.bin','frontend/public/dubai/../t1_1.bin','backend/t1_1.bin','frontend/dist/dubai/t1_1.cmd','frontend/dist/dubai/secret.png']:
  assert not allowed(name)
 for path in ('frontend/dist/dubai/t1_1.bin','frontend/public/dubai/atlas.png'):
  with pytest.raises(ValueError):clean(path,b'BAD\x00')
