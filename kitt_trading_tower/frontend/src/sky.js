import * as T from 'three'
import {random,ice,V} from './kit'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {localSolar,solar} from './city/sun'
import skyFragment from './city/atmosphere.glsl?raw'
import {reflectSky} from './city/towerGlass'
import {city} from './city/stream'
export {city}
export const loader=()=>new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const C=c=>new T.Color(c),sat=x=>Math.min(1,Math.max(0,x)),smooth=(a,b,x)=>T.MathUtils.smoothstep(x,a,b)
export function atmosphere(scene,env,k,opt){
 const u={}
 for(const key of ['zenith','horizon','solar','radiance'])u[key]={value:key==='solar'?V(0,1,0):C(0)}
 for(const key of ['timeOfSky','cloud','daylight','night','twilight'])u[key]={value:0}
 const dome=new T.Mesh(new T.SphereGeometry(102000,36,22),new T.ShaderMaterial({
  uniforms:u,vertexShader:'varying vec3 direction; void main(){direction=position;vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}',
  fragmentShader:skyFragment,side:T.BackSide,depthWrite:false,depthTest:true
 }))
 dome.frustumCulled=false;dome.renderOrder=900;env.add(dome)
 scene.fog=new T.FogExp2('#dde4eb',.000115)
 const hemi=new T.HemisphereLight('#fff','#888',1),sun=new T.DirectionalLight('#fff',2)
 env.add(hemi,sun,sun.target)
 const outdoor=opt.exterior
 const shadows=outdoor&&opt.quality>=2&&!opt.compact
 if(shadows){
  sun.castShadow=true
  sun.shadow.mapSize.setScalar(opt.quality===2?2048:4096)
  sun.shadow.bias=-.00015;sun.shadow.normalBias=.09;sun.shadow.radius=2
  opt.renderer.shadowMap.enabled=true
  opt.renderer.shadowMap.type=T.PCFShadowMap
  opt.renderer.shadowMap.autoUpdate=false
 }
 const dark=C('#03112c'),clear=C('#175496'),blue=C('#27468d'),sand=C('#ffd1a0'),peach=C('#e98073'),nightHaze=C('#38446a')
 const light={u,sun,hemi,shadows,night:0,daylight:0}
 opt.light=light
 const focus=V(0,0,0),dir=u.solar.value
 let last='',lastRadius=0
 function set(t,camera){
  const settings=opt.settings(),local=localSolar()
  const hour=settings.hour==='Dubai'?local.hour:settings.hour==='Cycle'?(local.set-1.6+t*.134)%24:Number(settings.hour)
  const weather=settings.weather
  const key=hour.toFixed(3)+weather+opt.aerial+opt.street
  u.timeOfSky.value=t
  if(camera)dome.position.copy(camera.position)
  const f=opt.focal||focus
  let radius=opt.street?145:opt.aerial?3100:1580
  if(camera&&outdoor)radius=Math.max(95,Math.min(radius,camera.position.distanceTo(f)*1.35))
  if(key===last&&focus.distanceTo(f)<radius*.16&&Math.abs(radius-lastRadius)<radius*.12)return
  last=key;lastRadius=radius;focus.copy(f)
  const pos=solar(hour,local.day)
  dir.set(pos.east,pos.up,pos.south)
  const overcast=weather==='Rain',dust=weather==='Dust',mist=weather==='Fog'
  u.cloud.value=overcast?.98:mist?.81:weather==='Clouds'?.72:.16
  const daylight=smooth(-.1,.38,pos.up),twilight=Math.exp(-Math.pow((pos.up-.021)/.166,2)),night=1-smooth(-.178,.021,pos.up)
  light.night=u.night.value=night;light.daylight=u.daylight.value=daylight;light.dusk=u.twilight.value=twilight
  opt.localHour=hour;opt.solarAltitude=Math.asin(pos.up)*180/Math.PI
  const horizon=u.horizon.value.copy(nightHaze).lerp(C('#9fc8de'),daylight).lerp(peach,twilight*.89)
  const zenith=u.zenith.value.copy(dark).lerp(clear,daylight).lerp(blue,twilight*.74)
  if(dust||mist||overcast){
   const gray=C(dust?'#c69c6e':mist?'#c0c6c8':'#657887').multiplyScalar(.14+.82*daylight+.28*twilight)
   horizon.lerp(gray,.91);zenith.lerp(gray,.62)
  }
  scene.fog.color.copy(horizon)
  scene.fog.density=(mist?.00097:dust?.00039:overcast?.00027:.000128)*(opt.aerial?.15:1)
  const ray=smooth(-.035,.037,pos.up)*(overcast?.14:mist?.27:dust?.54:1)
  u.radiance.value.copy(C('#ffaf58')).lerp(C('#fff6de'),smooth(.015,.42,pos.up)).multiplyScalar(ray*1.06)
  hemi.color.copy(C('#6a87c2')).lerp(C('#d5e9ff'),daylight).lerp(C('#c4b0cd'),twilight*.5)
  hemi.groundColor.copy(C('#27334a')).lerp(sand,daylight*.64+twilight*.35)
  hemi.intensity=.21+daylight*.85+twilight*.32
  sun.color.copy(C('#ff8c43')).lerp(C('#fff5de'),smooth(-.02,.37,pos.up))
  sun.intensity=ray*(2.15+daylight*1.34)
  sun.target.position.copy(f);sun.position.copy(f).addScaledVector(dir,4800)
  if(shadows){
   sun.shadow.bias=opt.street?-.000014:-.00011
   const c=sun.shadow.camera
   Object.assign(c,{left:-radius,right:radius,top:radius,bottom:-radius,near:1,far:9400});c.updateProjectionMatrix()
   opt.renderer.shadowMap.needsUpdate=true
  }
  if(outdoor){scene.environmentIntensity=.024+.152*daylight+.068*twilight;opt.renderer.toneMappingExposure=1.09-.13*daylight}
 }
 set(0)
 k.tasks.push((t,dt,camera)=>set(t,camera))
 if(opt.weather==='Rain'){
  const rng=random(247),a=new Float32Array(4000*6)
  for(let i=0;i<a.length;i+=6){a[i]=rng()*60-30;a[i+1]=rng()*50-25;a[i+2]=rng()*60-30;a[i+3]=a[i]+.063;a[i+4]=a[i+1]-.54;a[i+5]=a[i+2]}
  const drops=new T.LineSegments(new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(a,3)),new T.LineBasicMaterial({color:'#c7e0f6',transparent:true,opacity:.22,depthWrite:false}))
  env.add(drops);k.tasks.push((t,dt,cam)=>{drops.position.copy(cam.position);for(let i=1;i<a.length;i+=6){a[i]-=dt*18;if(a[i]<-25)a[i]+=50;a[i+3]=a[i]-.54}drops.geometry.attributes.position.needsUpdate=true})
 }
 return light
}
export async function exterior(k,env,opt){
 const lighting=atmosphere(opt.scene,env,k,opt)
 const world=city(k,env,lighting,opt)
 const result=await loader().loadAsync('/assets/tower.glb')
 if(opt.cancelled){opt.cleanup(result.scene);return}
 const tower=result.scene;env.add(tower)
 const lamps=new Set()
 tower.traverse(o=>{
  if(!o.isMesh)return
  o.castShadow=true;o.receiveShadow=true
  o.material.envMapIntensity=1.46
  reflectSky(o.material,lighting)
  if(o.material.name.includes('Occupied'))lamps.add(o.material)
  k.pick(o,{tower:true})
 })
 const beacon=k.ball(env,k.lit('#ff8c56',2.2),0,828,0,1.65)
 k.tasks.push((t,dt,cam)=>{
  beacon.visible=(t%1.5)<.2;tower.visible=cam.position.length()<14000
  for(const mat of lamps)mat.emissiveIntensity=.08+lighting.night*3.1+lighting.dusk*.88
 })
 await world.ready
 if(opt.cancelled)return
 opt.renderer.shadowMap.needsUpdate=true;opt.loaded=true
}
