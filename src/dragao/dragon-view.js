import {atmosphere} from './studio-backdrop.js';
import {readVisibility,bindVisibility} from './penumbra.js';
import {finishMaterial} from './finishing.js';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {stillSequence} from './fallback-view.js';
import {attachJaw,makeBreath} from './breath.js';
import {eyelids,protectiveBlink,tonguePose,ease as smooth} from './expression.js';
import {addKeyboardOrbit} from './viewer-navigation.js';
let modelPromise;
function getModel(){
  return modelPromise ??= Promise.all([1,2,3,4].map(async i=>{
    const response=await fetch('./dragao-'+i+'.bin');
    if(!response.ok) throw new Error('Não foi possível carregar a parte '+i+' do modelo.');
    return new Uint8Array(await response.arrayBuffer());
  })).then(parts=>{
    const bytes=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));
    let start=0;
    for(const p of parts){bytes.set(p,start);start+=p.length;}
    return bytes.buffer;
  }).catch(err=>{modelPromise=null;throw err;});
}
const downloadGLB=document.querySelector('#download-glb');
if(downloadGLB){
  downloadGLB.hidden=false;
  downloadGLB.addEventListener('click',async event=>{
    event.preventDefault();
    if(downloadGLB.getAttribute('aria-busy')==='true') return;
    downloadGLB.setAttribute('aria-busy','true');
    downloadGLB.textContent='Preparando GLB…';
    let label='Baixar GLB';
    try{
      const url=URL.createObjectURL(new Blob([await getModel()],{type:'model/gltf-binary'}));
      const link=document.createElement('a');
      link.href=url;link.download='dragao.glb';document.body.append(link);link.click();link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),60000);
    }catch(err){console.error(err);label='Tentar baixar GLB novamente';}
    finally{downloadGLB.removeAttribute('aria-busy');downloadGLB.textContent=label;}
  });
}
const stage=document.querySelector('#stage'), state=document.querySelector('#stage-status'), controlsBar=document.querySelector('#viewer-controls');
const motion=matchMedia('(prefers-reduced-motion: reduce)');
const lowPower=matchMedia('(pointer: coarse)').matches||innerWidth<720;
const actions=stage.querySelector('.rehearsal'),fire=stage.querySelector('#breathe'),jawButton=stage.querySelector('#jaw');
let fallbackActive=false,lids;
const area=stage.querySelector('#rendering');
const fallback=message=>{
  if(fallbackActive)return;
  fallbackActive=true;
  lids?.dispose();
  state.textContent=message;
  stage.classList.remove('rendering','studio','blazing');
  stage.classList.add('flat');
  controlsBar.hidden=actions.hidden=true;
  stillSequence(stage,motion);
};
try{
  const canvas=document.createElement('canvas');const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'high-performance'});
  if(!gl) throw new Error('WebGL2 indisponível');
  const lighting=readVisibility();
  const R=new T.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true});
  R.setClearColor(0,0);R.outputColorSpace=T.SRGBColorSpace;R.toneMapping=T.AgXToneMapping;R.toneMappingExposure=1.63;R.autoClear=false;
  const s=new T.Scene;
  const fx=new T.Scene, fxCam=new T.Camera;
  const cam=new T.PerspectiveCamera(33,1,.013,10);
  const orbit=new OrbitControls(cam,canvas);
  orbit.enablePan=false;orbit.enableDamping=!motion.matches;orbit.dampingFactor=.12;orbit.minDistance=.18;orbit.maxDistance=3.25;
  const env=new T.PMREMGenerator(R);const room=new RoomEnvironment();s.environment=env.fromScene(room,.035).texture;room.dispose();env.dispose();s.environmentIntensity=.17;
  const hemi=new T.HemisphereLight(0xffecd9,0x4c1c14,.37);s.add(hemi);
  const lamp=(color,energy,xyz)=>{const l=new T.DirectionalLight(color,energy);l.position.set(...xyz);s.add(l);return l;};
  // A cool grazing softbox opposite a hot rim gives the copper surfaces
  // a separate specular edge. Keep shadow work out of idle/reframe passes.
  const key=lamp(0xffeee6,3.6,[.47,1.57,1.05]);
  key.target.position.set(0,.5,.03);s.add(key.target);
  R.shadowMap.enabled=true;R.shadowMap.type=T.PCFSoftShadowMap;R.shadowMap.autoUpdate=false;
  key.castShadow=true;key.shadow.mapSize.setScalar(lowPower?1024:2048);
  Object.assign(key.shadow.camera,{top:.535,bottom:-.535,left:-.535,right:.535,near:.14,far:4});
  key.shadow.camera.updateProjectionMatrix();key.shadow.normalBias=.00043;key.shadow.bias=-.000077;
  let lastShadow=-1,lastBlink=-1,lastTongue=-1;
  const flank=lamp(0x97caff,8.7,[-.66,.58,.08]);
  const rim=lamp(0xff7849,8.7,[.42,.19,-.78]);
  const fill=lamp(0xff6533,2.25,[.18,-.46,.49]);
  const emberGlint=lamp(0xff7836,.41,[.74,-.78,.23]);
  const neutral=document.querySelector('#neutral-light');
  const ambientFire=new T.PointLight(0xff3a15,.3,2.1,2);ambientFire.position.set(.45,.19,.3);s.add(ambientFire);
  const fxMat=new T.ShaderMaterial({depthTest:true,depthWrite:false,transparent:false,uniforms:{uTime:{value:0},uStrength:{value:1}},vertexShader:`varying vec2 q;void main(){q=uv;gl_Position=vec4(position.xy,1.,1.);}`,
  fragmentShader:atmosphere});
  fx.add(new T.Mesh(new T.PlaneGeometry(2,2),fxMat));
  let seed=917;
  const rand=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
  const P=new Float32Array(135*3), S=new Float32Array(135);
  for(let i=0;i<135;i++){P[3*i]=rand()*2-1;P[3*i+1]=rand()*2-1;P[3*i+2]=rand();S[i]=rand();}
  const geo=new T.BufferGeometry;geo.setAttribute('position',new T.BufferAttribute(P,3));geo.setAttribute('rnd',new T.BufferAttribute(S,1));
  const emberMat=new T.ShaderMaterial({transparent:true,depthTest:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{time:fxMat.uniforms.uTime},
    vertexShader:`attribute float rnd;uniform float time;varying float heat;void main(){float y=mod(position.y+1.+time*(.038+rnd*.077),2.)-1.;float x=position.x+sin(time*.5+y*5.+rnd*15.)*.085;heat=(.35+rnd*.65)*(1.-smoothstep(.52,1.,y))*smoothstep(-1.,-.88,y);gl_Position=vec4(x,y,1.,1.);gl_PointSize=1.9+rnd*rnd*5.6;}`,
    fragmentShader:`varying float heat;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(1.,.37,.085,(1.-smoothstep(.04,1.,d))*heat*.94);}`});
  fx.add(new T.Points(geo,emberMat));
  const reflection={value:1};
  const mouthPose={value:new T.Vector2()};
  const breath=makeBreath(R,s,cam,lowPower);
  const wireButton=stage.querySelector('#mesh');
  // A second pass on the original geometry, so topology follows the skin morph
  // and teeth exactly. A tiny clip-space bias keeps the visible edges stable.
  let wire=false;
  const topology=new T.MeshBasicMaterial({
    color:0xffddb5,wireframe:true,transparent:true,opacity:.28,
    toneMapped:false,depthTest:true,depthWrite:false
  });
  topology.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n gl_Position.z -= 0.000012 * gl_Position.w;');
  };
  const controls=Array.from(stage.querySelectorAll('[data-look]'));
  const V=(...args)=>new T.Vector3(...args);
  const frame=(...a)=>{const target=V(...a.slice(0,3));return {target,cam:target.clone().add(V(...a.slice(3)))};};
  const read=k=>V(...stage.dataset[k].split(',').map(Number));
  const eye=read('eye'),teeth=read('teeth');
  const shots={
    home:{cam:read('cam'),target:read('target')},
    eye:frame(...eye,.146,.016,.183),
    teeth:frame(...teeth,.260,.044,.244),
    throat:frame(...read('throat'),...read('throatcam')),
    scales:frame(.065,.558,.240,.124,.099,.152),
    fire:frame(.0,.466,.177,1.43,.319,.891)
  };
  // A tall screen needs a little more distance and a more central axis to
  // keep both of the forward canines in the frame.
  const throatVertical=frame(.002,.454,.236,.016,-.142,.344);
  let heroMix=1;
  let current='home',flight=null,returnTo=null,rig,ready=false,studio=false,jawHold=false,firing=false;
  let epoch=0,jaw=0,tongue=0,idleBlink=0,previous=0,visible=true,dirty=true;
  lids=eyelids(motion,v=>{idleBlink=v;dirty=true;});
  const held=()=>jawHold||current==='throat'||returnTo?.view==='throat';
  const updateJawButton=()=>{
    const open=!!held();
    jawButton.setAttribute('aria-pressed',String(open));
    jawButton.textContent=open?'Fechar boca':firing?'Manter aberta':'Abrir boca';
  };
  const select=name=>{
    current=name;
    for(const b of controls)b.setAttribute('aria-pressed',String(b.dataset.look===name));
    updateJawButton();
    if(name==='eye'&&!firing)lids.enable(rig?.hasLids,1020);
  };
  const snap=(to,ms=625)=>{
    if(to===shots.throat&&cam.aspect<1.13)to=throatVertical;
    const a=cam.position.clone().sub(orbit.target),b=to.cam.clone().sub(to.target);
    let left=new T.Spherical().setFromVector3(a),right=new T.Spherical().setFromVector3(b);
    right.theta=left.theta+Math.atan2(Math.sin(right.theta-left.theta),Math.cos(right.theta-left.theta));
    flight={left,right,heroMix,goal:to.heroMix??(to===shots.home?1:0),from:orbit.target.clone(),to:to.target.clone(),when:performance.now(),ms};
    dirty=true;
  };
  const leaveCamera=()=>{if(held())jawHold=true;returnTo=null;flight=null;select('free');dirty=true;};
  const hint=()=>{state.textContent='Arraste para girar · Pinça ou roda do mouse para zoom';};
  const setFireText=text=>{fire.querySelector('span').textContent=text;};
  const resetFire=()=>{
    firing=false;stage.classList.remove('blazing');fire.setAttribute('aria-pressed','false');
    setFireText(motion.matches?'Ver a chama':'Soltar fogo');
    if(returnTo){snap(returnTo.shot,810);select(returnTo.view);returnTo=null;}
    updateJawButton();lids.enable(rig?.hasLids,2000);
    hint();dirty=true;
  };
  const setJaw=()=>{
    if(!ready||fallbackActive||!rig.valid)return;
    if(firing)resetFire();
    jawHold=!held();
    if(current==='throat'){select('home');snap(shots.home);}
    else if(jawHold&&['eye','scales'].includes(current)){select('teeth');snap(shots.teeth);}
    updateJawButton();
    dirty=true;
  };
  const ignite=()=>{
    if(!ready||fallbackActive||!rig.valid)return;
    if(firing){resetFire();return;}
    // Gently pan to leave room for the plume. If the viewer chooses a close-up
    // or drags, do not fight the pointer or steal the framing back.
    if(current!=='teeth'){
      // A second tap during the pan should restore the requested close-up,
      // not the in-between frame. Preserve hand-framed orbital views exactly.
      const original={heroMix,cam:cam.position.clone(),target:orbit.target.clone()};
      returnTo={shot:shots[current]||original,view:current};
      snap(shots.fire,890);select('fire');
    }
    firing=true;dirty=true;epoch=performance.now();
    stage.classList.add('blazing');fire.setAttribute('aria-pressed','true');
    setFireText(motion.matches?'Apagar fogo':'Interromper');
    updateJawButton();lids.enable(false);
    state.textContent=motion.matches?'Chama em pausa · Arraste para ver de outros ângulos':'Arraste para ver o sopro de outros ângulos';
  };
  fire.addEventListener('click',ignite);jawButton.addEventListener('click',setJaw);
  wireButton.addEventListener('click',()=>{
    wire=!wire;wireButton.setAttribute('aria-pressed',String(wire));dirty=true;
  });
  neutral.addEventListener('click',()=>{
    studio=!studio;neutral.setAttribute('aria-pressed',String(studio));stage.classList.toggle('studio',studio);
    fx.visible=!studio;
    key.color.setHex(studio?0xfff3df:0xffeee6);key.intensity=studio?3.5:3.6;
    flank.color.setHex(studio?0xcccff7:0x97caff);flank.intensity=studio?1.75:8.7;
    rim.color.setHex(studio?0xffe5c9:0xff7849);rim.intensity=studio?2.7:8.7;
    fill.color.setHex(studio?0xf4f2f1:0xff6533);s.environmentIntensity=studio?.56:.17;hemi.intensity=studio?1.14:.37;
    dirty=true;
  });
  // Blender portrait: 36 mm gate, 65 mm lens, vertical sensor fit.
  // Match the poster's physical aperture at every aspect ratio. Smooth the
  // lens with the camera instead of popping to the 33° inspection lens.
  function fitLens(){
    const perspective=2*Math.atan((18/65)*Math.max(1,(8/9)/cam.aspect))*180/Math.PI;
    const inspection=Math.max(33,2*Math.atan(.279/cam.aspect)*180/Math.PI);
    cam.fov=Math.min(56,perspective*heroMix+inspection*(1-heroMix));
    cam.updateProjectionMatrix();
  }
  let pixelBudget=lowPower?2.25:2;
  let slowFrames=0;
  function resize(){
    const w=area.clientWidth,h=area.clientHeight;if(!w||!h)return;
    // Spend the shadow pass saving on sub-pixel edges and tiny iris scales.
    // A 390×484 view benefits from 2.25x; a tablet/4K panel never pays that multiplier.
    const pixelCap=lowPower?950000:3550000;
    const ratio=Math.min(devicePixelRatio,pixelBudget,Math.max(1,Math.sqrt(pixelCap/(w*h))));
    R.setDrawingBufferSize(w,h,ratio);cam.aspect=w/h;fitLens();dirty=true;
  }
  new ResizeObserver(resize).observe(area);
  if('IntersectionObserver' in window)new IntersectionObserver(([e])=>{visible=e.isIntersecting;dirty=true;if(!fallbackActive)lids.visible(visible);}).observe(stage);
  controls.forEach(b=>b.addEventListener('click',()=>{returnTo=null;select(b.dataset.look);snap(shots[current]);}));
  orbit.addEventListener('start',leaveCamera);
  orbit.addEventListener('change',()=>dirty=true);
  addKeyboardOrbit(canvas,cam,orbit,leaveCamera);
  canvas.setAttribute('aria-label','Vista 3D do dragão. Setas para girar, + ou – para zoom, A para abrir a boca e F para soltar fogo.');
  stage.addEventListener('keydown',ev=>{
    if(!ready||fallbackActive||ev.repeat||ev.altKey||ev.ctrlKey||ev.metaKey)return;
    if(ev.key==='Escape'&&firing){ev.preventDefault();resetFire();}
    if(ev.target!==canvas)return;
    if(ev.key.toLowerCase()==='f'){ev.preventDefault();ignite();}
    if(ev.key.toLowerCase()==='a'){ev.preventDefault();setJaw();}
  });
  const toggleMotion=()=>{
    orbit.enableDamping=!motion.matches;
    if(firing)resetFire();else setFireText(motion.matches?'Ver a chama':'Soltar fogo');
    dirty=true;
  };
  motion.addEventListener?.('change',toggleMotion);
  function draw(ms){
    const still=motion.matches;
    const dt=Math.min(.085,Math.max(0,(ms-previous)/1000));previous=ms;
    // Admit transient stalls (shader warm-up, wake from sleep). Under
    // sustained pressure, back down in two persistent steps, only at rest.
    if(lowPower&&!still&&R.getPixelRatio()>1.55&&dt>.001){
      slowFrames=dt>.044?slowFrames+1:Math.max(0,slowFrames-2);
      if(slowFrames>=19&&!firing&&!flight&&!dirty){
        pixelBudget=Math.max(1.55,R.getPixelRatio()*.82);
        slowFrames=0;resize();
      }
    }
    if(firing&&!still&&ms-epoch>=4260)resetFire();
    if(flight){
      const q=still?1:smooth(0,1,(ms-flight.when)/flight.ms);
      const {left:a,right:b}=flight;
      if(heroMix!==flight.goal){heroMix=flight.heroMix*(1-q)+flight.goal*q;fitLens();}
      const radius=Math.exp((1-q)*Math.log(a.radius)+q*Math.log(b.radius));
      orbit.target.lerpVectors(flight.from,flight.to,q);
      cam.position.setFromSphericalCoords(radius,a.phi+(b.phi-a.phi)*q,a.theta+(b.theta-a.theta)*q).add(orbit.target);
      if(q===1)flight=null;
      dirty=true;
    }
    orbit.update();
    if(still&&!dirty)return;
    let time=firing?(still?1.86:Math.max(0,(ms-epoch)/1000)):-1;
    let action=time<0?0:smooth(.015,.727,time)*(1.-smooth(2.98,4.15,time));
    if(time>=0&&time<3.02)action*=.985+.015*Math.sin(time*9.6);
    const goal=current==='throat'?Math.max(.92,action):held()?1:action;
    jaw=still?goal:jaw+(goal-jaw)*(1-Math.exp(-15.5*dt));
    if(Math.abs(jaw-goal)<.00005)jaw=goal;
    const close=still?0:firing?protectiveBlink(time):idleBlink;
    const lift=tonguePose(jaw,time,still,ms*.001);
    tongue=still?lift:tongue+(lift-tongue)*(1-Math.exp(-18*dt));
    if(Math.abs(tongue-lift)<.0001)tongue=lift;
    rig.pose(jaw,close,tongue);mouthPose.value.set(jaw,tongue);breath.update(time,jaw);
    if(Math.abs(jaw-lastShadow)>.012||(jaw===goal&&jaw!==lastShadow)||
       Math.abs(close-lastBlink)>.04||(close===0&&lastBlink!==0)||
       Math.abs(tongue-lastTongue)>.038){
      R.shadowMap.needsUpdate=true;lastShadow=jaw;lastBlink=close;lastTongue=tongue;
    }
    const t=still?0:ms*.001;
    fxMat.uniforms.uTime.value=t;
    reflection.value=studio?0:1+(firing?smooth(.18,.92,time)*(1-smooth(2.7,3.4,time))*.54:0);
    fxMat.uniforms.uStrength.value=.27+.73*heroMix;
    emberGlint.intensity=studio?0:.41;
    ambientFire.intensity=studio?0:1.14+(still?0:Math.sin(t*3.9)*.11+Math.sin(t*11.2)*.045);
    R.clear();R.render(s,cam);if(!studio)R.render(fx,fxCam);
    if(wire){
      topology.opacity=.18+.21*(1-smooth(.2,1.6,cam.position.distanceTo(orbit.target)));
      try{s.overrideMaterial=topology;R.render(s,cam);}
      finally{s.overrideMaterial=null;}
    }
    if(firing)breath.draw();

    dirty=false;
  }
  function tick(ms){
    if(!ready||fallbackActive)return;
    try{
      if(visible&&!document.hidden)draw(ms);
      requestAnimationFrame(tick);
    }catch(err){ready=false;console.error(err);fallback('A cena 3D foi interrompida. Veja os renders.');}
  }
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();ready=false;fallback('A cena 3D foi interrompida. Veja os renders.');});
  const init=async g=>{
    const baked=bindVisibility(g.scene,await lighting);
    if(fallbackActive)return;
    R.shadowMap.enabled=!baked;key.castShadow=!baked;
    s.add(g.scene);rig=attachJaw(g.scene);
    g.scene.traverse(n=>{
      if(!n.isMesh)return;
      finishMaterial(n.material,fxMat.uniforms.uTime,reflection,mouthPose,baked);
      n.castShadow=n.receiveShadow=!baked&&!n.material.transparent;
      for(const k of ['map','normalMap','roughnessMap','aoMap']){
        if(n.material[k])n.material[k].anisotropy=Math.min(R.capabilities.getMaxAnisotropy(),k==='map'||k==='normalMap'?(lowPower?4:8):(lowPower?2:4));
      }
    });
    orbit.target.copy(shots.home.target);cam.position.copy(shots.home.cam);orbit.update();
    area.appendChild(canvas);stage.classList.add('rendering');resize();
    ready=true;controlsBar.hidden=false;actions.hidden=!rig.valid;toggleMotion();
    hint();tick(performance.now());
    if(ready)lids.enable(rig.hasLids,3400);
  };
  state.textContent='Carregando a cena 3D…';
  getModel().then(bytes=>new GLTFLoader().parseAsync(bytes,'./')).then(init).catch(err=>{
    ready=false;console.error(err);fallback('A cena 3D não carregou. Veja os renders.');
  });
}catch(e){console.warn('Vista de compatibilidade:',e.message);fallback('Este navegador não abriu o WebGL. Veja os renders.');}
