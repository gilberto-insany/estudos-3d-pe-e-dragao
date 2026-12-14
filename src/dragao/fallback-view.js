import {stillBlink,stillJaw} from './still-motion.js';
// A second route for WebGL-disabled phones: the exact same 3D plume is
// pre-integrated from the hero camera with the depth of the open-jaw GLB.
// The atlas is fetched only on this route; orbiting is intentionally absent.
export function stillSequence(stage,motion){
  const info=stage.querySelector('#stage-status');
  const closed=stage.querySelector('#poster'),open=stage.querySelector('#still');
  const actions=stage.querySelector('.rehearsal');
  const group=actions.cloneNode(true);actions.replaceWith(group);
  const breathe=group.querySelector('#breathe'),jaw=group.querySelector('#jaw');
  const fx=document.createElement('canvas');
  fx.width=1280;fx.height=720;fx.className='still-fx';fx.setAttribute('aria-hidden','true');
  open.after(fx);
  const ctx=fx.getContext('2d');
  const atlas=new Image;atlas.decoding='async';
  let epoch=0,loop=null,hold=false,running=false,ok=false,last=-1;
  const hint='Câmera fixa · WebGL indisponível';
  const source=stage.querySelector('#viewer-controls');
  const controls=source.cloneNode(true);source.replaceWith(controls);
  controls.querySelector('.materials').hidden=true;
  const choices=Array.from(controls.querySelectorAll('[data-look]'));
  const macro=stage.querySelector('#still-close');
  const showBlink=stillBlink(stage,motion),showJaw=stillJaw(open,motion);
  let active='home',returnTo=null;
  const photos={throat:['garganta','Língua elevada, palato e profundidade da garganta'],eye:['olho','Íris de âmbar e reflexo da córnea'],teeth:['boca','Presas e alvéolos em detalhe'],scales:['escamas','Módulos das escamas sobre o focinho']};
  function view(key){
    if(running)stop(false);
    active=key;
    const data=photos[key];
    if(data){macro.src='./'+data[0]+'.png';macro.alt=data[1];}
    macro.hidden=!data;
    for(const b of choices)b.setAttribute('aria-pressed',String(b.dataset.look===key));
    pose(hold);
    info.textContent=hint;
  }
  for(const b of choices)b.addEventListener('click',()=>view(b.dataset.look));
  controls.hidden=false;
  function pose(on){
    showJaw(on);
    showBlink(active==='eye'?'eye':active==='home'&&!on&&!running?'home':null);
    closed.setAttribute('aria-hidden',String(on||!macro.hidden));
    open.setAttribute('aria-hidden',String(!on||!macro.hidden));
    const expanded=hold||active==='throat';
    jaw.textContent=expanded?'Fechar boca':(running?'Manter aberta':'Abrir boca');
    jaw.setAttribute('aria-pressed',String(expanded));
    breathe.setAttribute('aria-pressed',String(running));
    breathe.querySelector('span').textContent=motion.matches?(running?'Apagar fogo':'Ver a chama'):(running?'Interromper':'Soltar fogo');
  }
  function stop(restore=true){
    cancelAnimationFrame(loop);loop=null;
    running=false;last=-1;
    ctx?.clearRect(0,0,1280,720);
    const saved=returnTo;returnTo=null;
    if(restore&&saved&&saved!=='home'){view(saved);return;}
    pose(hold);info.textContent=hint;
  }
  const smooth=(a,b,x)=>{x=Math.min(1,Math.max(0,(x-a)/(b-a)));return x*x*(3-2*x);};
  function play(now){
    if(!running)return;
    const t=motion.matches?1.88:Math.max(0,(now-epoch)/1000);
    if(t>=4.12){stop();return;}
    if(!hold&&t>3.52)showJaw(false);
    const frame=Math.max(0,Math.min(76,Math.round((t-.18)*20)));
    if(frame!==last){
      last=frame;
      ctx.clearRect(0,0,1280,720);
      const power=smooth(.2,.81,t)*(1-smooth(2.6,3.54,t));
      ctx.save();ctx.translate(320,0);
      ctx.globalCompositeOperation='screen';
      const bounce=ctx.createRadialGradient(147,438,10,147,438,178);
      const strength=power*(.78+.11*Math.sin(t*23)+.08*Math.cos(t*37));
      bounce.addColorStop(0,'rgba(255,111,19,'+strength*.47+')');
      bounce.addColorStop(.58,'rgba(236,68,6,'+strength*.19+')');
      bounce.addColorStop(1,'rgba(174,45,9,0)');
      ctx.fillStyle=bounce;ctx.fillRect(0,255,335,365);ctx.restore();
      ctx.drawImage(atlas,(frame%7)*584,Math.floor(frame/7)*370,584,370,0,350,584,370);
      // Embers clear the front teeth before they fan out.
      ctx.save();ctx.globalCompositeOperation='lighter';
      for(let k=1;k<=43;k++){
        const r=Math.sin(123.524*k),q=Math.sin(76.35*k),u=((t*(1.42+q*.45)+k*.71)%1);
        const x=445-468*u, y=441+u*(217+127*r)+u*u*(71*q-49);
        const alpha=power*smooth(0,.22,u)*(1-smooth(.64,1,u))*(.52+.41*q);
        ctx.strokeStyle='rgba(255,147,46,'+alpha+')';ctx.lineWidth=.88+q*.47;
        ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-4-.3*r,y+3*r+1);ctx.stroke();
      }
      ctx.restore();
    }
    if(!motion.matches)loop=requestAnimationFrame(play);
  }
  function ignite(){
    if(!ok)return;
    if(running){stop();return;}
    returnTo=active;
    view('home');
    running=true;epoch=performance.now();
    pose(true);play(epoch);
  }
  function toggle(){
    const next=!(hold||active==='throat');
    if(!macro.hidden)view('home');
    hold=next;stop(false);
  }
  breathe.addEventListener('click',ignite);
  jaw.addEventListener('click',toggle);
  stage.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&running){e.preventDefault();stop();}
  });
  motion.addEventListener?.('change',()=>{if(macro.hidden)stop();});
  // Reserve the primary button while the atlas loads. Don't move "Abrir
  // boca" out from under a finger during a slow first visit.
  breathe.hidden=!ctx;breathe.disabled=true;breathe.setAttribute('aria-busy','true');pose(false);
  open.onload=()=>{
    group.hidden=false;info.textContent=hint;
    if(ctx){
      atlas.onload=()=>{ok=true;breathe.disabled=false;breathe.setAttribute('aria-busy','false');};
      atlas.onerror=()=>{breathe.hidden=true;};
      atlas.src='./fogo.webp';
    }
  };
  open.src=open.dataset.src;
}
