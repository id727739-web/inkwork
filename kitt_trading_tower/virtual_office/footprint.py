"""KITT envelope. Metres in returned data. Architectural elevations are inferred."""
from math import sin,cos,pi,hypot
HEIGHT_MM=828000
ROOF_MM=632000
SETBACKS=(12,20,28,36,44,52,60,68,76,84,92,100,107,114,121,127,133,138,143,148,152,155,158,161)
def profile(n):
 if type(n)!=int or not 1<=n<=163:raise ValueError('floor 1–163')
 i=sum(n>=s for s in SETBACKS)
 z=(n-1)*ROOF_MM/163000
 half=11.8-5.5*(i/24)**2
 wings=[max(half*1.52,[61,49,38.5,33.2,25.9,21,17.4,14.4,12.1][(i+2-j)//3]-j*.45) for j in range(3)]
 return dict(floor=n,z=z,top=n*ROOF_MM/163000,half=half,wings=wings,step=i)
def perimeter(n):
 f=profile(n);a=f['half'];out=[]
 for j,length in enumerate(f['wings']):
  angle=j*2*pi/3+pi/2;u=cos(angle);v=sin(angle)
  root=a*.64;radius=a*.81;tip=length-radius
  side=[]
  lobes=max(1,round((tip-root)/10))
  for k in range(lobes*4+1):
   t=k/(4*lobes);x=root+(tip-root)*t
   y=a*(1-.19*t+.04*sin(pi*k/4)**2)
   side.append((x,-y))
  arc=[(tip+radius*cos(pi*k/14),radius*sin(pi*k/14)) for k in range(-6,7)]
  points=side+arc+[(x,-y) for x,y in reversed(side)]
  out.extend([(x*u-y*v,x*v+y*u) for x,y in points])
 return out
def panels(n):
 p=perimeter(n)
 result=[]
 for (x,y),(u,v) in zip(p,p[1:]+p[:1]):
  k=max(1,round(hypot(u-x,v-y)/1.48))
  result.extend((x+(u-x)*i/k,y+(v-y)*i/k) for i in range(k))
 return result

