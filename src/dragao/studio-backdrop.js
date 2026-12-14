// A low-frequency haze and two luminous wisps, drawn *behind* the bust.
// No plate, additive overlay or postprocess target. The sides of the canvas
// carry the fire; only those pixels sample the higher-frequency turbulence.
export const atmosphere=`
  varying vec2 q;
  uniform float uTime,uStrength;
  float hash(vec2 p){
    vec3 a=fract(vec3(p.xyx)*vec3(.1717,.1633,.1771));
    a+=dot(a,a.yzx+31.61);
    return fract((a.x+a.y)*a.z);
  }
  float grain(vec2 p){
    vec2 i=floor(p),w=fract(p); w=w*w*(3.-2.*w);
    return mix(mix(hash(i),hash(i+vec2(1,0)),w.x),
               mix(hash(i+vec2(0,1)),hash(i+1.),w.x),w.y);
  }
  float fog(vec2 p){return grain(p)*.59+grain(p*2.47+3.6)*.29+grain(p*5.68)*.12;}
  float fall(vec2 p){return exp2(-1.62*dot(p,p));}
  void main(){
    float side=step(.5,q.x),edge=min(q.x,1.-q.x),t=uTime*.41;
    vec2 p=q*vec2(16.,15.)-vec2(.021,.042)*t;
    float clouds=fog(p+vec2(grain(p*.68),grain(p*.95+.344)));
    float sky=fall((q-vec2(.21,.81))*vec2(3.2,3.0));
    float haze=fall((q-vec2(.83,.56))*vec2(3.9,2.0));
    float light=fall((q-vec2(.91,.19))*vec2(4.1,2.6));
    vec3 rgb=vec3(.017,.009,.011)+(.02+1.93*clouds*clouds)*(
      vec3(.03,.082,.119)*sky+vec3(.194,.049,.013)*haze+vec3(.117,.014,.003)*light);
    if(edge<.29&&q.y<.70){
      vec2 pt=vec2((edge-.024)*6.8,q.y*mix(2.26,1.52,side));
      vec2 advect=vec2(pt.x*2.35+side*52.28,pt.y*9.51-t*1.4);
      float vortex=grain(vec2(pt.x,pt.y*3.21-t*.41))-.5;
      advect.x+=vortex*.88;
      float offset=grain(advect*.59)-.5;
      advect.x+=offset*.44;
      float hue=fog(advect*vec2(1.64,.87)+offset*1.45);
      float tendrils=fog(advect*vec2(3.09,2.47)+offset*3.55+hue);
      float z=abs(pt.x+.22*vortex+.48*offset+.31*(hue-.53));
      float tongues=max(0.,.99-pt.y*1.12-z*1.14+.85*(hue-.48)+.34*(tendrils-.53));
      float emissive=1.-smoothstep(.38,.80,pt.y);
      float fire=tongues*emissive;
      float f=(.7+.7*clouds)*fall(pt*vec2(1.72,1.94));
      float ray=exp2(-abs(q.y-mix(.09,.238,side))*227.)*fall(vec2((edge-.082)*10.8,0.));
      rgb+=uStrength*(f*vec3(.47,.046,.009)+ray*vec3(.24,.073,.014)+vec3(.59,.058,.008)*smoothstep(0.,.58,fire)
        +vec3(.32,.46,.214)*smoothstep(.27,.85,fire)+vec3(.087,.26,.57)*smoothstep(.50,.87,fire));
    }
    gl_FragColor=vec4(rgb,1.);
  }`;
