import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
export const PI=Math.PI,TAU=PI*2, V=(...a)=>new T.Vector3(...a);
export function random(seed=42){let state=seed>>>0;return ()=>((state=(1664525*state+1013904223)>>>0)/4294967296)}
export function group(parent,x=0,y=0,z=0){const g=new T.Group();g.position.set(x,y,z);parent.add(g);return g}
export function dispose(root){
 const keys=new Set();
 root.traverse(o=>{if(o.geometry)keys.add(o.geometry);if(o.isInstancedMesh)o.dispose();for(const m of [o.material].flat()){if(!m)continue;keys.add(m);if(m.map)keys.add(m.map);if(m.normalMap)keys.add(m.normalMap)}});
 keys.forEach(m=>m.dispose());root.removeFromParent();root.clear()
}
export function texture(w,h,draw){
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
 draw(canvas.getContext('2d'),w,h);
 const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;return tex
}
export function kit(root){
 const mats=new Map(),geos=new Map(),batch=new Map(),tasks=[],targets=[],blocks=[];
 function geom(key,make){if(!geos.has(key))geos.set(key,make());return geos.get(key)}
 function mat(c,metal=.12,rough=.52,glow=0){
  if(c?.isMaterial)return c;
  const k=[c,metal,rough,glow].join('/');
  if(!mats.has(k))mats.set(k,new T.MeshStandardMaterial({color:c,roughness:rough,metalness:metal,emissive:c,emissiveIntensity:glow}));
  return mats.get(k)
 }
 const lit=(color,intensity=1)=>mat(color,.15,.25,intensity);
 const glass=(color='#9cd9ee',alpha=.16)=>{
  const k=color+'-'+alpha;
  if(!mats.has(k))mats.set(k,new T.MeshPhysicalMaterial({color,transparent:true,opacity:alpha,depthWrite:false,roughness:.08,metalness:.32,side:T.DoubleSide}));
  return mats.get(k)
 }
 function mesh(p,g,c,x=0,y=0,z=0,w=1,h=1,d=1){
  const o=new T.Mesh(g,mat(c));p.add(o);o.position.set(x,y,z);o.scale.set(w,h,d);return o
 }
 function box(p,c,x,y,z,w,h,d,r=0){
  if(r>0)return mesh(p,geom([w,h,d,r].join(),()=>new RoundedBoxGeometry(w,h,d,2,Math.min(w/2,h/2,d/2,r))),c,x,y,z)
  return mesh(p,geom('box',()=>new T.BoxGeometry()),c,x,y,z,w,h,d)
 }
 function ball(p,c,x,y,z,w,h=w,d=w,seg=16){
  return mesh(p,geom('sphere'+seg,()=>new T.SphereGeometry(1,seg,Math.ceil(seg*.72))),c,x,y,z,w,h,d)
 }
 function cyl(p,c,x,y,z,r,h,top=r,seg=24){
  const ratio=top/r;return mesh(p,geom('cyl'+ratio+':'+seg,()=>new T.CylinderGeometry(ratio,1,1,seg)),c,x,y,z,r,h,r)
 }
 function ring(p,c,x,y,z,r,t=.025,flat=true,res=64){
  const o=mesh(p,geom('torus'+[r,t,res],()=>new T.TorusGeometry(r,t,8,res)),c,x,y,z);
  if(flat)o.rotation.x=PI/2;return o
 }
 function rod(p,c,a,b,r=.04){
  const v=V(...b).sub(V(...a)),pos=v.clone().multiplyScalar(.5).add(V(...a));
  const o=cyl(p,c,...pos,r,v.length(),r,10);o.quaternion.setFromUnitVectors(V(0,1,0),v.normalize());return o
 }
 function pipe(p,c,points,r=.05){
  return mesh(p,new T.TubeGeometry(new T.CatmullRomCurve3(points.map(pos=>V(...pos))),24,r,8),c)
 }
 function label(p,text,x,y,z,w,h,color='#eef9ff',back='#102437',size=40){
  const tx=texture(768,128,(a,W,H)=>{a.fillStyle=back;a.fillRect(0,0,W,H);a.fillStyle=color;a.textAlign='center';a.textBaseline='middle';a.font='bold '+size+'px Manrope Variable,Arial';a.fillText(text,W/2,H/2,W-34)});
  const m=new T.MeshBasicMaterial({map:tx,side:T.DoubleSide,toneMapped:false});
  return mesh(p,new T.PlaneGeometry(w,h),m,x,y,z)
 }
 function light(p,c,x,y,z,power,range){
  const point=new T.PointLight(c,power,range,2);point.position.set(x,y,z);p.add(point);return point
 }
 function freeze(parent){
  // Batch repeated rigid parts by geometry and material, keeping clickable surfaces separate.
  parent.updateWorldMatrix(true,true);
  const inverse=parent.matrixWorld.clone().invert();
  parent.traverse(o=>{
   if(!o.isMesh||o.isInstancedMesh||o.userData.dynamic||o.material.transparent||o.material.map||o.userData.pick)return;
   const key=o.geometry.uuid+o.material.uuid;
   if(!batch.has(key))batch.set(key,[]);batch.get(key).push(o)
  });
  for(const parts of batch.values()){
   if(parts.length<3)continue;
   const inst=new T.InstancedMesh(parts[0].geometry,parts[0].material,parts.length);
   parts.forEach((p,i)=>{inst.setMatrixAt(i,new T.Matrix4().multiplyMatrices(inverse,p.matrixWorld));p.removeFromParent()});
   inst.computeBoundingSphere();parent.add(inst)
  }
  batch.clear()
 }
 function pick(o,data){o.userData.pick=data;targets.push(o);return o}
 function block(x,z,rx,rz){blocks.push([x,z,rx,rz])}
 return {root,mat,lit,glass,mesh,box,ball,cyl,ring,rod,pipe,label,light,freeze,tasks,targets,blocks,pick,block}
}
export const silver='#9eb2c2',ink='#101c27',brass='#bd9155',warm='#ffcd89',ice='#7ee3ff';

