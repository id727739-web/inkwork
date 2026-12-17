import * as T from 'three'
import {group,PI,TAU,V,texture} from '../kit'
import {ParametricGeometry} from 'three/addons/geometries/ParametricGeometry.js'
export function landmarks(k,env,light,opt){
 const {box,cyl,rod,pipe,ring,mat,lit,ball,mesh}=k
 const cream=mat('#f3eee2',.18,.44),pearl=mat('#cdd8dd',.53,.28),glass=mat('#27627c',.48,.21),gold=mat('#dfaa4d',.54,.32)
 const rim=lit('#fff1bc',.69),blue=lit('#84dafa',.63),lantern=lit('#ffbb6e',.85)
 const anchors=[]
 function site(x,z,angle){
  const g=group(env,x,0,z);g.rotation.y=angle;anchors.push(g);return g
 }
 // Sail-shaped hotel. The membrane bows outward between paired trusses.
 const hotel=site(-8956.48,6205.29,-.73)
 cyl(hotel,cream,0,4,0,62,8,56,48)
 for(let j=0;j<52;j++){
  const t=j/52,w=41-21*t,h=10+j*4.74
  for(const s of [-1,1]){
   const wing=group(hotel,s*(w*.55+3),h,-15+13*t)
   wing.rotation.y=-s*.39
   box(wing,glass,0,0,0,w,4.7,30)
   box(wing,pearl,0,2.25,0,w+1,.52,31)
  }
 }
 for(const s of [-1,1]){
  rod(hotel,cream,[s*50,0,-36],[s*7,284,1],3.7)
  const curve=t=>[s*(49-42*t),272*t+9,-21+65*Math.sin(t*PI*.91)]
  pipe(hotel,cream,Array.from({length:14},(_,j)=>curve(j/13)),3.1)
  for(let n=0;n<7;n++){
   const t=n/7
   rod(hotel,pearl,curve(t),[s*(48-t*41),48+t*265,-29+t*30],1.28)
  }
 }
 const sail=new ParametricGeometry((u,v,out)=>{
  const t=v*.913,r=u*2-1
  out.set(r*(46-40*t),272*t+9,-19+(62-14*r*r)*Math.sin(t*PI*.93)+3*Math.sin(v*PI*12))
 },32,96)
 mesh(hotel,sail,new T.MeshStandardMaterial({color:'#fff9e7',side:T.DoubleSide,roughness:.7,emissive:'#22344b',emissiveIntensity:.32}))
 for(let j=0;j<=12;j++){
  const points=[]
  for(let i=0;i<=10;i++){const v=V();sail.parameters.func(i/10,j/12,v);points.push(v.toArray())}
  pipe(hotel,cream,points,.68)
 }
 cyl(hotel,cream,0,282,0,3.8,78,.47)
 box(hotel,pearl,0,214,36,13,5,50);cyl(hotel,cream,0,215,59,15.2,2.5)
 cyl(hotel,'#396954',0,216.37,59,14.4,.33)
 ring(hotel,rim,0,216.61,59,12,.29)
 box(hotel,pearl,0,202,-20,17,5,45)
 for(const s of [-1,1])rod(hotel,cream,[s*14,183,-7],[s*17,202,-43],1.45)
 box(hotel,glass,0,203,-42,66,8,18);box(hotel,cream,0,207,-42,69,2,20)
 // Observation wheel. Each gondola stays level as the hub turns.
 const ain=site(-15181,12977,.58),wheel=group(ain,0,132,0),pods=[]
 for(const s of [-1,1]){
  for(const a of [-1,1])rod(ain,pearl,[a*42,0,s*37],[0,132,s*8],3.3)
  ring(wheel,cream,0,0,s*3,115,1.14,false,160)
  ring(wheel,blue,0,0,s*3,113,.44,false,160)
 }
 rod(ain,cream,[0,132,-12],[0,132,12],7)
 for(let j=0;j<48;j++){
  const a=TAU*j/48,x=115*Math.sin(a),y=115*Math.cos(a)
  for(const s of [-1,1])rod(wheel,pearl,[0,0,s*8],[x,y,-3*s],.19)
  const pod=group(wheel,x,y,0);pods.push(pod)
  box(pod,glass,0,0,0,7,4.3,6,.94).userData.dynamic=true
  box(pod,rim,0,2.1,0,7,.35,6).userData.dynamic=true
 }
 k.freeze(wheel)

 const frame=site(2620,-4244,.51)
 for(const s of [-1,1]){
  box(frame,gold,46*s,75,0,11.3,150,15)
  box(frame,glass,46*s,75,0,6,149,15.35)
  for(const a of [-1,1]){
   for(let j=0;j<20;j++){
    const y=3.76+j*7.48,z=a*7.8
    for(const sign of [-1,1])rod(frame,gold,[46*s+sign*5.2,y-3.74,z],[46*s-sign*5.2,y+3.74,z],.71)
   }
   box(frame,rim,46*s+4.96*a,75,0,.4,150,15.6)
  }
 }
 for(const y of [6,144]){
  box(frame,gold,0,y,0,103,12,16)
  box(frame,'#bf8731',0,y,0,95,6.6,16.3)
  for(let j=-7;j<=7;j++)for(const s of [-1,1])ring(frame,gold,j*6.4,y,s*8.3,3.56,.55,false,12)
 }
 // Original Arabic typography on a double-curved silver shell, not a tracing of the facade artwork.
 const museum=site(756,-2436,-.46)
 ball(museum,'#466b3e',0,-2,0,74,16,58,40)
 const script=texture(4096,1024,(ctx,w,h)=>{
  ctx.fillStyle='#ced5db';ctx.fillRect(0,0,w,h)
  ctx.font='bold 114px Georgia, serif';ctx.direction='rtl';ctx.textAlign='right';ctx.fillStyle='#223543'
  for(let i=0;i<8;i++)ctx.fillText('دبي   آفاق الغد   المستقبل   المعرفة   ابتكار   دبي   آفاق الغد   المستقبل   المعرفة   ابتكار   دبي   آفاق الغد   المستقبل   المعرفة   ابتكار',w+(i%3)*130,114+126*i,w+300)
 })
 const shell=new ParametricGeometry((u,v,o)=>{
  const a=TAU*u,b=TAU*v
  const size=14-5*Math.sin(a)-2*Math.cos(a)
  o.set((36+size*Math.cos(b))*Math.cos(a),47+(21.5+size*.94*Math.cos(b))*Math.sin(a),size*1.58*Math.sin(b))
 },160,48)
 mesh(museum,shell,new T.MeshStandardMaterial({map:script,metalness:.61,roughness:.23,side:T.DoubleSide,emissiveMap:script,emissive:'#1f2c3a'}))
 const twist=site(-13025,12224,.75)
 for(let j=0;j<78;j++){
  const level=group(twist,0,1.965+j*3.925,0)
  level.rotation.y=-PI*j/154
  box(level,glass,0,0,0,35,3.94,40)
  box(level,pearl,0,1.69,0,36,.55,41)
  for(const s of [-1,1])for(const a of [-1,1])box(level,cream,16.8*s,0,19*a,2.2,4.2,2.2)
 }
 const palace=site(-15864,7391,.77),pink=mat('#dc987c'),copper=mat('#468e91',.36)
 for(const s of [-1,1]){
  for(let i=0;i<5;i++){
   const x=s*(38+28*i),h=78-i*7
   box(palace,pink,x,h/2,0,29,h,40)
   for(let j=0;j<Math.floor(h/3.6);j++){
    box(palace,glass,x,2+j*3.54,0,26,2.5,40.5)
    box(palace,cream,x,3+j*3.54,0,27,.56,41)
   }
   for(let j=-3;j<=3;j++)box(palace,pink,x+4*j,h/2,0,.8,h,41.4)
   for(const a of [-1,1]){
    cyl(palace,pink,x-13*s,h*.51,a*17,4.3,h*1.02,4.3,8)
    cyl(palace,copper,x-13*s,h+6,a*17,5.6,14,.34,8)
   }
  }
  pipe(palace,pink,[[s*26,0,0],[s*24,42,0],[s*17,56,0],[0,66,0]],6.5)
 }
 box(palace,pink,0,73,0,55,15,29)
 for(let j=-2;j<=2;j++)cyl(palace,copper,j*11,85,0,6,10,.5,8)
 for(const g of anchors){
  if(g!==ain)k.freeze(g)
  g.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true}})
 }
 k.tasks.push((t,dt,camera)=>{
  for(const g of anchors)g.visible=camera.position.distanceTo(g.position)<(opt.compact?3800:8700)
  wheel.rotation.z=t*.006
  for(const p of pods)p.rotation.z=-wheel.rotation.z
  for(const m of [rim,blue,lantern])m.emissiveIntensity=.1+light.night*1.78+light.dusk*.51
 })
}
