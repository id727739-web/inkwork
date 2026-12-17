// Solar highlights stay attached to the curved normals of the authored Blender facade.
export function reflectSky(mat,lighting){
 const pane=/glass|Gulf/.test(mat.name)
 const silver=/Argent|White fin|Spire/.test(mat.name)
 if(!pane&&!silver)return
 mat.customProgramCacheKey=()=>pane?'solar-glass':'solar-chrome'
 mat.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,lighting.u)
  shader.fragmentShader='uniform vec3 zenith,horizon,solar,radiance; uniform float night,twilight,daylight;\n'+shader.fragmentShader
   .replace('#include <opaque_fragment>',`
   vec3 surfN=normalize(inverseTransformDirection(normal,viewMatrix));
   vec3 toEye=normalize(inverseTransformDirection(vViewPosition,viewMatrix));
   vec3 ray=reflect(-toEye,surfN);
   float rim=pow(1.-clamp(dot(toEye,surfN),0.,1.),2.);
   float glint=max(0.,dot(ray,solar));
   float edge=sin(atan(ray.x,ray.z)*48.);
   float band=fract(sin(floor(atan(ray.x,ray.z)*42.)*.742)*177.3);
   float skyline=smoothstep(-.19+band*.21,-.13+band*.21,ray.y);
   vec3 reflected=mix(horizon,zenith,smoothstep(-.085,.55,ray.y));
   vec3 clearcoat=reflected*(.35+.65*skyline)*(.86+.14*edge);
   clearcoat+=radiance*(pow(glint,86.)*.74+pow(glint,930.)*3.);
   clearcoat*=${pane?'vec3(.29,.64,.97)*(.41+.52*rim)':'vec3(.86,.95,1.)*(.54+.42*rim)'};
   outgoingLight+=clearcoat+vec3(.071,.147,.233)*(night*.31+twilight*.21);
   #include <opaque_fragment>`)
 }
}
