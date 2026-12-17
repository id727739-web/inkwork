float w=mod(typeCode,100.);
float cat=floor(typeCode/100.);
float x=abs(coord.x);
float d=length(cameraPosition-worldPos);
float edge=1.-smoothstep(.056,.16,abs(x-w*.5+.24));
float lines=0.;
float white=.0;
if(cat>4.5){diffuseColor.rgb=vec3(.39,.366,.346)*(1.-.15*stripe(coord.x/3.,.02));}
else if(cat<.5){
 float tile=max(stripe(coord.x/.94,.012),stripe(coord.y/.64,.012));
 diffuseColor.rgb=mix(vec3(.48,.417,.33),vec3(.25,.22,.195),tile*.44);
}else if(cat>2.5){
 diffuseColor.rgb=vec3(.31,.292,.28);
 lines=stripe(coord.x/1.5,.04);
}else{
 float seed=rand2(floor(worldPos.xz*4.));
 float num=max(1.,floor(w/3.2+.22));
 float lane=w/num;
 float marks=stripe((coord.x+w*.5)/lane,.021)*step(.54,fract(coord.y/8.));
 float fade=1.-smoothstep(185.,970.,d);
 vec3 asphalt=vec3(.079,.085,.096)*(.89+seed*.21);
 diffuseColor.rgb=mix(asphalt,vec3(.78,.765,.69),marks*fade);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.88,.59,.16),edge*fade);
 float illumination=.49+.51*cos(coord.y*.196);
 totalEmissiveRadiance+=(night+.32*twilight)*vec3(.75,.424,.147)*(.04+.12*illumination)*(.32+.68*smoothstep(.02,.5,x/w));
}

