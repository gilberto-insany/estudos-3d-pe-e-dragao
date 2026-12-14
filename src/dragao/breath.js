import * as T from 'three';

// The rig's coordinates are in metres in glTF space: +Y up, +Z in front.
// Keep the hyoid, dental arcade and chin together. The cheek skin and its
// individual scales have a shape key that feathers into the fixed cranium.
export function attachJaw(model) {
  const channels={OpenJaw:[],Blink:[],BlinkArc:[],TongueLift:[]};
  let pivot=null;
  model.traverse(n=>{
    if(n.name==='JawPivot')pivot=n;
    for(const [key,bindings] of Object.entries(channels)){
      const index=n.morphTargetDictionary?.[key];
      if(Number.isInteger(index))bindings.push([n,index]);
    }
  });
  const rest=pivot?.quaternion.clone(),turn=new T.Quaternion(),axis=new T.Vector3(1,0,0);
  const valid=!!pivot&&channels.OpenJaw.length>0;
  const weight=(attr,v)=>{
    for(const [node,index] of channels[attr])node.morphTargetInfluences[index]=v;
  };
  const pose=(v,blink=0,lift=0)=>{
    weight('Blink',blink);
    // Corrective arc travels on the convex cornea instead of through it.
    weight('BlinkArc',4*blink*(1-blink));
    weight('TongueLift',lift);
    if(!valid)return;
    weight('OpenJaw',v);
    pivot.quaternion.copy(rest).premultiply(turn.setFromAxisAngle(axis,.265*v));
  };
  return {valid,pose,hasLids:!!channels.Blink.length,hasTongue:!!channels.TongueLift.length};
}

// Small periodic 3D field. No atlas/seams when orbiting, no image downloads.
function field() {
  const n=32, data=new Uint8Array(n*n*n*4);
  let seed=1949;
  for(let i=0; i<data.length; ++i){
    seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;
    data[i]=(seed>>>24);
  }
  const tex=new T.Data3DTexture(data,n,n,n);
  tex.format=T.RGBAFormat;tex.type=T.UnsignedByteType;
  tex.minFilter=tex.magFilter=T.LinearFilter;
  tex.wrapS=tex.wrapT=tex.wrapR=T.RepeatWrapping;tex.unpackAlignment=1;tex.needsUpdate=true;
  return tex;
}

