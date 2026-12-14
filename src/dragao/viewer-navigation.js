import {Spherical,Vector3} from 'three';
export function addKeyboardOrbit(canvas,camera,orbit,onMove=()=>{}){
 canvas.tabIndex=0;canvas.setAttribute('aria-label','Vista 3D. Use as setas para girar e + ou - para aproximar.');
 canvas.addEventListener('keydown',event=>{
  const keys=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-','_'];if(!keys.includes(event.key)||event.altKey||event.ctrlKey||event.metaKey)return;
  event.preventDefault();onMove();
  const v=new Spherical().setFromVector3(camera.position.clone().sub(orbit.target));
  const rot=.11;
  if(event.key==='ArrowLeft')v.theta-=rot;
  if(event.key==='ArrowRight')v.theta+=rot;
  if(event.key==='ArrowUp')v.phi-=rot;
  if(event.key==='ArrowDown')v.phi+=rot;
  if(['+','='].includes(event.key))v.radius*=.86;
  if(['-','_'].includes(event.key))v.radius*=1.16;
  v.radius=Math.max(orbit.minDistance,Math.min(orbit.maxDistance,v.radius));
  v.makeSafe();camera.position.copy(orbit.target).add(new Vector3().setFromSpherical(v));orbit.update();
 });
}
