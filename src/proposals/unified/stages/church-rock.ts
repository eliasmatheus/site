import * as THREE from 'three';
import { HALF, ROCK, Z1, Z7 } from './church-plan';

/** Broken shoreline and raking light on the bearing surface. No second water or sky pass. */
export function createRock() {
  const uniforms = {
    uOpacity: { value: 0 },
    uTrace: { value: 0 },
    // The scene's FogExp2, as the church's own shaders take it (church-build.ts, churchFog).
    uFogColor: { value: new THREE.Color() },
    uFogDensity: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    transparent: true,
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      void main(){
        vec4 p = modelMatrix * vec4(position,1.);
        vWorld = p.xyz;
        gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uOpacity,uTrace,uFogDensity;
      uniform vec3 uFogColor;
      varying vec3 vWorld;
      float hash(vec2 p){
        vec3 q = fract(p.xyx * vec3(.1031,.1030,.0973));
        q += dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float stone(vec2 p){
        vec2 i=floor(p), f=fract(p);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                   mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      void main(){
        vec2 p=vWorld.xz;
        vec2 edge = abs(p-vec2(0.,${((Z1 + Z7) / 2).toFixed(1)})) - vec2(8.,19.);
        float coast = length(max(edge,vec2(0.))) - 2. - stone(p*.45)*3. - stone(p*2.);
        if (coast>0.) discard;
        vec2 r=mat2(.82,.57,-.57,.82)*p*vec2(1.,2.3);
        float h=abs(stone(r)-.45)+.24*stone(r*3.7)+.09*stone(r*12.);
        vec3 rock=vec3(p.x,h*.33,p.y);
        vec3 n=normalize(cross(dFdx(rock),dFdy(rock)));
        float sheen=pow(max(0.,dot(n,normalize(vec3(-.38,.68,-.6)))),6.);
        vec3 col=vec3(.011,.018,.026)*(.4+h)+vec3(.048,.065,.085)*sheen;
        float dist=length(p-vec2(${(-HALF).toFixed(1)},${Z1.toFixed(1)}));
        col+=vec3(1.,.24,.035)*uTrace*exp(-dist*1.25)*(.3+sheen*2.);
        float fog=length(cameraPosition-vWorld)*uFogDensity;
        col=mix(col,uFogColor,1.-exp(-fog*fog));
        gl_FragColor=vec4(col,uOpacity*smoothstep(0.,.35,-coast));
      }`,
  });
  const rock = new THREE.Mesh(new THREE.PlaneGeometry(32, 52), material);
  rock.rotation.x = -Math.PI / 2;
  rock.position.set(0, ROCK, (Z1 + Z7) / 2);
  return { island: rock, uniforms };
}