const fragment=/* glsl */`
precision highp sampler3D;
uniform sampler3D fieldTexture;
uniform sampler2D sceneDepth;
uniform vec3 rightAxis,upAxis,forwardAxis,eyeWorld;
uniform vec2 nearFar;
uniform float t,glow,ignition,head,tail,fumes,opening;
varying vec2 vUv;
float boxHash(vec2 st){
  vec3 q=fract(st.xyx*vec3(.1031,.11369,.13787));
  q+=dot(q,q.yzx+19.19);
  return fract((q.x+q.y)*q.z);
}
vec3 turbulence(vec3 p){
  // Hermite interpolation between lattice cells; use the hardware trilinear filter.
  vec3 f=fract(p); return texture(fieldTexture,(floor(p)+f*f*(3.-2.*f)+.5)/32.).xyz-.5;
}
vec3 flameColor(float h){
  vec3 c=mix(vec3(.68,.026,.002),vec3(1.,.195,.012),smoothstep(.0,.30,h));
  c=mix(c,vec3(1.,.69,.105),smoothstep(.22,.61,h));
  c=mix(c,vec3(1.,.974,.724),smoothstep(.57,.89,h));
  return mix(c,vec3(1.,.998,.976),smoothstep(.86,1.12,h));
}
// From the soft tissue behind the fangs through the tip of the snout.
// The first few centimetres pivot with the mandible, then the gases rise.
float centerY(float z){
  float x=z-.211;
  float bend=clamp(z-.288,0.,.086);bend=bend*bend/.172+max(0.,z-.374);
  return .496+(.014-.013*smoothstep(.18,.35,z))*(1.-opening) - x*.731 + .044*(1.-opening)*smoothstep(.206,.34,z) + bend*(.42+.27*bend);
}
void main(){
  vec2 sc=vUv*2.-1.;
  vec3 d=forwardAxis+rightAxis*sc.x+upAxis*sc.y;
  float depth=texture2D(sceneDepth,vUv).x;
  float limit=nearFar.x*nearFar.y/(nearFar.y-(nearFar.y-nearFar.x)*depth);
  vec3 ray=normalize(d);
  vec3 inv=mix(vec3(-1.),vec3(1.),step(vec3(0.),ray))/(abs(ray)+.000001);
  vec3 lo=(vec3(-.25,.027,.185)-eyeWorld)*inv;
  vec3 hi=(vec3( .25,.59,1.013)-eyeWorld)*inv;
  vec3 front=min(lo,hi),back=max(lo,hi);
  float begin=max(0.,max(max(front.x,front.y),front.z));
  float end=min(limit*length(d),min(min(back.x,back.y),back.z));
  if(end<begin+.0002) discard;
  float len=end-begin;
  float jitter=boxHash(gl_FragCoord.xy);
  float stepSize=len/float(BREATH_STEPS);
  float dist=begin+jitter*stepSize;
  vec3 sum=vec3(0.);float trans=1.;
  float downstream=t*.78;
  for(int i=0;i<BREATH_STEPS;++i) {
    if(trans<.018)break;
    vec3 pt=eyeWorld+ray*dist;dist+=stepSize;
    float z=pt.z, outside=max(0.,z-.316), path=clamp((z-.202)*1.305,0.,1.);
    float shut=1.-smoothstep(.859,1.013,z);
    float mouth=1.-smoothstep(.304,.386,z);
    float a=smoothstep(.188,.255,z);
    vec2 v=vec2(pt.x,pt.y-centerY(z));
    float radius=.018+.008*(1.-a)+.008*mouth+outside*.143;
    float sheet=1.-smoothstep(.01,.12,abs(head-path));
    vec2 tube=v*vec2(.86,1.+mouth*.45);
    float radial=length(tube)/radius;
    if(radial>3.65||shut<.001)continue;

    float wave=smoothstep(path-.12,path+.06,head)*(1.-smoothstep(path-.10,path+.11,tail));
    float fuel=ignition*wave;
    float rear=mouth*glow*smoothstep(.185,.221,z);
    float heat=max(fuel*a,rear)*shut;
    float twirl=sin(12.*path-8.1*t)*.22+cos(22.*path-8.9*t)*.13;
    float co=cos(twirl),si=sin(twirl);
    vec2 plane=mat2(co,si,-si,co)*tube;
    float turb=smoothstep(.262,.594,z);
    vec3 cell=vec3(plane*31.,(z-downstream)*13.5);
    vec3 v1=turbulence(cell+vec3(.29*t,-.86*t,0.));
    vec3 v2=turbulence(cell*2.01 + 1.16*v1+vec3(4.1,t*.46,.87*t));
    vec3 v3=turbulence(cell*4.03 + 1.7*v2+vec3(2.31,.45*t,.8*t));
    vec3 v4=texture(fieldTexture,(cell*8.2+2.*v3)/32.).xyz-.5;
    vec3 n=(1.18*v1+.70*v2+.43*v3+.259*v4);
    float r=length(plane/radius + n.xy*(.34+.99*turb));
    float cloudNoise=(.7*n.z+.30*n.y);
    float centre=1.02+.16*glow-.43*path;
    float h=centre+cloudNoise*(.67+.71*turb)+.040*sin(35.*path-18.*t) - .83*r;
    h+=.13*sheet;
    float alive=smoothstep(-.060,.24,h)*heat;
    float plasma=smoothstep(.13,.72,h)*heat;
    float extinction=(alive*29.+plasma*37.)/(1.+outside*2.);
    // Low-opacity carbon curls in the turbulent sheath and dissipating trail.
    float gas=smoothstep(.0,.40,cloudNoise+.13)*smoothstep(.57,1.03,r)*(1.-smoothstep(1.10,2.22,r));
    float smoke=gas*shut*(1.-mouth)*fumes*smoothstep(path-.25,path+.03,head)*4.8;
    float scatter=exp(-radial*radial*.45)*heat*3.6;
    float density=extinction + scatter + smoke;
    vec3 hot=flameColor(clamp(h,0.,1.3))*(1.16+.53*plasma)+vec3(.55,.37,.2)*pow(plasma,3.);
    vec3 tint=vec3(.285,.219,.18)+vec3(.34,.097,.023)*heat;
    vec3 c=(hot*extinction + scatter*vec3(1.,.22,.024) + tint*smoke) / max(.001,density);
    float absorb=1.-exp(-stepSize*density);
    sum+=trans*absorb*c;
    trans*=1.-absorb;
  }
  gl_FragColor=vec4(sum,1.-trans);
}`;

const vertex=/* glsl */`
varying vec2 vUv;
void main(){
  vUv=uv;
  gl_Position=vec4(position.xy,0.,1.);
}`;

