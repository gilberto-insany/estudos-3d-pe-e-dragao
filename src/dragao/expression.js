// A blink closes fast, rests against the other lid, then relaxes more slowly.
// One clock drives both the socket meshes and the optional Cycles cutaways.
// Sleep between blinks instead of keeping the fallback on an animation loop.
const clamp=x=>Math.min(1,Math.max(0,x));
export function ease(a,b,x){x=clamp((x-a)/(b-a));return x*x*(3-2*x);}
export function blinkAt(age){
  return ease(0,132,age)*(1-ease(192,422,age));
}
export function eyelids(motion,write){
  let timeout,frame,enabled=false,active=true;
  const clear=()=>{clearTimeout(timeout);cancelAnimationFrame(frame);write(0);};
  function schedule(wait=1250){
    clear();
    if(!enabled||!active||document.hidden||motion.matches)return;
    timeout=setTimeout(()=>{
      const start=performance.now(),speed=.86+Math.random()*.28;
      const tick=ms=>{
        const age=(ms-start)*speed;
        if(age>422){schedule(3700+Math.random()*3700);return;}
        write(blinkAt(age));frame=requestAnimationFrame(tick);
      };
      frame=requestAnimationFrame(tick);
    },wait);
  }
  const reset=()=>schedule();
  document.addEventListener('visibilitychange',reset);
  motion.addEventListener?.('change',reset);
  return {
    enable(on,wait){enabled=on;schedule(wait);},
    visible(on){if(on!==active){active=on;schedule();}},
    dispose(){
      clear();document.removeEventListener('visibilitychange',reset);
      motion.removeEventListener?.('change',reset);
    }
  };
}

// The lids reflexively shut just before ignition; a slight protective squint
// sustains through the jet. No automatic motion for a reduced-motion user.
export function protectiveBlink(t){
  if(t<0)return 0;
  const shield=.12*ease(.33,.83,t)*(1-ease(2.8,3.47,t));
  return Math.max(shield,blinkAt((t-.184)*1140),blinkAt((t-3.13)*940));
}

// A secondary muscular action, not a rigid rotation with the lower teeth.
// The tongue visibly arches during the intake, then draws back from the jet.
// Remain inside the model's author-approved channel range, even if interrupted.
export function tonguePose(jaw,t,still=false,seconds=0){
  const clearance=ease(.34,.90,jaw);
  if(still)return clearance*.52;
  if(t<0){
    // A low, slow breath at rest. Only the mobile tip lifts; the base of
    // the tongue is anchored, so the animation never opens a seam.
    const drift=.081*Math.sin(1.96*seconds)+.041*Math.sin(3.49*seconds);
    return clearance*(.52+drift);
  }
  const inhale=ease(.29,.76,t)*(1-ease(.83,1.31,t));
  const exhale=ease(.88,1.27,t)*(1-ease(2.65,3.44,t));
  const release=ease(2.64,3.01,t)*(1-ease(3.11,3.62,t));
  return clearance*clamp(.52+.435*inhale-.312*exhale+.215*release+
    exhale*(.047*Math.sin(t*8.8)+.019*Math.sin(t*19.1)));
}
