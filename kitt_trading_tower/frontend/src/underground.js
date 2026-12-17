import * as T from 'three';
import {group,TAU,PI,random,ice,silver,brass,warm,ink,V} from './kit';
import {figure} from './people';
import {loader} from './sky';
export function core(k,opt,env,g,screen){
 const {cyl,ball,mat,mesh,box,lit,ring,rod,pipe,label,pick,block,light,tasks,glass}=k;
 const room=opt.room,hero=room.type==='reactor',machine=room.type==='pod',net=room.type==='network',idx=room.machine||0
 const color=hero?'#59ddff':room.accent,hot=lit(color,2.4),line=lit(color,1.08),metal=mat('#556574',.71,.32),pale=mat('#afbdc5',.7,.24),dark=mat('#172532',.44,.34)
 const height=room.height,radius=hero?29:22,reactor=group(g,0,0,-3),motion=group(env,0,0,-3)
 const rng=random(room.seed)
 env.add(new T.HemisphereLight('#abcffe','#53668a',1.25));opt.scene.fog=new T.FogExp2('#081822',.014)
 opt.scene.background=new T.Color('#091623')
 light(env,color,0,4,.7,165,27);light(env,'#f3d9b8',1,5,11,82,21);light(env,'#b5dfff',-10,7,-4,115,28)
 cyl(g,dark,0,-.17,0,radius,.34,radius,96);cyl(g,metal,0,height,0,radius,.35,radius,96)
 const side=32;
 for(let j=0;j<side;j++){
  const a=j*TAU/side,wall=group(g,Math.sin(a)*radius,0,Math.cos(a)*radius);wall.rotation.y=a
  const w=2*radius*Math.tan(PI/side)+.05
  box(wall,metal,0,height/2,0,w,height,.37)
  box(wall,dark,0,height/2,-.26,w-.42,height-.46,.36)
  box(wall,pale,-w*.46,height/2,-.38,.18,height,.46)
  for(let s=1;s<height;s+=3.8){
   box(wall,ink,0,s,-.57,w-.94,1.4,.15)
   box(wall,j%4?line:lit(warm,1),0,s+.71,-.68,w-1,.083,.045)
   for(let q=0;q<4;q++)box(wall,metal,0,s-.46+q*.285,-.669,w-1.22,.087,.07)
  }
  if(j%2===0){
   cyl(wall,pale,w*.31,height/2,-.81,.16,height,.16,10)
   box(wall,lit('#dcefff',1.1),-.7,height-.66,-.81,1.46,.11,.21)
  }
 }
 for(const r of [6,8.75,11.8,16.75,20.5])ring(g,r===11.8?hot:metal,0,.03,0,r,.051,true,96)
 for(let i=0;i<24;i++){
  const a=i*TAU/24
  rod(g,metal,[Math.cos(a)*6,.011,Math.sin(a)*6],[Math.cos(a)*(radius-1),.011,Math.sin(a)*(radius-1)],.035)
  const frame=group(g);frame.rotation.y=a
  box(frame,pale,0,height-.41,radius*.57,.32,.6,radius*.81)
  box(frame,line,0,height-.74,radius*.57,.088,.05,radius*.81)
 }
 if(hero||machine){
  const R=hero?5.25:2.15,H=hero?24:7.7
  for(const [y,r,d,c] of [[.22,1.49,.44,metal],[.5,1.32,.15,hot],[.755,1.22,.35,ink],[1.04,1.12,.19,pale],[H,1.12,.6,metal],[H+.46,1.3,.24,line],[H+1,1.4,.68,dark]]){
   cyl(reactor,c,0,y,0,r*R,d,r*R,64)
  }
  cyl(reactor,glass(color,.042),0,H*.5+.4,0,R,H-1,R,80)
  for(let i=0;i<(hero?16:6+idx);i++){
   const a=TAU*i/(hero?16:6+idx),s=Math.sin(a),c=Math.cos(a),frame=group(reactor);frame.rotation.y=a
   const thick=i%2?.13:.24
   cyl(frame,metal,0,(height+H)/2,1.12*R,thick,height-H,thick,12)
   if(i%3===0&&(hero||c>-.5)){
    box(frame,pale,0,H/2,-R*1.03,.22,H-.32,.36)
    box(frame,line,0,H/2,-R*1.03+.2,.07,H-.42,.04)
   }
   for(let j=0;j<(hero?5:3);j++){
    const radial=R*1.22+j*.21
    pipe(frame,j===1?line:j%2?pale:ink,[[j*.18,H+.36,radial],[j*.25,H+2.2,radial+.9],[j*.31,H+2.6,radial+3],[j*.28,height-1,radius*.74],[j*.23,height-1.3,radius-3]],j===1?.047:.115)
   }
   if(i%2===0&&(hero||c<.95)){
    const arm=group(motion,R*1.48*s,1.1,R*1.48*c);arm.rotation.y=a
    const base=group(arm,0,.85,0)
    cyl(arm,dark,0,.49,0,.29,1,.24,16)
    ball(base,pale,0,0,0,.27)
    rod(base,metal,[0,0,0],[0,1.1,.4],.185);ball(base,dark,0,1.1,.4,.233)
    rod(base,pale,[0,1.1,.4],[0,1.91,-.44],.126);ball(base,hot,0,1.91,-.44,.102)
    tasks.push(t=>base.rotation.x=Math.sin(t*.44+i)*.15)
   }
  }
  if(hero){
   cyl(reactor,lit('#e8fcff',4),0,H/2,0,.63,H,1.21,48)
   for(let i=0;i<7;i++){
    const halo=group(motion,0,2.56+i*3.13,0)
    ring(halo,i%2?line:hot,0,0,0,R*.85,.13,true,96)
    ring(halo,metal,0,.26,0,R*.928,.22,true,96)
    for(let j=0;j<12;j++){
     const mount=group(halo);mount.rotation.y=j*TAU/12
     box(mount,pale,0,.19,R*.943,.83,.57,.49)
     box(mount,hot,0,.19,R*.943+.26,.56,.11,.06)
    }
    k.freeze(halo);tasks.push(t=>{halo.rotation.y=(i%2?1:-1)*t*.19;halo.rotation.z=.137*Math.sin(t*.69+i)})
   }
   for(let j=0;j<6;j++){
    const a=TAU*j/6
    const wire=pipe(reactor,line,Array.from({length:22},(_,i)=>[Math.cos(a+i*.48)*1.8,1+i*1.07,Math.sin(a+i*.48)*1.8]),.065)
   }
   for(let y of [6.8,14.4,22.4]){
    for(let r of [10.2,12.2,18.3]){
     ring(reactor,dark,0,y,0,r,.41,true,96);ring(reactor,pale,0,y+1.27,0,r,.06,true,96)
     ring(reactor,line,0,y-.38,0,r,.046,true,96)
     for(let j=0;j<24;j++)cyl(reactor,metal,r*Math.cos(TAU*j/24),y+.69,r*Math.sin(TAU*j/24),.036,1.22,.036,6)
    }
    for(let j=0;j<6;j++){const bridge=group(reactor);bridge.rotation.y=j*TAU/6;box(bridge,metal,0,y,18,1.48,.24,15);box(bridge,lit(warm,1.25),0,y-.14,18,.18,.05,15)}
   }
   const pos=Float32Array.from({length:1800},(_,i)=>i%3===1?rng()*H:(rng()-.5)*8)
   const sparks=new T.Points(new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(pos,3)),new T.PointsMaterial({color:'#d7faff',size:.075,transparent:true,opacity:.8}))
   motion.add(sparks);tasks.push((t,dt)=>{sparks.rotation.y=t*.27;for(let i=1;i<pos.length;i+=3)pos[i]=(pos[i]+dt*1.36)%H;sparks.geometry.attributes.position.needsUpdate=true})
   block(0,-3,7.88,7.88)
  }else{
   const seed=room.people[0],actor=figure(k,motion,{...seed,machine:idx,accent:color,shell:['#ecefee','#ced6dd','#b87142','#263f73','#272d35','#6559a0','#67aa81','#837466','#9297df'][idx]})
   actor.root.scale.multiplyScalar(1.7)
   let asset=null,head,arms=[]
   const widths=[1,.94,.97,1.09,1.13,.91,1.11,.94,.98],heights=[1,1.03,1,1.025,1.04,.99,1,.88,.96]
   opt.waitAsset=true
   loader().loadAsync('/assets/entity'+idx+'.glb').then(result=>{
    if(opt.cancelled){opt.cleanup(result.scene);return}
    const nodes=result.scene.children.slice()
    if(nodes.length!==4||!nodes.every(o=>o.userData.provider===room.provider))throw Error('Incorrect chamber asset')
    asset=result.scene
    motion.add(asset)
    // Quantization moves origins to bounding-box centres. Recreate mechanical joint pivots.
    for(const node of nodes){
     const kind=node.userData.piece,side=kind==='Left'?1:kind==='Right'?-1:0
     if(kind==='Chassis')continue
     const pivot=group(asset,side*.297*widths[idx],(side?1.552:1.757)*heights[idx],0)
     node.position.sub(pivot.position);pivot.add(node)
     if(!side)head=pivot
     else arms.push([pivot,side])
    }
    asset.scale.setScalar(1.88)
    actor.root.visible=false
    opt.chamber=room.provider
   }).catch(err=>{if(!opt.cancelled){console.error(err);opt.chamber='Fallback'}}).finally(()=>{opt.loaded=true})
   tasks.push(t=>{
    const unit=asset||actor.root
    unit.position.y=(asset?2.08:2.49)+.087*Math.sin(.84*t+.16*idx)
    unit.rotation.y=.39+.12*Math.sin(t*.61)
    if(!asset){actor.pose(t,'idle');return}
    head.rotation.y=.16*Math.sin(.65*t+idx)
    head.rotation.x=.095+.062*Math.cos(t*.55+idx)
    for(const [pivot,s] of arms){pivot.rotation.z=s*(.085+.035*Math.sin(t*.87));pivot.rotation.x=-.113+.061*Math.cos(t*.8+s)}
   })
   for(let j=0;j<idx+4;j++){
    const a=j*TAU/(idx+4)
    pipe(reactor,j%3?ink:line,[[Math.cos(a)*1.3,H,Math.sin(a)*1.3],[Math.cos(a)*1.12,6.32,Math.sin(a)*1.12],[Math.cos(a)*.86,5.95,-.46-Math.abs(Math.sin(a))*.29],[Math.cos(a)*.25,4.84+heights[idx]*.23,-.224]],.05)
   }
   for(let i=0;i<3+idx%4;i++){
    const brace=group(motion,0,1.67+i*(2.18/(2+idx%4)),0)
    if(idx%3===0)ring(brace,idx===0&&i===2?lit('#8879ff',1.8):line,0,0,0,1.8,.029,true,64)
    else if(idx%3===1){const points=Array.from({length:7},(_,j)=>[2*Math.cos(TAU*j/6),.21,2*Math.sin(TAU*j/6)]);for(let z=0;z<6;z++)if(z!==1)rod(brace,i%2?metal:line,points[z],points[z+1],.037)}
    else for(let j=0;j<8;j++){if(j===0||j===1||j===7)continue;const part=group(brace);part.rotation.y=j*PI/4;box(part,j%2?dark:line,0,0,2.16,.63,.18,.09)}
    tasks.push(t=>{brace.rotation.y=.38+.21*Math.sin(t*.45+i);brace.rotation.x=.12*Math.sin(t*.45+i+idx)})
   }
   label(reactor,room.provider.toUpperCase()+'   /   COGNITION UNIT',0,1.03,3.19,4.2,.51,color,ink,38)
   block(0,-3,3.4,3.4)
  }
 }else if(net){
  cyl(reactor,metal,0,.52,0,5.3,1.05,5.3,80)
  ring(reactor,line,0,1.1,0,5,.12)
  for(let i=0;i<95;i++){
   const a=rng()*TAU,r=1.1+rng()*3.4,h=.2+rng()*1.66
   box(reactor,i%5?mat('#2b7898',.54,.18,.19):line,Math.sin(a)*r,1+h*.5,Math.cos(a)*r,.22,h,.22)
  }
  for(let i=0;i<8;i++)cyl(reactor,i%2?line:pale,0,1.35+i*.566,0,.6-i*.07,.57,.55-i*.07,10)
  const domains=['Market','Strategy','Risk','Gateway','Research','News','Oracle','Atlas','Portfolio','Engineering','Systems']
  domains.forEach((service,i)=>{
   const a=i*TAU/domains.length,x=8*Math.cos(a),z=8*Math.sin(a),y=2.5+i%3*.45
   const start=V(0,3.5,0),end=V(x,y,z),wire=rod(reactor,metal,[...start],[...end],.046)
   pick(wire,{network:service});pick(ball(reactor,line,x,y,z,.32),{network:service})
   const dot=ball(motion,hot,0,0,0,.12)
   tasks.push(t=>{const ev=opt.state.current?.events?.find(e=>e.service===service)||opt.state.current?.research?.find(e=>e.service===service)
    dot.visible=ev&&Date.now()/1000-ev.ts<30;dot.position.lerpVectors(start,end,(t*.39+i*.18)%1)})
  })
  block(0,-3,5.62,5.62)
 }else{
  const path=room.type==='tunnel'
  for(let s of [-1,1])for(let i=0;i<6;i++){
   const z=-14+i*4.6,x=s*(path?3.9:5.7)
   box(g,dark,x,2.3,z,.4,4.61,.62)
   box(g,line,x*.94,2.2,z,.06,4.36,.32)
   if(s===1)box(g,metal,0,4.66,z,x*2.15,.39,.66)
   if(!path){
    const rack=group(g,x,0,z);rack.rotation.y=-s*PI/2
    box(rack,metal,0,1.36,.2,2.28,2.7,.45)
    pick(box(rack,screen,0,1.48,.44,2.06,1.28,.035),{screen:room.people[0]})
   }
   block(x,z,.73,path?.53:1.55)
  }
  label(g,room.name.toUpperCase(),0,2.5,-12,6,.86,color,ink)
 }
 const badges=label(g,room.id+'    •    '+room.name.toUpperCase(),0,hero?27:5,-3,7,.77,color,ink)
 if(machine)badges.position.set(0,8.98,0)
 const stations=room.staff.map((id,i)=>{
  const a=TAU*(i+.48)/room.staff.length,r=hero?15:machine?9.5:13
  return {x:r*Math.sin(a),z:r*Math.cos(a)-1.7,yaw:a+PI}
 })
 opt.boundary=Array.from({length:48},(_,j)=>[(radius-1)*Math.cos(TAU*j/48),(radius-1)*Math.sin(TAU*j/48)])
 return stations
}