function fireDust(uni){
  const geo=new T.InstancedBufferGeometry();
  const p=new T.PlaneGeometry(2,2);
  geo.index=p.index;geo.setAttribute('position',p.attributes.position);
  const count=144,parts=new Float32Array(4*count);
  let salt=3341;
  for(let i=0;i<count*4;i++){salt^=salt<<13;salt^=salt>>>17;salt^=salt<<5;parts[i]=(salt>>>0)/4294967296;}
  geo.setAttribute('seed',new T.InstancedBufferAttribute(parts,4));geo.instanceCount=count;
  const mat=new T.ShaderMaterial({transparent:true,depthTest:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
    uniforms:uni,
    vertexShader:/* glsl */`
    attribute vec4 seed;
    varying float power;
    varying vec2 offset;
    uniform float t,ignition,tail,head,glow;
    uniform vec2 display;
    void main(){
      float age=fract(seed.x + t*(.61+seed.y*.67));
      float a=seed.y*44.3+seed.w*27.4;
      float speed=.47+.21*seed.z;
      float z=.304+age*speed;
      float e=(z-.202)*1.305;
      power=(1.-smoothstep(.48,1.,age))*smoothstep(.0,.12,age)*
            smoothstep(e-.20,e+.08,head)*(1.-smoothstep(e-.15,e+.45,tail))*
            smoothstep(.07,.84,t)*(.52+.50*seed.w);
      float rx=(.012+age*.145)*(.55+seed.y*.76);
      float bend=max(.0,z-.331);
      vec3 c=vec3(rx*cos(a),.496-(z-.211)*.731+bend*(.42+.27*bend) + .8*rx*sin(a)+.14*age*age,z);
      vec3 velocity=vec3(.30*cos(a),.26*sin(a)-.52+age*.77,.98);
      vec4 v=projectionMatrix*viewMatrix*vec4(c,1.);
      vec4 v2=projectionMatrix*viewMatrix*vec4(c+.021*velocity,1.);
      vec2 along=normalize((v2.xy/v2.w-v.xy/v.w)*display+vec2(.00001));
      vec2 side=vec2(-along.y,along.x);
      float l=2.6+seed.z*seed.z*7.;
      vec2 stroke=(along*position.x*l+side*position.y*(1.2+seed.y*1.13));
      offset=position.xy;
      gl_Position=v;gl_Position.xy+=stroke*2./display*v.w;
    }`,
    fragmentShader:/* glsl */`
    varying float power;varying vec2 offset;
    void main(){
      float mask=max(0.,1.-dot(offset,offset));
      gl_FragColor=vec4(1.,.20+.60*mask,.035+.31*mask,power*mask*mask);
    }`
  });
  mat.forceSinglePass=true;
  const m=new T.Mesh(geo,mat);m.frustumCulled=false;
  return m;
}

