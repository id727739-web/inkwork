import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {crowd,figure} from '../people'
import {group,random,V,PI,texture} from '../kit'
import {promenade} from './promenade'

// Each path keeps its original cumulative distance. Replay speed is independent of frame rate.
function sample(path,s,side,sign){
 const [length,y,,,one,a]=path
 let i=3
 while(i<a.length-3&&a[i+2]<s)i+=3
 const d=a[i+2]-a[i-1],dx=(a[i]-a[i-3])/d,dz=(a[i+1]-a[i-2])/d
 return [a[i-3]+dx*(s-a[i-1])-dz*side,y,a[i-2]+dz*(s-a[i-1])+dx*side,Math.atan2(dx*sign,dz*sign)]
}
function nearest(tile,p,kind){
 const x=p.x-tile.x,z=p.z-tile.z
 return tile.routes[kind].map((path,id)=>{
  let min=Infinity,at=0
  const a=path[5]
  for(let i=3;i<a.length;i+=3){
   const dx=a[i]-a[i-3],dz=a[i+1]-a[i-2]
   const u=Math.max(0,Math.min(1,((x-a[i-3])*dx+(z-a[i-2])*dz)/(dx*dx+dz*dz)))
   const d=(x-a[i-3]-u*dx)**2+(z-a[i-2]-u*dz)**2
   if(d<min){at=a[i-1]+u*(a[i+2]-a[i-1]);min=d}
  }
  return {tile,path,id,d:Math.sqrt(min),at}
 })
}
function vehiclePool(env,count,light){
 const root=group(env)
 const box=new T.BoxGeometry(),round=new RoundedBoxGeometry(1,1,1,1,.145)
 const wheel=new T.CylinderGeometry(.5,.5,1,12).rotateZ(PI/2)
 const paint=new T.MeshStandardMaterial({roughness:.36,metalness:.26})
 const emit=new T.MeshBasicMaterial({toneMapped:false})
 const shadow=new T.MeshBasicMaterial({map:texture(64,64,ctx=>{
  const g=ctx.createRadialGradient(32,32,1,32,32,32);g.addColorStop(0,'#000000d8');g.addColorStop(.64,'#00000091');g.addColorStop(1,'#00000000');ctx.fillStyle=g;ctx.fillRect(0,0,64,64)
 }),transparent:true,depthWrite:false,opacity:.81})
 const batches=[]
 function batch(geom,material,n){
  const o=new T.InstancedMesh(geom,material,n);root.add(o);o.frustumCulled=false
  o.instanceMatrix.setUsage(T.DynamicDrawUsage);batches.push(o);return o
 }
 const car=batch(round,paint,count*3),detail=batch(box,paint,count*10),tires=batch(wheel,paint,count*8)
 const glow=batch(box,emit,count*6),shade=batch(new T.PlaneGeometry().rotateX(-PI/2),shadow,count)
 const colors=['#e7e5df','#edeff1','#292e36','#9ca3aa','#871f21','#315265','#d8cdbb','#b8bec9','#253144','#fdf8eb','#2a2932']
 const dummy=new T.Object3D(),local=new T.Object3D(),m=new T.Matrix4(),color=new T.Color()
 function part(o,c,x,y,z,w,h,d){
  local.position.set(x,y,z);local.scale.set(w,h,d);local.updateMatrix()
  o.setMatrixAt(o.count,m.multiplyMatrices(dummy.matrix,local.matrix))
  if(c)o.setColorAt(o.count,color.set(c))
  o.count++
 }
 function draw(x,y,z,angle,id,near,train){
  const bus=train||id%21===5,taxi=!bus&&id%7===1,suv=!bus&&!taxi&&id%3===0
  const w=train?2.89:bus?2.43:suv?2:1.84,l=train?16.8:bus?10.3:suv?4.94:4.54,h=bus?3.13:suv?1.77:1.5
  const body=train?'#77bed4':bus?'#e4dee0':taxi?'#eeddb9':colors[id%colors.length]
  dummy.position.set(x,y+.012,z);dummy.rotation.y=angle;dummy.updateMatrix()
  part(near?car:detail,body,0,h*.38,0,w,h*.48,l)
  part(near?car:detail,'#152836',0,h*.733,bus?0:-.14,w*.92,h*.46,l*(bus?.99:suv?.8:.668))
  part(near?car:detail,taxi?'#b82f26':body,0,h*.959,bus?0:-.17,w*.85,h*.086,l*(bus?.97:suv?.739:.53))
  if(near)part(shade,null,0,.017,0,w*1.72,1,l*1.42)
  for(const s of [-1,1]){
   part(glow,light.night>.2?'#fffbd9':'#ffe6b8',w*.339*s,h*.48,l*.495,w*.235,.138,.117)
   part(glow,'#ff231b',w*.34*s,h*.49,-l*.495,w*.207,.13,.121)
   if(!near)continue
   if(!train){
    for(const a of [-1,1]){
     const r=bus?.5:suv?.387:.338
     part(tires,'#141820',s*w*.458,r,a*l*.319,.241,r*2,r*2)
     part(tires,'#a6afb5',s*(w*.458+.123),r,a*l*.319,.024,r*1.27,r*1.27)
    }
   }
   part(detail,body,s*w*.454,h*.76,-.07,.064,h*.43,.142)
   if(bus)for(const a of [-1,1])part(detail,body,s*w*.454,h*.76,l*.26*a,.084,h*.42,.16)
   else part(detail,body,s*w*.527,h*.675,.978,.28,.138,.238)
  }
  if(!near)return
  part(detail,'#1c2328',0,h*.34,l*.501,w*.57,h*.211,.063)
  part(detail,'#eee8df',0,h*.312,l*.513,.48,.117,.037)
  part(detail,'#fff7ec',0,h*.39,-l*.506,.48,.129,.034)
  if(taxi)part(glow,'#ffd262',0,h+.075,0,.48,.17,.247)
 }
 function reset(){for(const o of batches)o.count=0}
 function flush(){for(const o of batches){o.instanceMatrix.needsUpdate=true;if(o.instanceColor)o.instanceColor.needsUpdate=true}}
 reset()
 return {root,draw,reset,flush}
}
export function streetLife(k,env,opt,live){
 const limit=[105,205,410,640,950][opt.quality],stats=opt.dubai
 const pool=vehiclePool(env,limit+60,opt.light)
 promenade(k,env,opt)
 const focus=V(1e6,0,0)
 let cars=[],walks=[],rails=[],active=[],actors,people,previous=-1,lastStreet=false
 function choose(t){
  focus.copy(opt.focal);lastStreet=opt.street
  active=[...live.values()].filter(i=>i.routes)
  const ranked=kind=>active.flatMap(tile=>nearest(tile,focus,kind)).sort((a,b)=>a.d-b.d)
  cars=[];walks=[];rails=ranked('rail').slice(0,7)
  const rng=random(115)
  for(const item of ranked('drive')){
   const [length,,w,kind,one]=item.path
   const lanes=Math.max(1,Math.floor(w/3.2+.22))
   for(let j=0;j<lanes;j++){
    const sign=one||j>=lanes/2?1:-1
    const n=Math.min(34,Math.max(1,Math.floor(length/(kind===2?47:76))))
    const start=rng(),speed=(kind===2?17.1:6.1)+rng()*4
    for(let i=0;i<n;i++)cars.push({...item,phase:(i+start)*length/n,sign,speed,offset:(j+.5-lanes*.5)*w/lanes,key:item.id*97+j*37+i})
    if(cars.length>=limit)break
   }
   if(cars.length>=limit)break
  }
  cars.length=Math.min(cars.length,limit)
  if(!opt.street)return
  const foot=ranked('walk').filter(q=>q.d<105)
  // Two extra promenades follow the mapped boulevard and the edge of the lake.
  for(const [x,z,X,Z] of [[-176,-176,97,-241],[12,100,60,108]]){
   const len=Math.hypot(X-x,Z-z)
   const d=Math.hypot(x-focus.x,z-focus.z)
   if(d<125)foot.unshift({tile:{x:0,z:0},path:[len,.168,3,0,0,[x,z,0,X,Z,len]],at:Math.min(d,len),d:0})
  }
  for(const q of foot.slice(0,12)){
   const n=Math.min(9,Math.ceil(q.path[0]/13))
   for(let j=0;j<n;j++){
    const len=q.path[0],phase=(j+rng()*.55)*len/n,side=rng()*.97-.485
    walks.push({...q,phase:phase+(j%2?len:0),side,speed:1.02+.48*rng(),weight:q.d+Math.abs(q.at-phase)})
   }
  }
  walks.sort((a,b)=>a.weight-b.weight)
 }
 function spawn(){
  const rng=random(1073),ri=n=>Math.floor(rng()*n)
  people=group(env);actors=[]
  for(let i=0;i<[9,14,24,33,45][opt.quality];i++){
   const person={seed:i*.42,category:'Visitor',appearance:{height:1.57+.36*rng(),walk:1.12,build:.83+rng()*.37,base:i,hair:ri(20),hairColor:ri(8),face:ri(15),headset:0,tone:ri(8),tie:ri(12),accessory:ri(13),shoes:ri(5),suit:ri(16)}}
   const actor=figure(k,people,person,true)
   actor.update=t=>{
    const route=walks[i]
    if(!route){actor.root.position.y=-190;return}
    const {tile,path,phase,speed,side}=route,len=path[0]
    const distance=(t*speed+phase)%(2*len),sign=distance<len?1:-1
    const [x,y,z,angle]=sample(path,sign>0?distance:2*len-distance,side,sign)
    actor.root.position.set(tile.x+x,y+.01,tile.z+z);actor.root.rotation.y=angle
    if(opt.camera.position.distanceTo(actor.root.position)<1.76)actor.root.position.y=-190
    actor.pose(t*speed*.82,'walking')
   }
   actors.push(actor)
  }
  const shade=new T.InstancedMesh(new T.PlaneGeometry(1,1).rotateX(-PI/2),new T.MeshBasicMaterial({
   transparent:true,depthWrite:false,opacity:.77,map:texture(64,64,ctx=>{
    const g=ctx.createRadialGradient(32,32,1,32,32,32);g.addColorStop(0,'#000000b1');g.addColorStop(.38,'#00000065');g.addColorStop(1,'#00000000')
    ctx.fillStyle=g;ctx.fillRect(0,0,64,64)
   })
  }),actors.length)
  shade.frustumCulled=false;people.add(shade)
  const dummy=new T.Object3D()
  crowd(k,actors,people)
  k.tasks.push(()=>{
   if(!people.visible)return
   const dir=opt.light.u.solar.value
   actors.forEach((a,i)=>{
    const stretch=.5+Math.min(1.05,Math.max(0,1-dir.y))
    dummy.position.copy(a.root.position);dummy.position.y+=.028
    dummy.position.x-=dir.x*stretch*.24;dummy.position.z-=dir.z*stretch*.24
    dummy.rotation.y=Math.atan2(dir.x,dir.z);dummy.scale.set(.95,1,stretch+1.02)
    dummy.updateMatrix();shade.setMatrixAt(i,dummy.matrix)
   })
   shade.instanceMatrix.needsUpdate=true
  })
 }
 k.tasks.push((t,dt,camera)=>{
  const enabled=opt.settings().life!==false&&camera.position.y<5300
  pool.root.visible=enabled
  if(people)people.visible=enabled&&opt.street
  if(!enabled){stats.rail=stats.cars=stats.walkers=0;return}
  if(opt.street&&!actors)spawn()
  if(t-previous<(opt.street?.021:.049))return
  previous=t
  if(lastStreet!==opt.street||focus.distanceTo(opt.focal)>(opt.street?28:440)||active.length!==[...live.values()].filter(q=>q.routes).length||active.some(q=>!q.root.parent))choose(t)
  pool.reset()
  for(const {tile,path,phase,sign,speed,offset,key} of cars){
   const length=path[0]
   const [x,y,z,a]=sample(path,((phase+t*speed*sign)%length+length)%length,offset,sign)
   const X=x+tile.x,Z=z+tile.z
   pool.draw(X,y,Z,a,key,Math.hypot(X-camera.position.x,Z-camera.position.z)<145&&camera.position.y<90,false)
  }
  stats.rail=0
  for(const {tile,path,id} of rails){
   for(let c=0;c<5;c++){
    const s=(t*15.3+id*57)%(path[0]+200)-c*17.35
    if(s<9||s>path[0]-9)continue
    const [x,y,z,a]=sample(path,s,0,1)
    pool.draw(tile.x+x,y,tile.z+z,a,id,true,true);stats.rail++
   }
  }
  pool.flush();stats.cars=cars.length;stats.walkers=opt.street?Math.min(walks.length,actors.length):0
 })
}
