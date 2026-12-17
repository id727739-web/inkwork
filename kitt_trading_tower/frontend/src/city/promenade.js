import * as T from 'three'
import {PI,TAU,V,random,group} from '../kit'
// Bent pinnate leaves. Each frond is one spine with pairs of tapered, drooping leaflets.
function crown(){
 const rng=random(992),positions=[],colors=[]
 function tri(a,b,c,color){for(const v of [a,b,c]){positions.push(...v);colors.push(...color)}}
 for(let i=0;i<17;i++){
  const angle=i*2.39996,spread=2.24+rng()*1.25-i*.067,h=2.9+rng()*.7+i*.092
  const p=(u,v=0,drop=0)=>[(u*spread)*Math.sin(angle)-v*Math.cos(angle),u*h-4.37*u*u-drop,(u*spread)*Math.cos(angle)+v*Math.sin(angle)]
  const color=new T.Color(['#738644','#59814a','#355934','#638845','#809c41'][i%5]).toArray()
  for(let j=0;j<20;j++){
   const u=j/20
   tri(p(u,-.033),p(u,.033),p(u+.05),color)
   if(!j)continue
   for(const s of [-1,1]){
    const width=s*(.47+rng()*.19)*Math.sin(PI*u)**.6
    tri(p(u),p(u+.075),p(u+.151,width,.28+rng()*.22),color)
   }
  }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals()
 return g
}
export function promenade(k,env,opt){
 const {box,ball,mat,lit,cyl,rod,ring}=k,rng=random(139)
 const root=group(env),sand='#cfb797',bronze=mat('#543d2a',.26,.51),wood=mat('#925935'),metal=mat('#343e43',.34,.53)
 const lamp=lit('#ffdc94',.32),leaf=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),fronds=crown()
 function palm(p,x,z){
  const tree=group(p,x,0,z)
  tree.rotation.y=rng()*TAU
  tree.scale.setScalar(.79+.31*rng())
  cyl(tree,bronze,0,3.8,0,.26,7.6,.139,10)
  for(let j=0;j<20;j++)cyl(tree,'#936e50',0,.35+j*.36,0,.274-j*.005,.165,.267-j*.005,8)
  k.mesh(tree,fronds,leaf,0,7.55,0)
  for(let j=0;j<5;j++)ball(tree,'#946423',Math.sin(j)*.24,7.32,Math.cos(j)*.24,.14,.22,.14,8)
 }
 function bench(p,x,z){
  const b=group(p,x,0,z)
  for(const s of [-1,1])box(b,metal,s*.76,.37,0,.081,.47,.47)
  for(let i=0;i<6;i++)box(b,wood,0,.593,-.253+i*.101,2,.07,.092)
  for(const s of [-1,1])box(b,metal,s*.76,.8,.237,.065,.63,.064)
  for(let i=0;i<3;i++)box(b,wood,0,.804+i*.129,.216,2,.11,.058)
 }
 function lighting(p,x,z,road){
  const h=road?9.5:4.8
  cyl(p,metal,x,h*.5,z,.109,h,.067,10)
  cyl(p,metal,x,.45,z,.178,.65,.152,12)
  if(road){
   rod(p,metal,[x,h-.75,z],[x,h+.35,z-2.6],.058)
   box(p,metal,x,h+.34,z-2.68,.37,.11,1.29)
   box(p,lamp,x,h+.26,z-2.68,.33,.083,1.07)
  }else{
   cyl(p,lamp,x,h,z,.129,.72,.126,10)
   cyl(p,metal,x,h+.404,z,.275,.123,.23,10)
  }
 }
 const walk=group(root,12,0,100);walk.rotation.y=-Math.atan2(8,48)
 const street=group(root,-176,0,-176);street.rotation.y=-Math.atan2(-65,273)
 for(const [g,len,road] of [[walk,51,false],[street,280,true]]){
  box(g,sand,len/2,.055,0,len,.18,road?3.5:5.7)
  const n=road?24:11,step=len/n
  for(let j=0;j<=n*5;j++)box(g,'#947c69',j*step/5,.146,0,.017,.007,road?3.5:5.69)
  for(const s of [-1,1])box(g,'#eadecd',len/2,.105,s*(road?1.74:2.79),len,.12,.17)
  for(let i=0;i<n;i++){
   const x=(i+.45)*step
   if(road||i%2===0){
    palm(g,x,road?2.36:-2.28)
    cyl(g,sand,x,.214,road?2.36:-2.28,.74,.36,.83,18)
    cyl(g,'#536837',x,.414,road?2.36:-2.28,.78,.073,.78,18)
   }else bench(g,x,1.88)
   if(i%2===0)lighting(g,x,road?-1.57:2.52,road)
  }
 }
 for(const s of [-1,1])for(let i=0;i<25;i++){
  const a=PI*(.51+i*.038)
  palm(root,s*(90+i*.56)*Math.cos(a),88*Math.sin(a)-20)
 }
 for(let j=0;j<18;j++){
  const a=-.1+j*.151
  palm(root,120*Math.cos(a)-33,83*Math.sin(a)-44)
 }
 const show=group(env,138,0,184)
 const jets=new T.InstancedMesh(new T.CylinderGeometry(.051,.33,1,7),new T.MeshStandardMaterial({transparent:true,opacity:.67,color:'#d8f8ff',roughness:.19,emissive:'#87daef',emissiveIntensity:.39}),174)
 const dummy=new T.Object3D();jets.frustumCulled=false;show.add(jets)
 const fountain=[]
 for(const [x,z,r] of [[-98,43,17],[-56,26,13],[-5,0,20],[52,-17,13],[89,-37,21]]){
  ring(show,'#487575',x,.09,z,r,.19)
  for(let i=0;i<33;i++){
   const a=TAU*i/33
   fountain.push([x+r*Math.cos(a),z+r*Math.sin(a),a,false])
  }
  fountain.push([x,z,0,true])
 }
 jets.count=fountain.length
 k.freeze(root)
 root.traverse(o=>{if(o.isMesh){o.castShadow=o.receiveShadow=true}})
 // Offshore traffic follows short looping routes in open water.
 const boats=[]
 for(const [x,z,r] of [[-10930,5000,690],[-14900,4850,910],[-16820,11360,520],[-17950,7860,410],[-9350,4710,770],[-15493,11603,300]]){
  for(let i=0;i<4;i++){
   const boat=group(env)
   ball(boat,'#eeefec',0,.41,0,3.8,1.63,13,16)
   box(boat,'#e1d6c6',0,1.43,0,6.6,.6,19)
   box(boat,'#294153',0,2.4,-1.7,5.2,1.8,10.6)
   box(boat,'#ffffff',0,3.36,-1.9,5.6,.26,11)
   rod(boat,metal,[0,3,0],[0,8,-2],.14)
   for(const s of [-1,1])ball(boat,'#8bd1c7',s*3.7,.1,-13,.45,.17,12,8).rotation.y=-s*.21
   boat.scale.setScalar(.6+i*.26)
   boats.push({boat,x,z,r:r*(.48+i*.16),a:i*1.77})
  }
 }
 const airplane=group(env),hull=mat('#dde8eb',.21,.36)
 ball(airplane,hull,0,0,0,3,3,29,24);ball(airplane,'#274451',0,.75,24,1.71,.69,2)
 for(const s of [-1,1]){
  const wing=box(airplane,hull,14*s,0,-3,31,.65,6)
  wing.rotation.y=.35*s
  ball(airplane,'#557790',s*13,-1.7,1,1.63,1.63,3.8)
  box(airplane,hull,5*s,1,-22,11,.59,3.8).rotation.y=.34*s
  ball(airplane,lit(s>0?'#64ffd0':'#ff6558',1.8),s*28.5,.1,-8,.43)
 }
 box(airplane,'#b63c47',0,4.1,-23,.49,9.3,4.7).rotation.x=-.44
 k.tasks.push((t,dt,camera)=>{
  root.visible=camera.position.length()<3500
  show.visible=root.visible
  lamp.emissiveIntensity=.08+opt.light.night*2.6+opt.light.dusk*.71
  airplane.visible=opt.settings().life!==false
  const v=(t*81+12400)%30000
  airplane.position.set(v-9000,Math.max(31,1280-v*.067),3700-v*.52);airplane.rotation.y=2.05
  for(const {boat,x,z,r,a} of boats){
   boat.visible=airplane.visible&&Math.hypot(camera.position.x-x,camera.position.z-z)<6900
   if(!boat.visible)continue
   const theta=a+7*t/r
   boat.position.set(x+r*Math.sin(theta),.15+.18*Math.sin(t*.92+a),z+r*Math.cos(theta))
   boat.rotation.y=theta+PI/2;boat.rotation.z=.038*Math.sin(t*.81+a)
  }
  if(!show.visible)return
  jets.material.emissiveIntensity=.092+opt.light.night*1.6+opt.light.dusk*.59
  fountain.forEach(([x,z,a,main],i)=>{
   const h=1.1+(main?56:15)*(.53+.47*Math.sin(x*.04+t*1.41+a*2))*(.79+.21*Math.sin(t*.8+z*.15))
   dummy.position.set(x,h*.5,z);dummy.scale.set(main?2:1,h,main?2:1)
   dummy.rotation.x=main?0:.179*Math.sin(a+t*.71);dummy.rotation.z=main?0:.169*Math.cos(a+t*.71)
   dummy.updateMatrix();jets.setMatrixAt(i,dummy.matrix)
  });jets.instanceMatrix.needsUpdate=true
 })
}
