import * as T from 'three'
import {group,V,dispose} from '../kit'
import {surface} from './materials'
import {landmarks} from './landmarks'
import {streetLife} from './motion'
let catalog,windowScene
const loader=new T.TextureLoader()
function ground(env,light,x,y,z,w,h,stem){
 const map=loader.load('/dubai/'+stem+'.png')
 map.minFilter=map.magFilter=T.NearestFilter;map.generateMipmaps=false
 const plane=new T.Mesh(new T.PlaneGeometry(w,h).rotateX(-Math.PI/2),surface('ground',light,map))
 plane.position.set(x,y,z);plane.receiveShadow=true;env.add(plane)
 return plane
}
function geometry(parent,data,mat,casts){
 if(!data?.[0].length)return
 const g=new T.BufferGeometry()
 for(const [i,n,size] of [[0,'position',3],[1,'uv',2],[2,'code',1]])g.setAttribute(n,new T.BufferAttribute(data[i],size))
 g.setIndex(new T.BufferAttribute(data[3],1));g.computeVertexNormals();g.computeBoundingSphere()
 const o=new T.Mesh(g,mat);parent.add(o);o.castShadow=casts;o.receiveShadow=true
}
const worker=()=>new Worker(new URL('./mesh.worker.js',import.meta.url),{type:'module'})
function skyline(){
 if(!windowScene)windowScene=new Promise((resolve,reject)=>{
  const w=worker()
  w.onmessage=e=>{w.terminate();e.data.error?reject(Error(e.data.error)):resolve(e.data.blocks)}
  w.onerror=e=>{w.terminate();reject(Error(e.message))}
  w.postMessage({id:0,stem:'t0_0',tier:2})
 }).catch(e=>{windowScene=null;console.error(e)})
 return windowScene
}
export function city(k,env,light,opt,height=0){
 if(!opt.exterior){
  const outside=group(env,0,-height,0)
  ground(outside,light,0,-.8,0,4096,4096,'t0_0')
  skyline().then(data=>{if(!opt.cancelled&&data)geometry(outside,data,surface('buildings',light),false)})
  return {}
 }
 const stats=opt.dubai={buildings:0,tiles:0,cars:0,walkers:0,rail:0,errors:0}
 const low=opt.compact||opt.quality<2
 landmarks(k,env,light,opt)
 const live=new Map(),bad=new Set(),pending=new Map()
 if(!opt.compact)streetLife(k,env,opt,live)
 let index,last=-2,serial=0,wanted=new Map(),fulfill,reject,initial=true
 const ready=new Promise((yes,no)=>{fulfill=yes;reject=no})
 function finish(){
  if(!initial)return
  initial=false;fulfill()
 }
 const pool=Array.from({length:low?1:2},()=>worker())
 function remove(stem){
  const item=live.get(stem)
  if(!item)return
  stats.buildings-=item.count;live.delete(stem);dispose(item.root)
  stats.tiles=live.size
 }
 function process(){
  for(const w of pool){
   if(w.busy)continue
   const job=[...wanted].find(([s,t])=>!bad.has(s)&&!pending.has(s)&&live.get(s)?.tier!==t)
   if(!job){if(!pending.size)finish();return}
   const [stem,tier]=job
   const id=++serial
   w.busy=stem;pending.set(stem,id);w.postMessage({id,stem,tier})
  }
 }
 for(const w of pool){
  w.onerror=e=>{stats.errors++;console.error('Dubai worker',e.message);reject(Error(e.message))}
  w.onmessage=({data})=>{
   const {stem,tier,count,routes,blocks,roads,error,outlines}=data
   if(opt.cancelled)return
   pending.delete(stem);w.busy=null
   if(error){stats.errors++;console.error(error);bad.add(stem);if(initial)reject(Error(error))}
   else if(wanted.get(stem)===tier){
    remove(stem)
    const [x,z]=stem.slice(1).split('_').map(n=>Number(n)*index.size)
    const root=group(env,x,0,z)
    geometry(root,blocks,surface('buildings',light),tier<2)
    if(tier===0){
     ground(root,light,0,0,0,index.size,index.size,stem)
     geometry(root,roads,surface('road',light),false)
    }
    live.set(stem,{root,tier,count,routes,outlines,x,z})
    stats.tiles=live.size;stats.buildings+=count;change=-1
    if(light.shadows)opt.renderer.shadowMap.needsUpdate=true
    if(stem===wanted.keys().next().value)finish()
   }
   process()
  }
 }
 function update(t,dt,camera){
  if(!index||t-last<.38)return
  last=t
  const p=opt.focal||V(),S=index.size
  const rank=[]
  for(const [s,[,,bytes,mid]] of Object.entries(index.tiles)){
   const [x,z]=s.slice(1).split('_').map(n=>Number(n)*S)
   const dx=Math.abs(x-p.x),dz=Math.abs(z-p.z)
   const edge=Math.hypot(Math.max(0,dx-S/2),Math.max(0,dz-S/2))
   const distance=Math.hypot(dx,dz)
   const near=(!camera||camera.position.y<5200)&&edge<(low?240:780)
   if(!near&&(!mid||edge>(low?5300:12000)))continue
   const tier=near?0:edge<4100?1:2
   rank.push([s,tier,distance+tier*9000])
  }
  rank.sort((a,b)=>a[2]-b[2])
  wanted=new Map(rank.slice(0,opt.compact?3:low?7:opt.quality===2?15:24).map(([s,t])=>[s,t]))
  for(const stem of live.keys())if(!wanted.has(stem))remove(stem)
  stats.paths=[...live.values()].some(t=>t.routes?.walk.length)
  process()
 }
 k.tasks.push(update)
 catalog??=fetch('/dubai/index.json').then(r=>r.json()).catch(e=>{catalog=null;throw e})
 catalog.then(meta=>{
  if(opt.cancelled)return
  index=meta
  const [l,t,r,b]=meta.bounds
  ground(env,light,(l+r)/2,-1,(t+b)/2,r-l,b-t,'atlas')
  update(0,0,opt.camera)
 }).catch(reject)
 let nearby=[],baseX=Infinity,baseZ=Infinity,change=-1
 opt.canWalk=(x,z)=>{
  if(Math.abs(x)>47050||x>34800||z< -18400||z>47080||Math.hypot(x,z)<42)return false
  if(change!==serial||Math.hypot(x-baseX,z-baseZ)>12){
   nearby=[];baseX=x;baseZ=z;change=serial
   for(const tile of live.values()){
    if(!tile.outlines)continue
    for(const p of tile.outlines){
     if(Math.abs(tile.x+p[0]/4-x)>650||Math.abs(tile.z+p[1]/4-z)>650)continue
     let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity
     for(let i=0;i<p.length;i+=2){
      left=Math.min(left,p[i]);right=Math.max(right,p[i]);top=Math.min(top,p[i+1]);bottom=Math.max(bottom,p[i+1])
     }
     if(x-tile.x<left/4-16||x-tile.x>right/4+16||z-tile.z<top/4-16||z-tile.z>bottom/4+16)continue
     nearby.push([p,tile.x,tile.z])
    }
   }
  }
  for(const [p,X,Z] of nearby){
   const u=4*(x-X),v=4*(z-Z)
   let hit=false
   for(let i=0,j=p.length-2;i<p.length;j=i,i+=2){
    if((p[i+1]>v)!==(p[j+1]>v)&&u<(p[j]-p[i])*(v-p[i+1])/(p[j+1]-p[i+1])+p[i])hit=!hit
   }
   if(hit)return false
  }
  return true
 }
 opt.nearestFootway=()=>{
  const f=opt.focal
  let best=Infinity,view=null
  for(const {routes,x,z} of live.values()){
   if(!routes)continue
   for(const [len,y,,,one,a] of routes.walk){
    if(y>1)continue
    for(let i=3;i<a.length;i+=3){
     const u=x+(a[i]+a[i-3])/2,v=z+(a[i+1]+a[i-2])/2,d=Math.hypot(u-f.x,v-f.z)
     if(d<best&&a[i+2]-a[i-1]>6&&Math.hypot(u,v)>55){
      best=d;view=[[u,1.79,v],[x+a[i],1.87,z+a[i+1]],71,'walk']
     }
    }
   }
  }
  return view
 }
 opt.closeCity=()=>{pool.forEach(w=>w.terminate());live.clear();finish()}
 return {ready}
}
