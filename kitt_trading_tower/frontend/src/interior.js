import * as T from 'three';
import {group,TAU,PI,random,texture,ice,silver,brass,warm,ink,V} from './kit';
import {figure,crowd} from './people';
import {atmosphere,city} from './sky';
import {core} from './underground';
const walnut='#64452f',black='#111924';
function stone(k,dark,seed){
 const rng=random(seed)
 const tx=texture(512,512,(a,w,h)=>{
  a.fillStyle=dark?'#27313e':'#c3bab0';a.fillRect(0,0,w,h)
  for(let i=0;i<600;i++){
   const x=rng()*w,y=rng()*h
   a.strokeStyle=rng()>.45?'#ffffff0d':'#0000000a'
   a.beginPath();a.moveTo(x,y);a.bezierCurveTo(x+10,y-5,x+15,y-2,x+35,y-16);a.stroke()
  }
  for(let i=0;i<7;i++){
   let x=rng()*w;a.strokeStyle='#fbebd41f';a.lineWidth=rng()*3;a.beginPath();a.moveTo(x,0);
   for(let y=0;y<512;y+=5){x+=rng()*10-8.5;a.lineTo(x,y)}a.stroke()
  }
  a.strokeStyle='#171e24aa';a.lineWidth=3;a.strokeRect(0,0,512,512)
 });
 tx.wrapS=tx.wrapT=T.RepeatWrapping;tx.repeat.set(.42,.42)
 return new T.MeshStandardMaterial({map:tx,roughness:.33,metalness:.18,side:T.DoubleSide});
}
function monitor(k,opt){
 let last=0;
 const tx=texture(768,416,()=>{})
 function update(){
  const s=opt.state.current,canvas=tx.image,a=canvas.getContext('2d')
  a.fillStyle='#061320';a.fillRect(0,0,768,416);a.fillStyle='#10273a';a.fillRect(0,0,768,66)
  a.fillStyle='#b9daf5';a.font='bold 27px Arial';a.fillText('KITT   /   '+opt.room.name.toUpperCase(),22,41,724)
  a.fillStyle='#6be3cc';a.font='bold 23px monospace';a.fillText('KITT-SIM    •    OFFLINE SIMULATION',20,105)
  if(s?.bars?.length){
   const b=s.bars.slice(-52),low=Math.min(...b.map(x=>x.l)),high=Math.max(...b.map(x=>x.h)),y=x=>341-202*(x-low)/(high-low||1)
   for(let i=0;i<5;i++){a.fillStyle='#1b3341';a.fillRect(20,130+i*53,720,1)}
   b.forEach((v,i)=>{a.fillStyle=v.c>v.o?'#52e0bd':'#fb876e';a.fillRect(i*14+22,y(v.h),2,y(v.l)-y(v.h));a.fillRect(i*14+19,y(Math.max(v.c,v.o)),8,Math.abs(y(v.c)-y(v.o))+2)})
   a.fillStyle='#f6fbff';a.font='24px monospace';a.fillText(s.mode.toUpperCase()+'    '+b.at(-1).c.toFixed(3)+'    '+opt.room.service+'    #'+s.seq,20,391)
  }else{a.fillStyle='#a1b6cb';a.fillText('Service unavailable',20,251)}
  tx.needsUpdate=true
 }
 update()
 k.tasks.push(t=>{if(t-last>2){last=t;update()}})
 return new T.MeshBasicMaterial({map:tx,toneMapped:false})
}
function desk(k,p,person,screen,style){
 const {box,cyl,mat,ball,rod,lit,pick}=k,ap=person.appearance;
 const top=style==='lab'||style==='underground'?'#bccbd3':style==='suite'?walnut:['#394457','#675345','#805f47','#a29b90'][ap.base%4];
 const frame=mat('#586777',.66,.35)
 box(p,top,0,.745,.68,1.92,.082,.86,.025)
 for(let s of [-1,1]){
  box(p,frame,s*.81,.38,.69,.067,.72,.44)
  box(p,frame,s*.81,.045,.69,.125,.065,.72)
 }
 const count=style==='trading'?3:person.monitors
 for(let i=0;i<count;i++){
  const n=i-(count-1)/2,w=count===1?1.04:count===2?.79:.59
  const mount=group(p,-n*w,0,.903-.13*Math.abs(n));mount.rotation.y=PI-n*.33
  box(mount,frame,0,.807,0,.24,.028,.21)
  box(mount,frame,0,.961,-.045,.055,.34,.044)
  box(mount,black,0,1.184,0,w,.39,.042,.016)
  pick(box(mount,screen,0,1.186,.023,w-.025,.36,.006),{screen:person})
  ball(mount,lit(ice,.77),w*.42,.998,.022,.005)
 }
 box(p,'#1c2633',0,.803,.423,.46,.022,.145)
 for(let i=0;i<4;i++)box(p,'#606f81',0,.816,.379+.029*i,.43,.005,.014)
 ball(p,ink,-.338,.803,.406,.041,.023,.067)
 box(p,black,.55,.42,.71,.24,.53,.45,.02)
 box(p,lit(ice,.8),.55,.47,.481,.16,.008,.01)
 if(ap.base%2===0){cyl(p,ap.base%4?'#ddc9aa':'#467387',.675,.853,.465,.05,.13,.057,12);cyl(p,'#3b261e',.675,.919,.465,.048,.002,.048,12)}
 if(ap.base%3===0)box(p,'#adc0cf',.426,.8,.513,.19,.018,.25)
 if(ap.base%4===0)plant(k,p,.74,.786,.829,.23)
 const chair=group(p,0,0,0)
 cyl(chair,frame,0,.21,0,.047,.39)
 for(let i=0;i<5;i++){
  const x=.29*Math.cos(i*TAU/5),z=.29*Math.sin(i*TAU/5);
  rod(chair,black,[0,.145,0],[x,.069,z],.028);ball(chair,black,x,.046,z,.04)
 }
 box(chair,'#222c37',0,.412,0,.51,.092,.48,.045)
 box(chair,'#222c37',0,.755,-.224,.47,.704,.072,.036).rotation.x=-.11
 box(chair,frame,0,.624,-.266,.072,.58,.04)
 for(let s of [-1,1])box(chair,black,s*.285,.643,.003,.055,.046,.255)
}
function plant(k,p,x,y,z,size=1){
 const g=group(p,x,y,z);g.scale.setScalar(size);
 k.cyl(g,'#afa08a',0,.265,0,.21,.53,.32,16);
 for(let i=0;i<10;i++){
  const a=i*2.4,r=i%3*.09+.06;
  const leaf=k.ball(g,i%2?'#307655':'#194b3d',Math.cos(a)*r,.87+(i%3)*.13,Math.sin(a)*r,.095,.46,.058,8);
  leaf.rotation.z=-Math.cos(a)*.5;leaf.rotation.x=Math.sin(a)*.5
 }
}
function furniture(k,g,room,screen,rng){
 const {box,ball,cyl,ring,label,pick,mat,lit,block}=k
 const r=room.geometry.half,h=room.height;
 const a=r*.57;const accent=lit(room.accent,.66)
 const premium=['suite','board','lobby','cafe','observation'].includes(room.type)
 const oak=mat(walnut,.14,.42),gold=mat(brass,.74,.22)
 if(premium){
  const desk=group(g,0,0,-a*.5)
  if(room.type==='lobby'||room.type==='cafe'){
   box(desk,oak,0,.5,0,5.25,1,.97,.075)
   box(desk,'#d7cdbb',0,1.04,0,5.43,.12,1.12,.05)
   for(let j=0;j<38;j++)box(desk,brass,-2.5+j*.135,.54,.497,.033,.81,.04)
   box(desk,lit(warm,1.7),0,.12,.534,5.1,.035,.02)
   if(room.type==='cafe'){
    for(let j=0;j<3;j++){
     const x=-1.46+j*1.46
     box(desk,ink,x,1.44,0,.61,.68,.5,.04)
     box(desk,silver,x,1.61,.26,.56,.14,.05)
     cyl(desk,'#dedbd6',x,1.17,.339,.067,.142)
    }
   }else pick(box(desk,screen,0,1.399,0,1.22,.57,.036),{screen:room.people[0]})
   block(0,-a*.5,2.95,.85)
  }else{
   const size=room.type==='board'?2.43:1.55
   box(desk,oak,0,.775,0,size*2,.115,1.4,.05)
   for(let s of [-1,1])box(desk,brass,s*(size-.35),.36,0,.13,.72,1.1)
   for(let i=0;i<6;i++){
    const x=(i%3-1)*size*.64,s=i>2?1:-1
    box(desk,ink,x,.475,s*1.1,.48,.12,.52,.055)
    box(desk,ink,x,.74,s*1.34,.5,.57,.1,.049)
    cyl(desk,silver,x,.23,s*1.1,.072,.41)
   }
   block(0,-a*.5,size+.35,1.66)
  }
  for(let s of [-1,1]){
   const couch=group(g,s*a*.8,0,.66);couch.rotation.y=-s*PI/2
   box(couch,'#ab9b88',0,.248,0,2.65,.465,.83,.09);box(couch,'#c7b59d',0,.595,-.32,2.65,.54,.23,.09)
   for(let i=-1;i<2;i++)box(couch,'#e1d3bb',i*.844,.51,.07,.824,.15,.652,.064)
   block(s*a*.8,.66,.68,1.57)
   plant(k,g,s*a*.78,0,-a*.61,1.14)
  }
  ring(g,lit(warm,1.75),0,h-.51,-a*.5,1.5,.04)
  if(room.id==='76'){
   cyl(g,mat('#3289ac',.54,.21),0,.064,-r*1.73,3.54,.115,3.54,48)
   ring(g,gold,0,.14,-r*1.73,3.6,.084)
   block(0,-r*1.73,3.71,3.71)
  }
 }else{
  const display=group(g,0,0,-a*.86)
  const w=Math.min(r*.76,6.6)
  box(display,ink,0,h*.46,0,w+.18,h*.84,.225,.07)
  pick(box(display,screen,0,h*.49,.125,w,Math.min(w*.48,h*.68),.022),{screen:room.people[0]})
  box(display,accent,0,.21,.12,w,.036,.035)
  block(0,-a*.86,w/2+.24,.48)
  for(let s of [-1,1]){
   plant(k,g,s*(w/2+.78),0,-a*.86,.92)
   if(room.type==='technical'||room.type==='lab'){
    for(let i=0;i<4;i++){
     const rack=group(g,s*a*.84,0,(i-1.5)*.995);rack.rotation.y=-s*PI/2
     box(rack,black,0,1.263,0,.91,2.526,.75,.033)
     for(let j=0;j<14;j++){
      box(rack,'#435364',0,.22+j*.156,.389,.79,.124,.038)
      box(rack,j%3?accent:lit(warm,.68),-.24,.22+j*.156,.416,.21,.018,.013)
     }
    }
    block(s*a*.84,0,.71,2.31)
   }
  }
 }
 if(room.escalators){
  for(let s of [-1,1]){
   const ex=group(g,s*1.15,0,-r*1.35)
   for(let j=0;j<20;j++)box(ex,mat('#616e75',.68,.37),0,.08+j*.18,-j*.33,1.66,.18,.36)
   for(let x of [-.87,.87])k.rod(ex,brass,[x,.94,.13],[x,4.35,-6.27],.056);
   block(s*1.15,-r*1.35-3,1.1,3.72)
  }
 }
}
function above(k,opt,env,g,screen){
 const room=opt.room,h=room.height,r=room.geometry.half,rng=random(room.seed)
 const {box,cyl,ring,mat,lit,label,pick,block}=k,outline=room.outline
 const shape=new T.Shape(outline.map(([x,z])=>new T.Vector2(x,-z)))
 const floor=k.mesh(g,new T.ShapeGeometry(shape),stone(k,!['cafe','lobby','observation'].includes(room.type),room.seed));floor.rotation.x=-PI/2
 const roof=k.mesh(g,floor.geometry,new T.MeshStandardMaterial({color:'#394656',side:T.DoubleSide}),0,h,0);roof.rotation.x=-PI/2
 const bright=lit(warm,1.7),mullion=mat('#566775',.74,.26),cornice=mat('#bda27e',.66,.36)
 for(let i=0;i<outline.length;i++){
  const [x,z]=outline[i],[a,b]=outline[(i+1)%outline.length],len=Math.hypot(x-a,z-b)
  const panel=group(g,(x+a)/2,0,(z+b)/2);panel.rotation.y=-Math.atan2(b-z,a-x)
  box(panel,mullion,0,.16,0,len+.02,.32,.115)
  box(panel,cornice,0,h-.14,0,len+.02,.28,.13)
  box(panel,bright,0,h-.3,0,len,.018,.09)
  for(let j=0;j<Math.ceil(len/2.5);j++)box(panel,mullion,len*(j/Math.ceil(len/2.5)-.5),h/2,0,.067,h,.108)
  box(panel,k.glass('#a8d7f0',.075),0,h/2,0,len,h-.6,.023)
 }
 for(let w=0;w<3;w++){
  const wing=group(g);wing.rotation.y=w*TAU/3
  const L=room.geometry.wings[w]
  for(let s of [-1,1]){
   const offset=s*r*.66
   for(let z=r*.78;z<L-r*.67;z+=7){
    cyl(wing,mullion,offset,h/2,-z,.233,h)
    cyl(wing,cornice,offset,h-.13,-z,.305,.25)
    cyl(wing,cornice,offset,.12,-z,.305,.24)
   }
   box(wing,bright,s*r*.315,h-.093,-L*.525,.07,.045,L*.83)
   box(wing,cornice,s*r*.315,.011,-L*.525,.03,.01,L*.83)
  }
  for(let j=0;j<Math.floor(L/4);j++){
   box(wing,ink,0,h-.045,-j*4,2.4,.08,.29)
   box(wing,lit('#dcefff',1.22),0,h-.095,-j*4,2.29,.032,.18)
  }
  if(L>r*1.7)plant(k,wing,0,0,-L+1,1.3)
 }
 ring(g,brass,0,.015,0,r*.54,.021);ring(g,bright,0,h-.075,0,r*.57,.049)
 label(g,room.id.padStart(3,'0')+'   /   '+room.name.toUpperCase(),0,h-.476,-r*.52,Math.min(6.6,r*.78),.52,room.accent,ink,35)
 furniture(k,g,room,screen,rng)
 const key=k.light(env,'#fff0d6',0,h-.36,0,53,18)
 k.light(env,room.accent,0,h-.46,-r,34,17)
 const stations=[]
 const starts=[0,0,0]
 for(let i=0;i<room.staff.length;i++){
  const wing=(Math.floor(i/2)+room.pattern)%3,direction=i%2?1:-1
  const order=Math.floor(starts[wing]++/2)
  const offset=direction*r*(.39+.024*(room.pattern%4))
  const z=-(r*.8+order*2.44+.12*(room.pattern%3))
  const angle=wing*TAU/3
  const vec=V(offset,0,z).applyAxisAngle(V(0,1,0),angle)
  stations.push({x:vec.x,z:vec.z,yaw:angle+direction*PI/2,wing,direction})
 }
 opt.boundary=outline
 return stations
}
export function roomScene(k,opt){
 const env=k.root,room=opt.room,basement=room.level<0;
 if(!basement){
  const style=atmosphere(opt.scene,env,k,opt)
  city(k,env,style,opt,room.geometry.z)
 }
 const g=group(env),screen=monitor(k,opt)
 const stations=basement?core(k,opt,env,g,screen):above(k,opt,env,g,screen)
 const actors=[]
 const ao=texture(96,96,(a,w,h)=>{
  const grad=a.createRadialGradient(48,48,2,48,48,48)
  grad.addColorStop(0,'#000000b5');grad.addColorStop(.52,'#00000062');grad.addColorStop(1,'#00000000');a.fillStyle=grad;a.fillRect(0,0,w,h)
 })
 const shade=new T.MeshBasicMaterial({map:ao,transparent:true,opacity:.92,depthWrite:false})
 const plane=new T.PlaneGeometry()
 const shadows=new T.InstancedMesh(plane,shade,room.people.length*2),dummy=new T.Object3D()
 dummy.rotation.x=-PI/2;shadows.frustumCulled=false;env.add(shadows)
 function shadow(i,x,z,w,d,r){dummy.position.set(x,.012,z);dummy.scale.set(w,d,1);dummy.rotation.z=r;dummy.updateMatrix();shadows.setMatrixAt(i,dummy.matrix);shadows.instanceMatrix.needsUpdate=true}
 
 const budget=[8,15,32,55,90][opt.quality],visible=room.people.slice(0,budget);
 if(opt.focus&&!visible.some(p=>p.id===opt.focus)){const found=room.people.find(p=>p.id===opt.focus);if(found)visible[visible.length-1]=found}
 opt.stations=stations
 for(const p of room.people){
  const station=stations[p.slot],{x,z,yaw}=station
  const furniture=group(g,x,0,z);furniture.rotation.y=yaw
  desk(k,furniture,p,screen,room.type)
  shadow(p.slot*2,x+.5*Math.sin(yaw),z+.5*Math.cos(yaw),3.7,2.4,yaw);shadow(p.slot*2+1,x,z,1.45,1.45,0)
  k.block(x+.33*Math.sin(yaw),z+.33*Math.cos(yaw),1.08,1.08)
 }
 for(const p of visible){
  const {x,z,yaw}=stations[p.slot]
  const actor=figure(k,env,p,opt.quality>=2),proxy=k.box(env,new T.MeshBasicMaterial({visible:false}),x,.85,z,.65,1.64,.58)
  k.pick(proxy,{person:p})
  const manager=p.category==='Gemini',phase=p.offset%70
  actor.update=t=>{
   const event=opt.state.current?.events?.find(e=>e.service===p.service)
   const handling=event&&Date.now()/1000-event.ts<7
   const cycle=(t+phase)%70
   let action=handling?(event.kind==='rejected'?'alert':'headset'):cycle<29?'typing':cycle<43?'reading':cycle<51?'coffee':cycle<65?'typing':'review'
   let bx=x,bz=z,theta=yaw
   if(p.id!==opt.focus&&((manager&&p.slot%3===0)||(!manager&&p.slot%7===5))){
    let dist=1.6+.5*Math.sin(.53*t+p.seed);
    const reach=basement?1.85:Math.max(1.63,Math.min(2.6,room.geometry.half*.245))
    bx-=Math.sin(yaw)*reach;bz-=Math.cos(yaw)*reach
    let walk=Math.sin(.64*t+p.seed)
    bx+=Math.cos(yaw)*walk*1.23;bz-=Math.sin(yaw)*walk*1.23
    theta=Math.abs(walk)>.83?yaw:yaw+(Math.cos(.64*t+p.seed)>0?PI/2:-PI/2)
    action=Math.abs(walk)>.83?'inspect':'walking'
   }
   if(room.type==='board'&&p.slot%2)action='meeting'
   shadow(p.slot*2+1,bx,bz,1.3,1.08,theta);actor.root.position.set(bx,0,bz);actor.root.rotation.y=theta
   proxy.position.set(bx,.85,bz);actor.pose(t,action);p.currentMotion=action
  }
  actors.push(actor)
 }
 crowd(k,actors,env)
 k.freeze(g)
 const lift=group(env,0,0,basement?16:room.geometry.half*.93)
 if(!basement)lift.position.z=room.geometry.half*.8
 lift.rotation.y=PI
 const {box,label,pick,lit,mat}=k
 box(lift,ink,0,1.65,-.41,3.65,3.3,.81)
 for(let s of [-1,1]){
  box(lift,mat(brass,.66,.28),s*1.5,1.52,.11,.21,3.04,.26)
  box(lift,mat('#827054',.6,.32),s*.68,1.4,.08,1.34,2.8,.085)
  box(lift,lit(warm,1.6),s*1.32,1.41,.148,.025,2.82,.031)
 }
 pick(label(lift,'LIFT    /    '+room.id,0,2.983,.14,2.69,.325,warm,ink,42),{lift:true})
 pick(box(lift,lit(room.accent,.6),1.696,1.33,.16,.184,.48,.082),{lift:true})
 k.block(0,lift.position.z,1.96,.79)
 opt.loaded=!opt.waitAsset;opt.count=actors.length
}
export function cabin(k,opt){
 const {box,lit,mat,rod,cyl,label}=k,p=k.root,metal=mat('#c39960',.72,.23);
 p.add(new T.HemisphereLight('#fff2cd','#928474',1.25));k.light(p,warm,0,2.85,0,19,6)
 box(p,stone(k,false,503),0,-.055,0,4,.11,4)
 for(let s of [-1,1]){
  box(p,walnut,s*2,1.7,0,.09,3.4,4)
  box(p,metal,s*1.94,1.72,0,.03,3.42,2.81)
  rod(p,metal,[s*1.83,.94,-1.89],[s*1.83,.94,1.89],.04)
  box(p,lit(warm,2),s*1.81,3.23,0,.048,.044,4)
  const door=box(p,metal,s*.811,1.46,-1.84,1.614,2.92,.09)
  k.tasks.push(t=>door.position.x=s*(.811+Math.max(0,1-t*1.7,(t-3.1)*1.5)*1.46))
  box(p,ink,s*1.834,1.55,-1.83,.437,3.1,.1)
 }
 box(p,ink,0,1.7,-2.01,4.1,3.41,.1)
 box(p,walnut,0,1.7,2,4,3.4,.1)
 box(p,metal,0,3.35,0,4,.1,4)
 box(p,lit('#fff3d4',1.7),0,3.27,0,3,.04,2.9)
 label(p,'KITT     •     '+opt.destination,0,3.086,-1.825,2.34,.302,warm,ink)
 opt.loaded=true
}

