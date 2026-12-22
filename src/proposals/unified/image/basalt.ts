import type { MeshStandardMaterial } from 'three';

// Fractures run along the columns. Coordinates stay on the instance as the
// canyon sinks, and vary with its scale so neighbouring rocks do not repeat.
export function wetBasalt(material: MeshStandardMaterial) {
  const previous = material.onBeforeCompile;
  material.roughness = 0.56;
  material.metalness = 0.045;
  material.color.set(0x303d4b);
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    shader.vertexShader =
      'varying vec3 vRock; varying float vHeight;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vRock=position;
      vHeight=(modelMatrix*vec4(position,1.)).y;
      #ifdef USE_INSTANCING
        vHeight=(modelMatrix*instanceMatrix*vec4(position,1.)).y;
        vec3 size=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
        vRock=vRock*size+size.zyx*3.7;
      #endif
    `,
      );
    shader.fragmentShader =
      `
      varying vec3 vRock; varying float vHeight;
      float stoneHash(vec3 p){
        p=fract(p*.1031);
        p+=dot(p,p.zyx+33.33);
        return fract((p.x+p.y)*p.z);
      }
      float strata(vec3 p){
        vec3 i=floor(p),a=fract(p);
        a=a*a*(3.-2.*a);
        vec3 x=vec3(1,0,0),y=x.yxz,z=x.yzx;
        return mix(mix(mix(stoneHash(i),stoneHash(i+x),a.x),mix(stoneHash(i+y),stoneHash(i+x+y),a.x),a.y),
          mix(mix(stoneHash(i+z),stoneHash(i+x+z),a.x),mix(stoneHash(i+y+z),stoneHash(i+1.),a.x),a.y),a.z);
      }
    ` +
      shader.fragmentShader
        .replace(
          '#include <normal_fragment_maps>',
          `
      #include <normal_fragment_maps>
      vec3 rock=vRock*vec3(4.,1.3,4.);
      float band=strata(rock);
      float grain=strata(vRock*16.+band);
      float grit=strata(vRock*54.);
      float pore=abs(band-.5)+.29*grain+.135*grit;
      vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
      vec3 rx=cross(dy,normal),ry=cross(normal,dx);
      float det=dot(dx,rx);
      vec3 grad=rx*dFdx(pore)+ry*dFdy(pore);
      normal=normalize(max(1e-9,abs(det))*normal-.055*sign(det)*grad);
      roughnessFactor=clamp(.7-.32*grain+.11*(grit-.5),.38,.77);
      float waterline=vHeight-.055*band-.035*grit;
      float wet=1.-smoothstep(.04,.38+.12*grain,waterline);
      diffuseColor.rgb*=(.25+1.6*pore)*(1.-.58*wet);
      roughnessFactor=mix(roughnessFactor,.28,wet);
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      outgoingLight=outgoingLight/(1.+1.8*outgoingLight);
      // Water drains off the raised faces first. Leave thin, broken
      // lines of bubbles in the damp joints above the wash.
      float joint=1.-smoothstep(.015,.12,abs(band-.5+.09*(grain-.5)));
      float retained=joint*(1.-smoothstep(.06,.46,waterline))*smoothstep(.26,.69,grit);
      float lip=1.-smoothstep(.012,.046+fwidth(waterline),abs(waterline));
      outgoingLight+=vec3(.32,.37,.41)*retained;
      outgoingLight+=vec3(.16,.205,.26)*lip*(.32+.68*grain);
      #include <opaque_fragment>
    `,
        );
  };
}
