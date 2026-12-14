import {Uint8BufferAttribute,ShaderChunk} from 'three';

// Baked occlusion, not a camera projection. The compact stream stores four
// softbox visibility weights + skylight access per vertex on the actual
// sculpture. Only vertices affected by opening the jaw have a second record.
// Positions, normals, materials, camera response & flame lighting stay live.
export async function readVisibility(){
  try{
    const res=await fetch('./sombras.bin');
    if(!res.ok)return null;
    return await res.arrayBuffer();
  }catch{return null;}
}
export function bindVisibility(root,bytes){
  if(!bytes||bytes.byteLength<16)return false;
  const [magic,count,delta,groups]=new Uint32Array(bytes,0,4);
  const size=16+groups*4;
  if(magic!==0x38474c44||size+count*5+delta*9!==bytes.byteLength)return false;
  const sizes=new Uint32Array(bytes,16,groups),meshes=[];
  root.traverse(n=>{if(n.isMesh)meshes.push(n);});
  if(groups!==meshes.length||meshes.some((m,i)=>sizes[i]!==m.geometry.attributes.position.count))return false;
  const light=new Uint8Array(count*4),sky=new Uint8Array(count*2),buf=new Uint8Array(bytes);
  for(let i=0,p=size;i<count;i++,p+=5){
    light[4*i]=buf[p];light[4*i+1]=buf[p+1];light[4*i+2]=buf[p+2];light[4*i+3]=buf[p+3];
    sky[2*i]=sky[2*i+1]=buf[p+4];
  }
  const open=light.slice(),view=new DataView(bytes);
  for(let i=0,k=size+count*5,p=k+delta*4;i<delta;i++,p+=5){
    const j=view.getUint32(k+4*i,true);
    if(j>=count)return false;
    open[4*j]=buf[p];open[4*j+1]=buf[p+1];open[4*j+2]=buf[p+2];open[4*j+3]=buf[p+3];sky[2*j+1]=buf[p+4];
  }
  let i=0;
  for(const {geometry:g} of meshes){
    const end=i+g.attributes.position.count;
    g.setAttribute('softA',new Uint8BufferAttribute(light.subarray(4*i,4*end),4,true));
    g.setAttribute('softB',new Uint8BufferAttribute(open.subarray(4*i,4*end),4,true));
    g.setAttribute('access',new Uint8BufferAttribute(sky.subarray(2*i,2*end),2,true));
    i=end;
  }
  return true;
}

// Each coefficient attenuates a single lamp before evaluating its own
// microfacet response. Keep moving light in the throat independent.
const sampled=ShaderChunk.lights_fragment_begin
.replace('getDirectionalLightInfo( directionalLight, directLight );', `
  getDirectionalLightInfo( directionalLight, directLight );
  #if UNROLLED_LOOP_INDEX < 4
    directLight.color *= (.005+ .995*vSoft[ UNROLLED_LOOP_INDEX ])*vFalloff[ UNROLLED_LOOP_INDEX ];
  #else
    directLight.color *= vAccess;
  #endif
`)
.replace('getPointLightInfo( pointLight, geometryPosition, directLight );', `
  getPointLightInfo( pointLight, geometryPosition, directLight );
  #if UNROLLED_LOOP_INDEX == 0
    directLight.color *= vAccess;
  #endif
`);
export function shadowField(shader,pose,valid){
  const vary='varying vec4 vSoft,vFalloff; varying float vAccess;\n';
  shader.uniforms.uPoseLighting=pose;
  shader.vertexShader=vary+(valid?'attribute vec4 softA,softB; attribute vec2 access; uniform vec2 uPoseLighting;\n':'')+shader.vertexShader.replace('#include <project_vertex>',
    '#include <project_vertex>\n'+(valid?`
      float t=smoothstep(0.,.88,uPoseLighting.x);
      vSoft=mix(softA,softB,t);
      vAccess=mix(access.x,access.y,t);
    `:"vSoft=vec4(.74);vAccess=.7;")+`
      // The crescent softbox spills across the crest, not the lower throat.
      // Work in sculpt space so rotating the camera keeps the rig in place.
      vec3 pLamp=(modelMatrix*vec4(transformed,1.)).xyz;
      float crown=smoothstep(.32,.55,pLamp.y);
      float farSide=smoothstep(-.15,.14,-pLamp.x);
      float up=smoothstep(.46,.60,pLamp.y);
      float rimLight=smoothstep(.27,.61,pLamp.y);
      vFalloff=vec4(
        mix(.35,.84,crown)+.22*crown*farSide,
        mix(.403,1.012,up)+.69*farSide*crown,
        .44+.74*rimLight,
        .88+.14*crown);
    `);
  shader.fragmentShader=vary+shader.fragmentShader.replace('#include <lights_fragment_begin>',sampled)
    .replace('#include <aomap_fragment>',`#include <aomap_fragment>
      float canopy=.02+.98*vAccess;
      reflectedLight.indirectDiffuse*=canopy;
      reflectedLight.indirectSpecular*=canopy*canopy;
      #ifdef USE_CLEARCOAT
        clearcoatSpecularIndirect*=canopy*canopy;
      #endif
    `);
}
