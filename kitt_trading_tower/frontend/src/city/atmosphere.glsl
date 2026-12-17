varying vec3 direction;
uniform vec3 zenith, horizon, solar, radiance;
uniform float timeOfSky, cloud, daylight, night, twilight;
float hash(vec2 p){
 vec3 p3=fract(p.xyx*vec3(.1031,.1030,.0973));
 p3+=dot(p3,p3.yzx+33.33);
 return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);
}
float layer(vec2 p){
 float sum=0.,scale=.54;
 for(int i=0;i<5;i++){
  sum+=scale*noise(p);
  p=mat2(1.63,-1.23,1.23,1.63)*p+4.4;
  scale*=.49;
 }
 return sum;
}
void main(){
 vec3 v=normalize(direction);
 float t=max(v.y,0.);
 float mu=max(0.,dot(v,solar));
 float lift=1.-exp(-t*4.8);
 vec3 c=mix(horizon,zenith,lift);
 c+=vec3(.88,.24,.055)*twilight*pow(mu,3.)*exp(-abs(v.y)*5.);
 vec3 sc=radiance*(.092*pow(mu,4.)+.18*pow(mu,29.)+.51*pow(mu,270.)+1.8*pow(mu,3100.));
 c+=sc;
 float sun=smoothstep(.999973,.999986,mu);
 c+=sun*radiance*8.;
 vec3 moonDir=normalize(vec3(-solar.x,abs(solar.y)*.52+.16,-solar.z+.32));
 float moon=max(dot(v,moonDir),0.);
 c+=vec3(.75,.86,1.)*night*(.17*pow(moon,190.)+.19*pow(moon,3400.)+2.7*smoothstep(.99991,.999927,moon));
 if(t>.001){
  vec2 p=v.xz/(t+.041)*1.25+vec2(timeOfSky*.0034,timeOfSky*.0018);
  p.y*=1.72;
  float n=layer(p);
  float mask=smoothstep(.74-cloud*.35,.87-cloud*.26,n)*smoothstep(.006,.085,t)*min(1.,.36+cloud);
  vec3 rim=vec3(1.,.79,.58)*twilight*(.6+pow(mu,5.));
  vec3 shade=mix(vec3(.72,.79,.87),vec3(.16,.211,.288),smoothstep(.42,.89,n));
  vec3 clouds=shade*(daylight*1.25+.06)+rim*(1.-n*.76)+vec3(.09,.13,.23)*night;
  clouds+=radiance*pow(mu,10.)*(1.-smoothstep(.38,.9,n))*.32;
  c=mix(c,clouds,mask);
  vec2 frag=v.xy*910.+v.z*vec2(132.,-203.);
  float star=hash(floor(frag));
  float pt=1.-smoothstep(.04,.31,length(fract(frag)-.5));
  c+=vec3(.83,.88,1.)*pt*step(.9982,star)*pow(night,3.)*(1.-mask)*smoothstep(.11,.5,t)*1.8;
 }
 gl_FragColor=vec4(c,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}
