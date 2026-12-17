import * as T from 'three';
import {group,TAU,PI,random,silver,ice,ink,brass,warm,V} from './kit';
const suits=['#25354a','#a08f74','#363a46','#365251','#604257','#304662','#65594e','#648199','#34404a','#424569','#3c302e','#d1d6dd','#32455d','#4c494a','#647274','#222735'];
const skins=['#71452c','#a5643e','#d48b5e','#f3bf98','#b87d51','#945839','#d99c78','#efc69f'];
const hair=['#201b1a','#3e2e28','#806244','#9d7654','#443129','#1c191b','#e2c48e','#6a4e42','#93948e'];
const themes=['#78c9ee','#e5b55b','#86eecc','#a1b0f2','#d18275','#9fcdde','#7ba8de','#cdb287','#c0c6d9','#d0b1c6','#b35c77','#6ed5ab'];
export function figure(k,p,person,full=true){
 const {ball,box,cyl,rod,ring,mat,lit}=k,ap=person.appearance,robot=person.category==='Gemini'||person.machine!==undefined;
 const shell=person.shell||['#d7e5ee','#445364','#c3cbda','#dddfeb'][ap.base%4],accent=person.accent||themes[ap.tie];
 const tourist=person.category==='Visitor',casual=tourist&&ap.base%5>0
 const suit=casual?['#ece8dc','#6b7b6e','#eceae8','#9b6c4a','#266670','#39455b','#c67b4e','#526e87','#984742','#dbc498','#37564e','#794558'][ap.tie]:robot?mat(shell,.48,.29):person.category==='Scientist'?'#dce5eb':person.category==='Security officer'?'#1e2b43':suits[ap.suit];
 const pants=casual?['#152538','#28272e','#b59c76','#304461','#4c4749'][ap.shoes]:suit
 const skin=robot?mat(shell,.55,.27):skins[ap.tone],trim=robot?lit(accent,.85):accent,black='#141b25';
 const root=group(p),body=group(root,0,.9,0);
 root.scale.set(ap.build*ap.height/1.82,ap.height/1.82,ap.height/1.82);
 // Local forward is +Z. Torso and paired limbs use common joint pivots.
 ball(body,pants,0,.04,0,.186,.149,.12);
 cyl(body,suit,0,.29,0,.172,.44,.238,16).scale.z*=.56;
 ball(body,suit,0,.49,0,.24,.093,.132);
 cyl(body,skin,0,.577,0,.071,.15,.062);
 cyl(body,robot?black:'#e5eced',0,.526,0,.11,.08,.092);
 if(robot){
  ball(body,black,0,.335,.106,.125,.139,.035)
  ring(body,trim,0,.344,.143,.065,.008,false,20)
  ball(body,trim,0,.344,.145,.032)
  for(let i=0;i<3;i++)cyl(body,black,0,.14+i*.049,0,.182,.018,.18,12).scale.z*=.63
 }else if(casual){
  cyl(body,suit,0,.521,0,.138,.065,.09,18).scale.z=.83
  if(ap.base%3===0){
   ball(body,'#263141',0,.309,-.158,.183,.243,.11)
   box(body,trim,0,.27,-.264,.122,.023,.016)
   for(const s of [-1,1])box(body,'#324355',.142*s,.414,.106,.039,.266,.036).rotation.z=-s*.18
  }
  if(ap.base%4===0)box(body,'#ede5d7',0,.335,.132,.157,.046,.008)
 }else{
  ball(body,'#edf1ee',0,.435,.115,.087,.134,.02)
  box(body,trim,0,.387,.136,.035,.23,.015).rotation.z=.04
  for(const s of [-1,1])box(body,suit,s*.089,.397,.107,.081,.303,.047).rotation.z=-s*.39
  box(body,'#ccdae0',-.113,.36,.15,.076,.052,.009)
  box(body,trim,-.113,.37,.155,.07,.009,.005)
  if(ap.accessory%2===1)box(body,trim,.143,.433,.12,.064,.018,.015)
 }
 const head=group(body,0,.67,0);head.scale.x=.94+(ap.face%7)*.021;
 const eyes=[];
 if(robot){
  ball(head,skin,0,.078,0,.132,.155,.134,24)
  ball(head,mat('#0a1929',.61,.14),0,.07,.066,.123,.102,.107,24);
  for(let s of [-1,1]){
   const led=ball(head,trim,s*.045,.072,.164,.028,.009,.008)
   led.rotation.z=.12*s;eyes.push(led)
   const ear=cyl(head,black,.128*s,.073,0,.066,.041);ear.rotation.z=PI/2
   ring(head,trim,.151*s,.073,0,.044,.006,false,18).rotation.y=PI/2
   if(ap.hair%2===1)box(head,skin,.08*s,.2,.04,.019,.08,.065).rotation.z=-s*.28
  }
  rod(head,trim,[-.04,.181,.086],[.04,.181,.086],.006)
 }else{
  const hc=hair[ap.hairColor];
  ball(head,skin,0,.083,0,.103,.139,.11,24)
  ball(head,skin,0,.019,.034,.087,.092,.084)
  ball(head,skin,0,.024,.115,.017,.031,.023)
  ball(head,hc,0,.138,-.026,.111,.106,.108)
  const fringe=ball(head,hc,(ap.hair%3-1)*.025,.171,.053,.092,.052,.061)
  fringe.rotation.z=(ap.hair%2?1:-1)*.2
  if(ap.hair%4===0)ball(head,hc,0,.13,-.126,.074,.072,.071)
  if(ap.hair%4===1)ball(head,hc,0,.06,-.082,.121,.194,.083)
  if(ap.hair%4===2)for(let i=0;i<5;i++)ball(head,hc,(i-2)*.037,.203,.022,.037,.054,.047)
  for(let s of [-1,1]){
   ball(head,skin,.099*s,.041,0,.021,.036,.023);
   const iris=ball(head,black,.041*s,.061,.106,.010,.007,.006,10);eyes.push(iris);
   if(full){
    ball(head,hc,.041*s,.084,.103,.024,.004,.006,10).rotation.z=.08*s
    if(ap.accessory%3===0)ring(head,black,.041*s,.061,.114,.028,.003,false,12)
   }
  }
  ball(head,'#884e40',0,-.013,.111,.029,.004,.005,12)
  if(ap.face%5===0)ball(head,hc,0,-.044,.076,.066,.033,.031)
  if(casual&&ap.base%6===1){
   ball(head,trim,0,.175,-.012,.121,.092,.122)
   ball(head,trim,0,.148,.115,.109,.011,.084)
  }
  if(ap.headset!==0){
   ball(head,black,.115,.047,.003,.026,.046,.039)
   rod(head,black,[.132,.047,.02],[.056,-.009,.143],.005)
   ball(head,accent,.056,-.009,.143,.012)
  }
 }
 const arms=[],legs=[]
 for(const s of [-1,1]){
  const arm=group(body,.225*s,.46,0);arms.push(arm)
  ball(arm,suit,0,0,0,.082,.085,.085)
  cyl(arm,suit,0,-.147,0,.058,.275,.081,12)
  const elbow=group(arm,0,-.28,0);arm.elbow=elbow
  ball(elbow,casual?skin:robot?black:suit,0,0,0,.061)
  cyl(elbow,casual?skin:suit,0,-.126,0,.045,.244,.061,12);
  cyl(elbow,casual?skin:robot?trim:'#ecedf0',0,-.243,0,.046,.029,.045,12)
  ball(elbow,skin,0,-.309,.008,.044,.077,.037)
  const leg=group(body,.096*s,0,0);legs.push(leg)
  cyl(leg,pants,0,-.215,0,.075,.425,.092,12)
  const knee=group(leg,0,-.424,0);leg.knee=knee
  ball(knee,robot?black:pants,0,0,0,.078);
  cyl(knee,pants,0,-.205,0,.053,.39,.074,12)
  ball(knee,robot?skin:['#332725','#14181c','#493123','#18263c','#221b1d'][ap.shoes],0,-.415,.057,.068,.058,.136)
 }
 const cup=cyl(arms[0].elbow,'#e1e4dc',0,-.33,.047,.042,.101,.047,12)
 const phase=person.seed*2.7
 function pose(t,activity){
  const u=t*ap.walk+phase,walk=activity==='walking',seated=['typing','reading','headset','coffee','meeting','alert','review'].includes(activity)
  body.position.y=seated?.504:.9+(walk?.022*Math.abs(Math.sin(u*5)):0)+.004*Math.sin(u*2.2)
  body.rotation.y=walk?.07*Math.sin(u*5):.035*Math.sin(u)
  body.rotation.x=seated?.05:0
  head.rotation.x=(seated?.16:-.01)+.046*Math.sin(u*1.65)+(activity==='review'?.1*Math.sin(t*5):0)
  head.rotation.y=(activity==='reading'?.5:.23)*Math.sin(u*.75)
  const blink=(u%4.5)<.1
  for(const o of eyes)o.visible=!blink
  cup.visible=activity==='coffee'
  for(let i=0;i<2;i++){
   const sign=i===0?-1:1,arm=arms[i],leg=legs[i]
   const swing=sign*Math.sin(u*5)
   leg.rotation.x=seated?-1.49:walk?swing*.48:sign*.045
   leg.knee.rotation.x=seated?1.52:walk?.48*Math.max(0,sign*Math.cos(u*5)):.055
   arm.rotation.z=sign*(seated?.12:.095)
   arm.rotation.x=seated?-.36:walk?-swing*.31:0
   arm.elbow.rotation.x=seated?-1.25:-.12
   arm.elbow.rotation.z=-sign*(seated?.39:.065)
   if(seated&&activity==='typing')arm.elbow.rotation.x+=.052*Math.sin(13*u+i*4)
   if((activity==='headset'||activity==='alert')&&i===1){arm.rotation.z=.62;arm.rotation.x=-.57;arm.elbow.rotation.x=-2.38;arm.elbow.rotation.z=-.42}
   if(activity==='coffee'&&i===0){arm.rotation.x=-.84;arm.elbow.rotation.x=-1.87;arm.elbow.rotation.z=.61;cup.rotation.x=2.15}
   if(activity==='inspect'||activity==='meeting'){arm.rotation.x=-.65-.12*Math.sin(u);arm.elbow.rotation.x=-.91}
  }
 }
 pose(0,'typing');return {root,pose}
}
// Keep transforms for the articulation, send repeated mesh parts to the GPU in batches.
export function crowd(k,actors,parent){
 const batches=new Map(),tmp=new T.Matrix4(),color=new T.Color()
 parent.updateWorldMatrix(true,true);
 for(const a of actors){
  a.root.updateWorldMatrix(true,true)
  a.root.traverse(o=>{
   if(!o.isMesh)return
   const key=o.geometry.uuid+':'+(o.material.emissiveIntensity>.1?'signal':o.material.metalness>.35?'metal':'cloth')
   if(!batches.has(key))batches.set(key,[])
   batches.get(key).push(o)
  })
  a.root.visible=false
 }
 const drawing=[]
 for(const [key,parts] of batches){
  const mat=new T.MeshStandardMaterial({color:0xffffff,roughness:key.endsWith('cloth')?.67:.3,metalness:key.endsWith('metal')?.55:.09})
  if(key.endsWith('signal')){mat.emissive.set(0x244965);mat.emissiveIntensity=.9}
  const inst=new T.InstancedMesh(parts[0].geometry,mat,parts.length)
  inst.frustumCulled=false;inst.instanceMatrix.setUsage(T.DynamicDrawUsage)
  parts.forEach((o,i)=>inst.setColorAt(i,o.material.color))
  parent.add(inst);drawing.push([inst,parts])
 }
 const inv=parent.matrixWorld.clone().invert()
 let last=-1
 k.tasks.push((t,dt,camera)=>{
  if(!parent.visible||t-last<.032)return;last=t
  for(const actor of actors){
   if(actor.next>t)continue
   const dist=camera.position.distanceTo(actor.root.position)
   actor.next=t+(dist>14?.23:dist>7?.085:0)
   actor.update(t);actor.root.updateWorldMatrix(true,true)
  }
  for(const [mesh,parts] of drawing){
   for(let i=0;i<parts.length;i++){
    const o=parts[i];tmp.multiplyMatrices(inv,o.matrixWorld)
    if(!o.visible)tmp.makeScale(0,0,0)
    mesh.setMatrixAt(i,tmp)
   }
   mesh.instanceMatrix.needsUpdate=true
  }
 })
}

