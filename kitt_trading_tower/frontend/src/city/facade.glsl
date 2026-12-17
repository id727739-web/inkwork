float seed=floor(abs(typeCode)+.5);
vec3 eye=normalize(cameraPosition-worldPos);
float d=length(cameraPosition-worldPos);
float randomFace=fract(seed*.16723);
float tint=fract(seed*.817);
float g=mod(seed,7.);
vec3 stone=mix(vec3(.441,.35,.29),vec3(.768,.722,.635),tint);
if(g>5.5)stone=mix(stone,vec3(.26,.276,.286),.58);
if(typeCode<0.){
 float edge=max(stripe(coord.x/8.,.011),stripe(coord.y/8.,.011));
 vec2 cell=floor(coord*.14);
 float ac=step(.73,rand2(cell+vec2(seed)))*step(.47,fract(coord.x*.14))*step(.42,fract(coord.y*.14));
 diffuseColor.rgb=stone*(.87+.09*rand2(cell)-edge*.19-ac*.46);
 totalEmissiveRadiance+=vec3(.46,.22,.07)*night*.026;
}else{
 bool glass=seed>=10000.&&(g<5.2);
 float floorHeight=glass?3.68:3.34;
 vec2 f=coord/vec2(glass?1.87:3.27,floorHeight);
 vec2 a=fract(f);
 vec2 footprint=fwidth(f);
 float fade=1.-smoothstep(.24,1.3,max(footprint.x,footprint.y));
 float room=rand2(floor(f)+mod(seed,137.));
 float strip=rand2(vec2(floor(f.y),seed));
 float fin=stripe(f.x,glass?.03:.11);
 float ledge=stripe(f.y,glass?.048:.113);
 float grid=clamp(fin+ledge,0.,1.);
 vec3 N=normalize(flatN);
 vec3 r=reflect(-eye,N);
 float sparkle=pow(max(0.,dot(r,solar)),128.);
 float fresnel=pow(1.-abs(dot(N,eye)),4.);
 float reflectionBand=softNoise(vec2(r.x*26.+r.z*19.,r.y*8.+seed));
 vec3 reflected=mix(horizon,zenith,smoothstep(-.16,.52,r.y));
 float silhouette=smoothstep(-.18+reflectionBand*.34,-.145+reflectionBand*.34,r.y);
 reflected*=mix(.12+.42*reflectionBand,1.,silhouette);
 vec3 window=mix(vec3(.018,.035,.057),vec3(.084,.18,.213),tint);
 vec3 frame=glass?mix(vec3(.159,.196,.24),vec3(.38,.424,.45),randomFace):stone;
 float balcony=glass?0.:step(.4,tint)*stripe(f.y-.19,.062);
 float glassPart=glass?1.-grid:(1.-grid)*step(.23,a.y)*step(a.y,.82)*step(.18,a.x)*step(a.x,.83);
 float s=mix(glass?.77:.29,glassPart,fade);
 float ao=.48+.52*smoothstep(0.,23.,coord.y);
 diffuseColor.rgb=mix(frame,window*(.68+.26*room*fade+.16*strip),s)*ao;
 float mullions=stripe(f.x*.25,.023)*step(2.,g);
 float belt=stripe(f.y*.135,.031);
 float low=1.-smoothstep(4.,8.,coord.y);
 if(glass){
  diffuseColor.rgb=mix(diffuseColor.rgb,frame,mullions*.46);
  diffuseColor.rgb*=1.-belt*.38;
  if(g<2.)diffuseColor.rgb*=mix(vec3(1.),vec3(.49,.95,1.02),.67);
 }
 diffuseColor.rgb*=1.-.24*balcony*fade;
 diffuseColor.rgb*=1.-low*.13;
 totalEmissiveRadiance+=s*(reflected*(.14+.41*fresnel)+radiance*(.084*reflectionBand+1.2*sparkle))*ao;
 float occupant=step(.825-.147*strip,room);
 float nightOn=mix(.108,occupant*(.33+.67*strip),fade)*s*(night+.39*twilight);
 vec3 light=mix(vec3(1.,.585,.226),vec3(.59,.805,1.),step(.64,rand2(floor(f*.35)+mod(seed,233.))));
 totalEmissiveRadiance+=light*nightOn*(.47+room*.84);
 if(glass&&g<2.)totalEmissiveRadiance+=night*vec3(.31,.43,.52)*ledge*step(.91,strip)*.54*fade;
}
