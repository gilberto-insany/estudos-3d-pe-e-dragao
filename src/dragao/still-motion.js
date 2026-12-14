import {BLINK} from './blink-atlas.js';
import {eyelids,ease} from './expression.js';

// Each tiny sprite strip is cut from the corresponding Blender camera. Never
// substitute an artificial oval or a projected mask for an eyelid. The canvas
// shares the optical aperture of its underlying render, even when letterboxed.
export function stillBlink(stage,motion){
  const lens=document.createElement('canvas');
  lens.className='still-lids';lens.setAttribute('aria-hidden','true');
  lens.hidden=true;stage.querySelector('.scene').appendChild(lens);
  const ctx=lens.getContext('2d');
  const cache={};
  let key=null,asset=null,selected=0;
  const clock=eyelids(motion,v=>{
    if(!ctx||!asset||!v){lens.hidden=true;return;}
    const [x,y,w,h]=asset.box;
    ctx.clearRect(x,y,w,h);
    ctx.globalAlpha=Math.min(1,v*2);
    ctx.drawImage(asset.img,0,0,w,h,x,y,w,h);
    if(v>.5){
      ctx.globalAlpha=(v-.5)*2;
      ctx.drawImage(asset.img,w,0,w,h,x,y,w,h);
    }
    // Feather only the outer overlap to prevent a seam from sampling noise.
    ctx.globalAlpha=1;
    ctx.globalCompositeOperation='destination-in';
    ctx.fillStyle=asset.xFade;ctx.fillRect(x,y,w,h);
    ctx.fillStyle=asset.yFade;ctx.fillRect(x,y,w,h);
    ctx.globalCompositeOperation='source-over';
    lens.hidden=false;
  });
  const fade=(x,y,w,h)=>{
    const gradient=ctx.createLinearGradient(x,y,x+w,y+h);
    for(const [p,a] of [[0,0],[.085,1],[.915,1],[1,0]])gradient.addColorStop(p,'rgba(0,0,0,'+a+')');
    return gradient;
  };
  async function show(next){
    key=next;const serial=++selected;
    clock.enable(false);
    const spec=BLINK[key];if(!spec||!ctx||motion.matches)return;
    if(!cache[key]){
      const img=new Image();img.decoding='async';
      cache[key]=new Promise(resolve=>{
        img.onload=()=>resolve(img);img.onerror=()=>resolve(null);
        img.src='./'+spec.name+'.webp';
      });
    }
    const plate=stage.querySelector(key==='eye'?'#still-close':'#poster');
    const img=await cache[key];
    // With a cold cache a 100 kB lid strip can arrive before the large base
    // render. Wait for the matching image before placing anything over it.
    if(plate.decode)try{await plate.decode();}catch{return;}
    if(!img||serial!==selected||motion.matches)return;
    if(!plate.naturalWidth||Math.abs(plate.naturalWidth/plate.naturalHeight-spec.plane[0]/spec.plane[1])>.003)return;
    const [x,y,w,h]=spec.box;
    if(img.naturalWidth!==w*2||img.naturalHeight!==h)return;
    [lens.width,lens.height]=spec.plane;
    asset={...spec,img,xFade:fade(x,y,w,0),yFade:fade(x,y,0,h)};
    clock.enable(true,key==='eye'?920:1500);
  }
  motion.addEventListener?.('change',()=>show(key));
  if('IntersectionObserver' in window)new IntersectionObserver(([e])=>clock.visible(e.isIntersecting)).observe(stage);
  return show;
}

// Three short dissolves between four registered jaw positions instead of a
// long double exposure of overlapping teeth. No secondary files in still mode.
export function stillJaw(open,motion){
  const middle=[];
  let loaded=0,use=false,weight=0,to=0,run=0;
  function load(){
    if(motion.matches||middle.length)return;
    for(const id of [1,2]){
      const plane=document.createElement('span');
      plane.className='still-jaw';plane.setAttribute('aria-hidden','true');
      const img=new Image();img.decoding='async';img.alt='';
      img.onload=()=>{
        if(img.naturalWidth===684&&img.naturalHeight===626){
          // Cycles crop: x=120, y=693 in the original 1440 × 1620 aperture.
          img.className='slice';
        }else if(Math.abs(img.naturalWidth/img.naturalHeight-8/9)>.002)return;
        loaded++;
      };
      img.src='./abertura-'+id+'.webp';
      plane.appendChild(img);open.before(plane);middle.push(plane);
    }
  }
  const opacity=v=>String(Math.max(0,Math.min(1,v)));
  function present(v){
    weight=v;
    if(use){
      middle[0].style.opacity=opacity(3*v);middle[1].style.opacity=opacity(3*v-1);
      open.style.opacity=opacity(3*v-2);
    }else open.style.opacity=opacity(v);
  }
  const go=on=>{
    const target=on?1:0;
    if(target===to&&(!motion.matches||weight===to))return;
    cancelAnimationFrame(run);to=target;
    if(weight===0||weight===1)use=loaded===2;
    if(motion.matches){present(to);return;}
    const from=weight,start=performance.now();
    const duration=Math.max(50,Math.abs(target-from)*(use?(on?465:550):305));
    const update=ms=>{
      const t=(ms-start)/duration;
      present(from+(target-from)*ease(0,1,t));
      if(t<1)run=requestAnimationFrame(update);else present(target);
    };
    run=requestAnimationFrame(update);
  };
  motion.addEventListener?.('change',()=>{load();if(motion.matches)go(to===1);});
  load();
  return go;
}
