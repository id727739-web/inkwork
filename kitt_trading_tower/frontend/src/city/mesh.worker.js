import earcut from 'earcut'
// Enumerate only features in range. Quarter-metre integer coordinates stay local to each tile.
function batch(){
 const xyz=[],uv=[],codes=[],ids=[]
 function vertex(a,h,b,u,v,m){xyz.push(a,h,b);uv.push(u,v);codes.push(m)}
 function quad(a,b,c,d,w,h,m){
  const j=codes.length
  vertex(...a,0,0,m);vertex(...b,w,0,m);vertex(...c,w,h,m);vertex(...d,0,h,m)
  ids.push(j,j+1,j+2,j,j+2,j+3)
 }
 function output(){return [new Float32Array(xyz),new Float32Array(uv),new Float32Array(codes),new Uint32Array(ids)]}
 return {xyz,uv,codes,ids,vertex,quad,output}
}
// Match both identifier checksum and location so unrelated footprints are retained.
const special=[[12700546,-8956,6205],[195527255,-13025,12224],[1047288986,-15181,12977],[386649647,2620,-4244],[89790675,-15864,7391],[1054289435,756,-2436]]
const overrides=new Map(special.map(([id,x,z])=>[id*31%9973,[x,z]]))
function buildings(items,tier,stem){
 const [tx,tz]=stem.slice(1).split('_').map(Number)
 const out=batch()
 let count=0
 for(const [h,seed,p] of items){
  if(tier===2&&h<72||tier===1&&h<24||p.length<6)continue
  const landmark=overrides.get(seed)
  if(landmark&&Math.hypot(tx*4096+p[0]*.25-landmark[0],tz*4096+p[1]*.25-landmark[1])<260)continue
  let area=0
  for(let i=0;i<p.length;i+=2){const j=(i+2)%p.length;area+=p[i]*p[j+1]-p[j]*p[i+1]}
  if(Math.abs(area)<2)continue
  const orient=area>0?1:-1
  const code=(h>44?10000:0)+seed
  count++
  // Inset mechanical roofs and parapet decks. Full and mid tiers share the same finished height.
  const detailed=h>56&&p.length<=140&&Math.abs(area)>12000
  let cx=0,cz=0
  if(detailed){
   for(let i=0;i<p.length;i+=2){cx+=p[i];cz+=p[i+1]}
   cx/=p.length*2;cz/=p.length*2
  }
  const decks=detailed?(h>133&&seed%5<3?[[0,1],[h*.79,1],[h*.79,.846],[h*.965,.846],[h*.965,.59],[h,.59]]:[[0,1],[h-4.1,1],[h-4.1,.67],[h,.67]]):[[0,1],[h,1]]
  const cap=decks.at(-1)[1]
  const top=out.codes.length
  for(let i=0;i<p.length;i+=2)out.vertex(cx+(p[i]*.25-cx)*cap,h,cz+(p[i+1]*.25-cz)*cap,p[i]*.25,p[i+1]*.25,-code-1)
  const tris=earcut(p)
  for(let j=0;j<tris.length;j+=3)out.ids.push(top+tris[j],top+tris[j+2],top+tris[j+1])
  for(let i=0;i<p.length;i+=2){
   const j=(i+2)%p.length
   const x=p[i]*.25,z=p[i+1]*.25,X=p[j]*.25,Z=p[j+1]*.25
   const w=Math.hypot(X-x,Z-z)
   if(w<.05)continue
   const a=orient>0?[X,0,Z]:[x,0,z],b=orient>0?[x,0,z]:[X,0,Z]
   const point=(v,y,ratio)=>[cx+(v[0]-cx)*ratio,y,cz+(v[2]-cz)*ratio]
   for(let q=1;q<decks.length;q++){
    const [y,scale]=decks[q-1],[Y,next]=decks[q]
    out.quad(point(a,y,scale),point(b,y,scale),point(b,Y,next),point(a,Y,next),w*scale,Y-y||3,Y===y?-code-1:code)
   }
  }
 }
 return [out.output(),count]
}
function streets(routes){
 const geo=batch(),drive=[],walk=[],rail=[]
 for(const [q,flags,path] of routes){
  const kind=flags&7,w=q*.1,bypass=flags&8,one=flags&16
  const y=kind===3?bypass?9:.42:bypass?5.8:kind===0?.077:.135
  let len=0,tail=0
  const track=[]
  for(let i=0;i<path.length-2;i+=2){
   const x=path[i]*.25,z=path[i+1]*.25,X=path[i+2]*.25,Z=path[i+3]*.25
   const dx=X-x,dz=Z-z,L=Math.hypot(dx,dz)
   if(L<.01)continue
   const a=-dz/L,b=dx/L,hw=w/2
   const base=geo.codes.length
   const type=kind*100+Math.min(96,w)
   geo.vertex(x-a*hw,y,z-b*hw,-hw,len,type)
   geo.vertex(x+a*hw,y,z+b*hw,hw,len,type)
   geo.vertex(X+a*hw,y,Z+b*hw,hw,len+L,type)
   geo.vertex(X-a*hw,y,Z-b*hw,-hw,len+L,type)
   geo.ids.push(base,base+1,base+2,base,base+2,base+3)
   if(track.length)geo.ids.push(tail+3,tail+2,base,base+1,base,tail+2)
   tail=base
   if(bypass){
    const deck=type+500
    for(const s of [-1,1]){
     const ox=s*a*hw,oz=s*b*hw
     geo.quad([x+ox,y-1.42,z+oz],[X+ox,y-1.42,Z+oz],[X+ox,y+.51,Z+oz],[x+ox,y+.51,z+oz],L,1.93,deck)
    }
    for(let d=(27-len%27)%27;d<L;d+=27){
     const u=x+d*dx/L,v=z+d*dz/L
     const section=[[u-1,v-1],[u+1,v-1],[u+1,v+1],[u-1,v+1]]
     for(let j=0;j<4;j++){
      const [m,n]=section[j],[M,N]=section[(j+1)%4]
      geo.quad([m,0,n],[M,0,N],[M,y,N],[m,y,n],2,y,deck)
     }
    }
   }
   if(!track.length)track.push(x,z,0)
   len+=L;track.push(X,Z,len)
  }
  if(len>=(kind===0?18:kind===3?220:55)) (kind===0?walk:kind===3?rail:drive).push([len,y,w,kind,one,track])
 }
 return [geo.output(),{drive,walk,rail}]
}
const pending=new Map()
self.onmessage=async({data:{id,stem,tier}})=>{
 const mid=tier>0?'m':''
 const path='/dubai/'+stem+mid+'.bin'
 try{
  let data=pending.get(path)
  if(!data){
   const r=await fetch(path)
   if(!r.ok)throw Error('Missing '+path)
   data=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json()
   pending.set(path,data)
   if(pending.size>5)pending.delete(pending.keys().next().value)
  }
  const [blocks,count]=buildings(tier===0?data.b:data,tier,stem)
  const [roads,routes]=tier===0?streets(data.r):[null,null]
  const outlines=tier===0?data.b.map(row=>row[2]):null
  self.postMessage({id,stem,tier,blocks,count,roads,routes,outlines},[...blocks,...roads||[]].map(b=>b.buffer))
 }catch(err){self.postMessage({id,stem,tier,error:String(err)})}
}
