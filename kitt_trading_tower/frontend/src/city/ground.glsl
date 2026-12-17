float id=texture2D(map,coord).r*255.;
vec2 base=worldPos.xz;
vec2 texel=1./vec2(textureSize(map,0));
float shade=0.;
float coast=0.;
for(int i=0;i<4;i++){
 vec2 off=i==0?vec2(1.,0.):i==1?vec2(0.,1.):i==2?vec2(-1.,0.):vec2(0.,-1.);
 float k=texture2D(map,coord+texel*off).r*255.;
 shade+=step(170.,k)*step(k,180.);
 coast+=step(35.,k);
}
vec3 eye=normalize(cameraPosition-worldPos);
float d=length(cameraPosition-worldPos);
float noise1=softNoise(base*.001);
float noise2=softNoise(base*.015);
float grain=rand2(floor(base*1.1));
float cityLight=night+.45*twilight;
if(id<33.){
 vec2 uv0=base*.072+vec2(timeOfSky*.27,-timeOfSky*.12);
 float wave=softNoise(uv0*.77)+.31*softNoise(uv0*3.4)+.27*sin(dot(base,vec2(.078,.08))+timeOfSky*.8);
 float grad=wave-.63;
 vec3 ripple=normalize(vec3(grad*.113,1.,.068*(softNoise(uv0+vec2(38.,32.))-.6)+grad*.09));
 vec3 refl=reflect(-eye,ripple);
 float shine=pow(max(0.,dot(refl,solar)),490.);
 float sheen=pow(max(0.,dot(refl,solar)),24.);
 float edge=pow(1.-clamp(eye.y,.0,1.),3.);
 vec3 water=mix(vec3(.003,.051,.096),vec3(.011,.219,.24),smoothstep(.11,.87,.49+.34*(noise1-.5)+.28*softNoise(base*.000128))+grad*.09);
 if(id>5.)water=vec3(.009,.206,.212)*(.86+.24*wave);
 diffuseColor.rgb=water*(.81+.22*wave+coast*.121);
 totalEmissiveRadiance+=mix(horizon,zenith,clamp(refl.y,0.,1.))*(.052+edge*.49)*(.51+.57*wave)+radiance*(5.2*shine+.16*sheen);
 totalEmissiveRadiance+=cityLight*vec3(.015,.027,.039)*wave;
}else{
 vec3 sand=mix(vec3(.35,.217,.113),vec3(.67,.51,.32),noise1);
 float ripple=sin(base.x*.035+base.y*.02+noise2*.56+noise1*3.15);
 vec3 c=sand*(.94+.08*noise2+.03*ripple);
 if(id<69.)c=mix(vec3(.055,.122,.06),vec3(.246,.309,.116),noise2);
 if(id>=99.&&id<117.)c=vec3(.89,.755,.57);
 if(id>117.)c=mix(vec3(.21,.21,.214),vec3(.618,.554,.471),.22+.66*noise2);
 if(id>164.)c=mix(vec3(.54,.447,.331),vec3(.66,.65,.6),noise1);
 if(id>196.)c=vec3(.128,.134,.138);
 diffuseColor.rgb=c*(.68+.22*grain)*(1.-.092*shade);
 totalEmissiveRadiance+=vec3(.99,.52,.153)*cityLight*(id>202.? .34+.25*grain :id>120.? .074*grain : .005);
}
