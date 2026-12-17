import * as T from 'three'
import ground from './ground.glsl?raw'
import facade from './facade.glsl?raw'
import streets from './streets.glsl?raw'

const common=`
varying vec3 worldPos;
varying vec2 coord;
varying float typeCode;
varying vec3 flatN;
uniform vec3 zenith;
uniform vec3 horizon;
uniform vec3 solar;
uniform vec3 radiance;
uniform float timeOfSky;
uniform float daylight;
uniform float night;
uniform float twilight;
float rand2(vec2 p){
 vec3 p3=fract(p.xyx*vec3(.1031,.1030,.0973));
 p3+=dot(p3,p3.yzx+33.33);
 return fract((p3.x+p3.y)*p3.z);
}
float softNoise(vec2 p){
 vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
 return mix(mix(rand2(i),rand2(i+vec2(1.,0.)),f.x),mix(rand2(i+vec2(0.,1.)),rand2(i+vec2(1.)),f.x),f.y);
}
float stripe(float v,float width){
 float d=abs(fract(v+.5)-.5);
 return 1.-smoothstep(width,width+min(.25,fwidth(v)),d);
}
`
export function surface(kind,light,map){
 const mat=new T.MeshLambertMaterial({color:0xffffff,map:map||null,side:kind==='road'?T.DoubleSide:T.FrontSide})
 mat.name='Dubai '+kind
 mat.customProgramCacheKey=()=>kind
 mat.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,light.u)
  const varyings='varying vec3 worldPos; varying vec2 coord; varying float typeCode; varying vec3 flatN;'
  shader.vertexShader=varyings+(map?'':'attribute float code;')+'\n'+shader.vertexShader.replace('#include <worldpos_vertex>',`
  #include <worldpos_vertex>
  worldPos=(modelMatrix*vec4(transformed,1.)).xyz;
  coord=uv;
  typeCode=${map?'0.':'code'};
  flatN=(modelMatrix*vec4(normal,0.)).xyz;
  `)
  shader.fragmentShader=common+shader.fragmentShader
    .replace('#include <map_fragment>','')
    .replace('#include <color_fragment>',kind==='ground'?ground:kind==='buildings'?facade:streets)
    .replace('#include <fog_fragment>','')
    .replace('#include <tonemapping_fragment>',`
    float distanceFog=length(cameraPosition-worldPos);
    float aerial=1.-exp(-pow(distanceFog*fogDensity*.65,1.55));
    vec3 aerialColor=mix(horizon,zenith,.08);
    gl_FragColor.rgb=mix(gl_FragColor.rgb,aerialColor,clamp(aerial,0.,.97));
    #include <tonemapping_fragment>`)
 }
 return mat
}
