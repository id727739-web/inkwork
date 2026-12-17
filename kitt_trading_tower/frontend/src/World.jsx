import React,{useEffect,useRef,useState} from 'react';
import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {kit,dispose,PI,V} from './kit';
import {roomScene,cabin} from './interior';
import {views} from './city/views'
import {exterior} from './sky';
function inside(x,z,poly){
 let hit=false;
 for(let i=0,j=poly.length-1;i<poly.length;j=i++){
  const [a,b]=poly[i],[c,d]=poly[j];
  if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)hit=!hit
 }
 return hit
}
const ratio=[.63,.8,1,1.35,1.7],maxFPS=[25,30,60,60,90]
export default function World({room,focus,ride,options,compact=false,state,onPick,report,actions}){
 const mount=useRef(null),refs=useRef({}),[fail,setFail]=useState(false),[ready,setReady]=useState(false)
 refs.current={onPick,report,actions,options}
 useEffect(()=>{
  let renderer
  const holder=mount.current,begin=performance.now()
  setReady(false);setFail(false)
  try{renderer=new T.WebGLRenderer({logarithmicDepthBuffer:!room&&!ride,antialias:options.quality>1,alpha:false,powerPreference:options.quality>=2?'high-performance':'low-power',preserveDrawingBuffer:false})}
  catch(e){setFail('WebGL 2 unavailable. The dashboard remains accessible.');return}
  holder.appendChild(renderer.domElement)
  const canvas=renderer.domElement,scene=new T.Scene(),camera=new T.PerspectiveCamera(63,1,.04,8500)
  const env=new T.Group();scene.add(env)
  const k=kit(env),outdoor=!room&&!ride,control=outdoor?new OrbitControls(camera,canvas):null
  const opt={...options,camera,renderer,compact,settings:()=>refs.current.options,scene,state,room,focus,exterior:outdoor,destination:ride?.to,cleanup:dispose}
  let pixel=Math.min(window.devicePixelRatio,ratio[options.quality]),w=0,h=0
  renderer.setPixelRatio(pixel);renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping
  renderer.toneMappingExposure=outdoor?.94:room?.level<0?.84:1.04
  scene.background=new T.Color('#0b1524')
  const generator=new T.PMREMGenerator(renderer),stage=new RoomEnvironment()
  const probe=generator.fromScene(stage,.04)
  scene.environment=probe.texture;scene.environmentIntensity=outdoor?.95:room?.level<0?.42:.72
  generator.dispose();stage.dispose()
  const keys=new Set(),ray=new T.Raycaster(),ndc=new T.Vector2()
  let dragged=false,held=false,px=0,py=0,pitch=0,yaw=0,paused=false,seat=false
  let counter=0,elapsed=0,loadTime=0,last=0,raf,total=0,statsAt=0,slow=0,stable=0
  const resize=()=>{
   if(!holder.clientWidth||!holder.clientHeight)return
   w=holder.clientWidth;h=holder.clientHeight
   camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false)
  }
  resize()
  const ro=new ResizeObserver(resize);ro.observe(holder)
  let lastView
  const position=()=>{
   if(outdoor){
    lastView=refs.current.options.view||'Burj Khalifa'
    const [eye,target,fov,mode]=typeof lastView==='object'?lastView:views[lastView]
    opt.street=mode==='walk';opt.aerial=mode==='wide';opt.focal=control.target
    control.autoRotate=false;control.enableDamping=false;control.update()
    camera.near=opt.street?.06:.3;camera.far=125000;camera.fov=fov;camera.updateProjectionMatrix()
    camera.position.set(...eye);control.target.set(...target);control.enableDamping=true;control.enablePan=true
    control.minDistance=2;control.maxDistance=75000;control.maxPolarAngle=PI*.5-.004
    control.enabled=!opt.street
    if(opt.street){
     camera.rotation.order='YXZ';camera.lookAt(control.target);yaw=camera.rotation.y;pitch=camera.rotation.x
     control.target.copy(camera.position)
    }else control.update()
   }else if(ride){camera.position.set(0,1.58,1.59);pitch=.025;yaw=0}
   else{
    const b=room.level<0
    camera.position.set(b&&room.type==='pod'?2.86:0,1.64,b?(room.type==='reactor'?18:room.type==='pod'?4.23:9.25):room.geometry.half*.44)
    pitch=b?(room.type==='reactor'?.372:room.type==='pod'?.263:.1):-.058
    yaw=b&&room.type==='pod'?.38:0
    if(b&&room.type==='reactor')camera.position.set(4.5,1.64,17.4),yaw=.219
    if(!b&&['office','trading','lab','technical'].includes(room.type)){
     camera.position.set(.03,1.62,-room.geometry.half*.65)
     yaw=0;pitch=-.071
    }
    const p=room.people.find(e=>e.id===focus)
    if(p&&opt.stations){
     const s=opt.stations[p.slot];camera.position.set(s.x-.86*Math.sin(s.yaw)+1.38*Math.cos(s.yaw),1.46,s.z-.86*Math.cos(s.yaw)-1.38*Math.sin(s.yaw))
     yaw=Math.atan2(camera.position.x-s.x,camera.position.z-s.z);pitch=-.196
    }
   }
  }
  if(outdoor)exterior(k,env,opt).catch(err=>{if(!opt.cancelled){console.error(err);setFail('Tower package failed to load. Reopen this view to retry.')}})
  else if(ride)cabin(k,opt)
  else roomScene(k,opt)
  position()
  function free(x,z){
   if(!opt.boundary)return false
   for(const [a,b] of [[.27,0],[-.27,0],[0,.27],[0,-.27]])if(!inside(x+a,z+b,opt.boundary))return false
   return !k.blocks.some(([a,b,c,d])=>Math.abs(a-x)<c&&Math.abs(z-b)<d)
  }
  function select(e){
   if(!opt.loaded||dragged||opt.street)return
   const rect=canvas.getBoundingClientRect()
   ndc.x=e?2*(e.clientX-rect.left)/rect.width-1:0;ndc.y=e?1-2*(e.clientY-rect.top)/rect.height:0
   ray.setFromCamera(ndc,camera)
   const hit=ray.intersectObjects(k.targets,false)[0]
   if(hit){
    const data=hit.object.userData.pick
    if(data.tower){const n=Math.min(163,Math.max(1,Math.ceil(hit.point.y/632*163)));opt.hover=n;refs.current.onPick({floor:String(n)})}
    else refs.current.onPick(data)
   }
  }
  function down(e){held=true;dragged=false;px=e.clientX;py=e.clientY;canvas.setPointerCapture(e.pointerId)}
  function move(e){if(!held)return
   const dx=e.clientX-px,dy=e.clientY-py
   if(Math.abs(dx)+Math.abs(dy)>1)dragged=true
   if(!outdoor||opt.street){yaw-=dx*.004;pitch=Math.max(-1.45,Math.min(1.45,pitch-dy*.004))}
   px=e.clientX;py=e.clientY
  }
  function up(e){held=false;select(e)}
  function keydown(e){
   if(compact||['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName)||e.ctrlKey||e.altKey||e.metaKey)return
   keys.add(e.code)
   if(!outdoor&&e.code==='KeyE'&&!e.repeat){dragged=false;select(null)}
   if(e.code==='KeyR')position()
   if(!outdoor&&e.code==='KeyC'&&!e.repeat)seat=!seat
  }
  function keyup(e){keys.delete(e.code)}
  function blur(){keys.clear();held=false}
  function visibility(){paused=document.hidden;last=0;blur()}
  canvas.addEventListener('pointerdown',down);canvas.addEventListener('pointermove',move);canvas.addEventListener('pointerup',up)
  window.addEventListener('keydown',keydown);window.addEventListener('keyup',keyup);window.addEventListener('blur',blur);document.addEventListener('visibilitychange',visibility)
  if(actions)actions.current={keys,fly:()=>[[camera.position.x+176,271,camera.position.z+215],[camera.position.x,0,camera.position.z],53],foot:()=>opt.nearestFootway?.(),home:position,sit:()=>seat=!seat,view:(x,z)=>{camera.position.set(x,1.6,z)},stations:opt.stations}
  const tick=now=>{
   if(opt.cancelled)return
   raf=requestAnimationFrame(tick)
   if(paused||document.hidden||!w||!h)return
   const delta=last?now-last:16.67,cap=compact?30:maxFPS[opt.quality]
   if(last&&delta<1000/cap-1)return
   last=now;const dt=Math.min(.09,delta*.001);elapsed+=dt
   if(outdoor&&(refs.current.options.view||'Burj Khalifa')!==lastView)position()
   if(outdoor&&!opt.street){
    control.autoRotate=refs.current.options.rotate;control.autoRotateSpeed=compact?.17:.65;control.update(dt)
    const velocity=dt*(keys.has('ShiftLeft')?3.5:1)*Math.max(7,Math.min(2950,camera.position.y*.37))
    const f=Number(keys.has('KeyW'))-Number(keys.has('KeyS')),s=Number(keys.has('KeyD'))-Number(keys.has('KeyA')),lift=Number(keys.has('KeyE'))-Number(keys.has('KeyQ'))
    if(f||s||lift){
     const a=control.getAzimuthalAngle()
     const delta=V(-f*Math.sin(a)+s*Math.cos(a),lift,-f*Math.cos(a)-s*Math.sin(a)).multiplyScalar(velocity)
     delta.y=Math.max(delta.y,-control.target.y)
     camera.position.add(delta);control.target.add(delta)
    }
    camera.position.y=Math.max(camera.position.y,1.8)
   }else{
    if(!ride){
     const speed=(keys.has('ShiftLeft')?6.6:keys.has('ControlLeft')?1.38:3.26)*dt
     const f=Number(keys.has('KeyW'))-Number(keys.has('KeyS')),s=Number(keys.has('KeyD'))-Number(keys.has('KeyA'))
     const norm=speed/Math.max(1,Math.hypot(f,s))
     const x=camera.position.x+(-f*Math.sin(yaw)+s*Math.cos(yaw))*norm,z=camera.position.z+(-f*Math.cos(yaw)-s*Math.sin(yaw))*norm
     if(opt.street?opt.canWalk(x,camera.position.z):free(x,camera.position.z))camera.position.x=x
     if(opt.street?opt.canWalk(camera.position.x,z):free(camera.position.x,z))camera.position.z=z
     if(s||f||opt.street)seat=false
     if(opt.street)control.target.copy(camera.position)
     camera.position.y=T.MathUtils.lerp(camera.position.y,seat?1.12:keys.has('ControlLeft')?.92:(opt.street?1.79:1.64)+((s||f)?.018*Math.sin(elapsed*9):0),.2)
     yaw+=(Number(keys.has('ArrowLeft'))-Number(keys.has('ArrowRight')))*dt*1.6
    }
    camera.rotation.order='YXZ';camera.rotation.set(pitch,yaw,0,'YXZ')
   }
   for(const fn of k.tasks)fn(elapsed,dt,camera)
   renderer.render(scene,camera)
   if(opt.loaded&&!loadTime){loadTime=Math.round(performance.now()-begin);setReady(true);statsAt=now;total=counter=0}
   if(!loadTime)return
   counter++;total+=delta
   if(now-statsAt>1200){
    const fps=Math.round(counter*1000/total),info=renderer.info
    if(refs.current.options.adaptive===false&&pixel!==Math.min(window.devicePixelRatio,ratio[options.quality])){pixel=Math.min(window.devicePixelRatio,ratio[options.quality]);renderer.setPixelRatio(pixel);slow=0}
    if(refs.current.options.adaptive!==false){
     slow=fps<cap*.64?slow+1:0;stable=fps>=cap*.76?stable+1:0
     const ceiling=Math.min(window.devicePixelRatio,ratio[options.quality])
     if(slow>=2&&pixel>.58){pixel=Math.max(.56,pixel*.82);renderer.setPixelRatio(pixel);slow=0}
     if(stable>=4&&pixel<ceiling){pixel=Math.min(ceiling,pixel/.82);renderer.setPixelRatio(pixel);stable=0}
    }
    refs.current.report?.({...opt.dubai,hour:opt.localHour,altitude:opt.solarAltitude,chamber:opt.chamber,fps,ms:Math.round(total/counter),draws:info.render.calls,triangles:info.render.triangles,textures:info.memory.textures,geometries:info.memory.geometries,pixel:pixel.toFixed(2),loadTime,people:opt.count||0,x:camera.position.x,z:camera.position.z,recommended:fps<20?'Low power':fps<33?'Mobile':'Balanced'})
    counter=total=0;statsAt=now
   }
  }
  raf=requestAnimationFrame(tick)
  return ()=>{opt.cancelled=true;cancelAnimationFrame(raf);ro.disconnect();window.removeEventListener('keydown',keydown);window.removeEventListener('keyup',keyup);window.removeEventListener('blur',blur);document.removeEventListener('visibilitychange',visibility)
   opt.closeCity?.();opt.light?.sun.shadow.dispose();control?.dispose();dispose(env);probe.dispose();renderer.dispose();renderer.forceContextLoss();canvas.remove();if(actions)actions.current=null}
 },[room?.id,ride?.to,options.weather,options.quality,focus,compact])
 return <div ref={mount} className={'viewport '+(ready?'ready':'')} data-room={ride?'cabin':room?.id||'exterior'}>{(!ready||fail)&&<div className="load">{fail||'Preparing scene…'}</div>}</div>
}

