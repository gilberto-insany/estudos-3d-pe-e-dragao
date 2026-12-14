import {shadowField} from './penumbra.js';
// AgX keeps the gold detail in the horns but needs a slight print contrast
// curve for keratin. Do it in linear light, before the display conversion.
// On the clear cornea only, reflect the softbox and the low warm fire source
// in world space: the highlight tracks the view and vanishes behind the lids.
export function finishMaterial(material,clock,reflection,mouthPose,baked){
  const wet=material.transparent&&/córnea/i.test(material.name);
  const body=/Carmim/i.test(material.name);
  const eye=/Âmbar/i.test(material.name);
  const teeth=/Dentina/i.test(material.name);
  const scutes=/Escamas/i.test(material.name);
  const lids=/palpebral/i.test(material.name);
  const tissues=/Gengiva|Língua/i.test(material.name);
  const pharynx=/faríngeos/i.test(material.name);
  material.customProgramCacheKey=()=>material.name+String(baked);
  material.onBeforeCompile=shader=>{
    shadowField(shader,mouthPose,baked);
    const shade='#include <tonemapping_fragment>';
    if(!wet){
      if(eye||teeth||lids||tissues){
        const node='#include <opaque_fragment>';
        shader.fragmentShader=shader.fragmentShader.replace(node,(eye?`
          // Inner refraction through the honey-coloured iris. Preserve the
          // existing slit pupil and use the shell above for the hard glint.
          outgoingLight=outgoingLight*.15+diffuseColor.rgb*vec3(1.80,1.24,.012)*(.009+1.71*vAccess*vAccess*vAccess);
        `:teeth?`
          float transmission=pow(max(0.,1.-dot(geometryNormal,geometryViewDir)),2.);
          outgoingLight+=diffuseColor.rgb*vec3(.64,.35,.23)*(.29+3.17*vAccess+transmission*1.28);
        `:lids?`
          outgoingLight+=diffuseColor.rgb*.22;
        `:`
          outgoingLight=outgoingLight*vec3(.62,.18,.12)+diffuseColor.rgb*vec3(.19,.037,.011);
        `)+node);
      }
      if(body||pharynx||scutes){
        // Very soft scattered bounce on the mouth of the airway. The light
        // falls off on the actual axis of the cavity rather than the screen.
        // A contact shadow under the tongue follows the bone in local space.
        shader.uniforms.uMouthPose=mouthPose;shader.uniforms.uStage=reflection;
        const project='#include <project_vertex>',out='#include <opaque_fragment>';
        shader.vertexShader='varying vec3 vSurfacePos;\n'+shader.vertexShader.replace(project,
          project+'\nvSurfacePos=(modelMatrix*vec4(transformed,1.)).xyz;');
        shader.fragmentShader='varying vec3 vSurfacePos;uniform vec2 uMouthPose; uniform float uStage;\n'+shader.fragmentShader.replace(out,(pharynx?`
          float station=dot(vSurfacePos-vec3(0.,.494,.222),vec3(.0,.507,-.862));
          float scatter=1.-smoothstep(.013,.064,station);
          vec3 outward=inverseTransformDirection(normal,viewMatrix);
          float glancing=dot(outward,normalize(vec3(.37,-.46,1.)));
          outgoingLight+=vec3(.020,.00225,.0023)*scatter*scatter*max(.09,.39+.68*glancing);
        `:`
          vec3 fromHinge=vSurfacePos-vec3(0.,.526,.157);
          float bend=.265*uMouthPose.x;
          float sy=sin(bend),cy=cos(bend);
          vec2 rest=mat2(cy,-sy,sy,cy)*fromHinge.yz;
          float along=clamp((rest.y-.055)/.083,0.,1.);
          float vheight=rest.x+.053+.035*along-.011*uMouthPose.y*along;
          float under=1.-smoothstep(-.022,-.003,vheight);
          float depth=smoothstep(-.059,-.034,vheight)*under;
          float reach=smoothstep(.021,.056,rest.y)*(1.-smoothstep(.112,.149,rest.y));
          float side=1.-smoothstep(mix(.022,.012,along),mix(.059,.037,along),abs(fromHinge.x));
          outgoingLight*=1.-.83*max(0.,depth*reach*side);
          // Neutral studio mode omits the coloured studio reflectors below.
          if(uStage>.0) {
          vec3 worldN=inverseTransformDirection(geometryNormal,viewMatrix);
          float topEdge=clamp(1.-dot(geometryNormal,geometryViewDir),.0,1.);
          float grazing=topEdge*topEdge;
          float onHead=smoothstep(.47,.588,vSurfacePos.y);
          float onPlate=smoothstep(.018,.16,vSurfacePos.z);
          float sideLight=max(0.,dot(worldN,normalize(vec3(-.595,.54,.38))));
          float pillar=max(0.,dot(worldN,normalize(vec3(.35,.51,-.73))));
          float ridge=sideLight*sideLight;
          float warm=pillar*pillar;
          float comb=smoothstep(.10,.18,abs(vSurfacePos.x))*(1.-smoothstep(-.045,.12,vSurfacePos.z));
          float coral=max(0.,-worldN.z*.76+worldN.x*.36+.29*worldN.y);
          float rimmed=smoothstep(.20,.97,topEdge);
          outgoingLight+=vec3(1.,.50,.34)*comb*rimmed*rimmed*(.002+.31*coral)*onHead*vAccess;
          float taper=smoothstep(.60,.89,vSurfacePos.y);
          float hornEdge=smoothstep(.725,.844,vSurfacePos.y)*max(.0,worldN.y*.5+worldN.z*.3);
          outgoingLight+=hornEdge*vec3(.10,.12,.19)*vAccess;
          outgoingLight*=1.-.30*comb*taper;
          float lipHot=max(0.,.28-worldN.y)*smoothstep(.43,.482,vSurfacePos.y)*(1.-smoothstep(.494,.554,vSurfacePos.y))*smoothstep(.18,.28,vSurfacePos.z);
          outgoingLight+=diffuseColor.rgb*lipHot*vec3(.66,.27,.019);
          float rear=smoothstep(.2,.57,vSurfacePos.y)*smoothstep(.06,.21,-vSurfacePos.z);
          outgoingLight+=vec3(.90,.24,.14)*rear*pow(max(0.,dot(worldN,normalize(vec3(.33,.32,-.91)))),5.)*vSoft.z*rimmed;
          outgoingLight+=vec3(.0006,.0011,.0021)*vAccess*max(0.,worldN.y)*(1.-onHead)*(1.-comb)*(1.-onPlate);
          float feather=clamp(vSoft.y+.23*vAccess,0.,1.);
          float hot=clamp(vSoft.z+.17*vAccess,0.,1.);
          float plateShadow=smoothstep(.17,.74,vAccess);
          float scaleTop=.018*plateShadow*onPlate;
          float feathered=smoothstep(.49,.551,vSurfacePos.y);
          outgoingLight+=vec3(.60,.77,1.)*(.055+.78*grazing)*ridge*feather*feathered;
          outgoingLight+=vec3(1.,.46,.26)*(.001+.49*grazing*onHead)*warm*hot;
          outgoingLight+=vec3(.42,.61,1.)*scaleTop*(.22+.78*onHead)*max(0.,worldN.y);
          outgoingLight+=vec3(.016,.005,.0008)*plateShadow*onPlate*(1.-onHead);
          outgoingLight+=vec3(.021,.003,.0008)*hot*max(.0,1.-onPlate)*smoothstep(.1,.4,vSurfacePos.y);
          float mouth=smoothstep(.12,.2,vSurfacePos.z)*(1.-smoothstep(.48,.555,vSurfacePos.y));
          outgoingLight*=1.-mouth*.81*(1.-smoothstep(.01,.32,vAccess));
          // Long studio reflectors. Their highlights travel over the actual
          // normal field while orbiting instead of whitening the base colour.
          vec3 reflected=inverseTransformDirection(reflect(-geometryViewDir,geometryNormal),viewMatrix);
          float skylight=dot(reflected,normalize(vec3(.21,.88,.54)));
          float sunset=dot(reflected,normalize(vec3(.31,-.49,-.81)));
          float shafts=smoothstep(.61,.95,skylight);
          float bands=smoothstep(.71,.99,sunset);
          float edgeLeak=smoothstep(.44,.94,topEdge);
          float litScales=smoothstep(.11,.72,vAccess);
          outgoingLight+=vec3(.005,.0042,.0045)*shafts*shafts*litScales*(.22+.78*onHead);
          outgoingLight+=vec3(.014,.0042,.002)*bands*bands*hot*litScales;
          outgoingLight+=vec3(.025,.006,.002)*edgeLeak*hot*feathered*litScales;
          outgoingLight+=vec3(.0047,.0014,.00025)*max(0.,-worldN.y)*litScales*mouth;
          outgoingLight+=vec3(.049,.046,.052)*warm*grazing*onHead*hot;
          float breast=1.-smoothstep(.07,.45,vSurfacePos.y);
          outgoingLight*=vec3(1.,1.-.04*breast,1.-.16*breast);
          outgoingLight+=vec3(.005,.001,.00048)*breast*vSoft.w;
          float ember=smoothstep(.49,.76,-worldN.y);
          outgoingLight+=vec3(.023,.004,.0005)*ember*litScales*(1.-onPlate);
          }
        `)+out);
      }
      if(eye){
        shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>', `
         outgoingLight=pow(max(outgoingLight,vec3(.00004)),vec3(1.1,1.15,1.2))*vec3(1.06,1.21,.24);
        #include <opaque_fragment>`);
      }
      if(teeth){
        shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
          // Narrow source grazing across the front canines, in sculpt space.
          vec3 pt= cameraPosition-(vViewPosition*mat3(viewMatrix));
          float edge=smoothstep(.284,.315,pt.z);
          float returning=smoothstep(-.035,.053,pt.x);
          outgoingLight*=vec3(.91,.79,.67)*(.45+.62*returning);
          float bounce=1.-smoothstep(.434,.459,pt.y);
          float cut=smoothstep(.283,.310,pt.z)*bounce;
          float canines=smoothstep(.225,.296,pt.z)*(1.-smoothstep(.305,.334,pt.z));
          float points=1.-smoothstep(.004,.014,abs(pt.y-.438));
          outgoingLight+=vec3(1.4,.82,.55)*canines*points*returning*(.40+transmission);
          outgoingLight+=vec3(1.,.62,.39)*(.08*edge+.52*cut)*(.18+1.79*transmission)*returning;
        #include <opaque_fragment>`);
      }
      shader.fragmentShader=shader.fragmentShader.replace(shade,shade+`
      gl_FragColor.rgb=pow(max(gl_FragColor.rgb,vec3(.0)),vec3(1.26));`);
      return;
    }
    shader.uniforms.uClock=clock;shader.uniforms.uFirelight=reflection;
    const alpha='#include <opaque_fragment>';
    shader.fragmentShader='uniform float uClock, uFirelight;\n'+shader.fragmentShader.replace(alpha,`
      vec3 R=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
      float angle=length((R-normalize(vec3(.52,.74,.68)))*vec3(.64,1.54,1.0));
      float strip=1.-smoothstep(.048,.091,angle);
      float spark=exp(-angle*angle*98.);
      float sway=.062*sin(15.*R.y+uClock*3.7)+.027*sin(47.*R.y-uClock*6.);
      float room=exp(-pow(abs(R.y+.19)*2.75,2.))*smoothstep(.46,.85,abs(R.x));
      float rim=exp(-abs(R.z-.072+sway)*31.)+.55*exp(-abs(R.z-.19-sway*.41)*46.);
      float fire=uFirelight*room*(rim+.22*exp(-abs(R.z-.09)*6.));
      float wick=exp(-abs(R.z-.11+.45*sway)*15.)*room*fire;
      float shine=strip+.25*spark+.82*fire+.20*wick;
      outgoingLight+=vec3(1.08,1.28,1.74)*(4.*strip+.34*spark)+vec3(6.0,.76,.004)*fire;
      `+alpha+`
      gl_FragColor.a=max(gl_FragColor.a,min(.86,shine));`);
  };
}
