from virtual_office.footprint import *
import pytest
def test_boundaries():
 for i in [-1,0,164,1e9,True]:
  with pytest.raises(ValueError):profile(i)
 for i in range(1,164):
  f=profile(i)
  assert f['z']<f['top']
  if i>1:assert f['z']==profile(i-1)['top']
  p=panels(i)
  assert len(set(p))==len(p)
  assert all(x*v-u*y>0 for (x,y),(u,v) in zip(p,p[1:]+p[:1]))