// The plume is evaluated in object space, against the actual mouth depth.
// A separate depth pass avoids halos bleeding through enamel and cheekbones.
// Only the flame is reduced in resolution. The viewer remains native, with MSAA.
export function makeBreath(renderer,world,cam,lowPower){
  const size=new T.Vector2();
  const hemiGlow=new T.PointLight(0xff5411,0,.224,2), exitGlow=new T.PointLight(0xff8523,0,.38,2);
  const bounce=new T.PointLight(0xff6816,0,.85,2);
  world.add(hemiGlow,exitGlow,bounce);
  const noir=new T.MeshDepthMaterial({colorWrite:false,depthWrite:true});
  const depth=new T.WebGLRenderTarget(1,1,{depthTexture:new T.DepthTexture(1,1),generateMipmaps:false});
  const fire=new T.WebGLRenderTarget(1,1,{depthBuffer:false,generateMipmaps:false});
  const uni={
    sceneDepth:{value:depth.depthTexture},fieldTexture:{value:field()},
    t:{value:0},opening:{value:0},glow:{value:0},ignition:{value:0},head:{value:0},tail:{value:0},fumes:{value:0},
    rightAxis:{value:new T.Vector3()},upAxis:{value:new T.Vector3()},forwardAxis:{value:new T.Vector3()},
    nearFar:{value:new T.Vector2(cam.near,cam.far)},eyeWorld:{value:cam.position},display:{value:size}
  };
  const fog=new T.Scene,composite=new T.Scene,dust=new T.Scene,flat=new T.Camera;
  const vol=new T.ShaderMaterial({defines:{BREATH_STEPS:lowPower?36:56},depthWrite:false,depthTest:false,uniforms:uni,vertexShader:vertex,fragmentShader:fragment});
  const screen=new T.PlaneGeometry(2,2);
  const quad=(scene,mat)=>{const m=new T.Mesh(screen,mat);m.frustumCulled=false;scene.add(m);};
  quad(fog,vol);
  quad(composite,new T.ShaderMaterial({
    uniforms:{plume:{value:fire.texture}},depthTest:false,depthWrite:false,transparent:true,premultipliedAlpha:true,
    vertexShader:vertex,fragmentShader:`uniform sampler2D plume;varying vec2 vUv;
    void main(){
      vec2 stepUV=vec2(.86)/vec2(textureSize(plume,0));
      vec2 x=vec2(stepUV.x,0.),y=vec2(0.,stepUV.y);
      vec4 core=texture2D(plume,vUv);
      vec4 cloud=(texture2D(plume,vUv+x)+texture2D(plume,vUv-x)
                 +texture2D(plume,vUv+y)+texture2D(plume,vUv-y))*.25;
      // Smooth the sampling noise in turbulent areas, not the edge of the teeth.
      gl_FragColor=mix(core,cloud,.63*(1.-smoothstep(.06,.25,abs(cloud.a-core.a))));
    }`
  }));
  dust.add(fireDust(uni));
  const ease=(a,b,x)=>{x=Math.max(0,Math.min(1,(x-a)/(b-a)));return x*x*(3-2*x);};
  const tissueLight=new T.Color(0xffd3bb),heatLight=new T.Color(0xff5411);
  let shown=false;
  function update(t,jaw) {
    shown=t>=0&&t<4.26;
    // A low soft bounce off the lower arc trades dead black for a hint of
    // tissue while keeping the deep end of the throat in shadow. Do not
    // abruptly kill it when starting or ending a breath with the jaw held.
    const ignition=shown?ease(.08,.52,t)*(1-ease(3.15,3.66,t)):0;
    const baseLight=.018*ease(.18,.9,jaw);
    hemiGlow.position.set(.03-.025*ignition,.476-.030*jaw+(.011+.006*jaw)*ignition,.31-.062*ignition);
    hemiGlow.color.lerpColors(tissueLight,heatLight,ignition);
    hemiGlow.distance=.19+.034*ignition;
    hemiGlow.intensity=baseLight*(1-ignition);
    if(!shown){
      exitGlow.intensity=bounce.intensity=0;
      return;
    }
    const flicker=.94+Math.sin(t*24.1)*.055+Math.sin(t*47.8+.7)*.025;
    const hot=ease(.09,.78,t)*(1.-ease(2.58,3.56,t));
    const jet=ease(.45,.91,t)*(1.-ease(2.93,3.59,t));
    uni.t.value=t;
    uni.opening.value=jaw;
    uni.glow.value=hot*flicker;
    uni.ignition.value=jet*flicker;
    uni.head.value=-.15+1.32*ease(.47,1.36,t);
    uni.tail.value=-.23+1.49*ease(2.62,3.57,t);
    uni.fumes.value=ease(.68,1.61,t)*(1.-ease(3.15,4.24,t));
    // Point intensities in candela; the inverse-square falloff lights the sockets.
    exitGlow.position.set(.002,.438-.017*jaw,.316);
    bounce.position.set(.061,.352,.453);
    hemiGlow.intensity+=.029*hot*flicker;
    exitGlow.intensity=.039*jet*flicker;
    bounce.intensity=.147*jet*flicker;
  }
  function draw(){
    if(!shown)return;
    renderer.getDrawingBufferSize(size);
    const scale=Math.min(1,(lowPower?458:752)/Math.max(size.x,size.y));
    const w=Math.max(1,Math.round(size.x*scale)),h=Math.max(1,Math.round(size.y*scale));
    depth.setSize(w,h);fire.setSize(w,h);
    const k=Math.tan(cam.fov*Math.PI/360)/cam.zoom;
    uni.rightAxis.value.setFromMatrixColumn(cam.matrixWorld,0).multiplyScalar(k*cam.aspect);
    uni.upAxis.value.setFromMatrixColumn(cam.matrixWorld,1).multiplyScalar(k);
    uni.forwardAxis.value.setFromMatrixColumn(cam.matrixWorld,2).negate();
    const prev=world.overrideMaterial;
    try{
      renderer.setRenderTarget(depth);renderer.clear();world.overrideMaterial=noir;
      renderer.render(world,cam);
      renderer.setRenderTarget(fire);renderer.clear();renderer.render(fog,flat);
    } finally {
      world.overrideMaterial=prev;renderer.setRenderTarget(null);
    }
    renderer.render(composite,flat);renderer.render(dust,cam);
  }
  return {update,draw};
}
