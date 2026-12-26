/**
 * Elias behind the visor. The helmet stays on for the whole trip; at the portrait the glass is
 * clear and shows his face, it turns to a mirror for the flight, and at the second portrait it
 * clears again. The face (visor/face.jpg) and the night it reflects (visor/sky.webp) are in the
 * repository by Elias's decision of 2026-12-19, for the proposal only: they are imported here, so
 * only this route downloads them. If either fails to load, the visor stays the mirror it was.
 *
 * The material is Astra's study (reference/handoff/2026-12-19-abertura/rosto-no-capacete, demo
 * v2), ported as is: for each pixel the line of sight runs to a curved surface with a nose relief
 * behind the glass, reads the photograph there, and adds the shadow under the brow, the padded
 * lining, the amber lamp rails and the reflection of the world over the skin.
 *
 * Changes for the trip (see PEDIDOS.md): the eye is taken into the helmet's bind frame through the
 * skin (the suit breathes and flies), the colour is linearised for the tone-mapped pipeline, and
 * as the glass seals it hands over to the flight visor of image/look.ts.
 *
 * Owner: Astra (the material). Port and wiring by Opus.
 */
import * as THREE from 'three';
import faceUrl from './visor/face.jpg?url';
import skyUrl from './visor/sky.webp?url';

export interface VisorAssets {
  face: THREE.Texture;
  sky: THREE.Texture;
}

export interface VisorFace {
  /** 0: clear, his face behind the glass. 1: sealed, the flight mirror. */
  setSeal(v: number): void;
  /**
   * How much light reaches his face, 0 to 1. At the opening the eclipse leaves it almost dark:
   * there is a face, but not whose (Elias, 20/12). At Next it is lit again.
   */
  setLight(v: number): void;
}

/** The face and the night it reflects, or null when either cannot be loaded. Never throws. */
export async function loadVisorAssets(): Promise<VisorAssets | null> {
  try {
    const loader = new THREE.TextureLoader();
    const [face, sky] = await Promise.all([loader.loadAsync(faceUrl), loader.loadAsync(skyUrl)]);
    return { face, sky };
  } catch {
    return null;
  }
}

const VERTEX_PARS = /* glsl */ `
varying vec3 vVisorP;
varying vec3 vVisorEye;
`;

// The eye in the helmet's bind frame, where the study's numbers live: through the model and,
// when skinned, through the bones that carry the visor.
const VERTEX = /* glsl */ `
#include <project_vertex>
vVisorP = position;
#ifdef USE_SKINNING
  vVisorEye = (inverse(modelMatrix * skinMatrix) * vec4(cameraPosition, 1.)).xyz;
#else
  vVisorEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz;
#endif
`;

// Astra's fragment, unchanged inside visorFace(): p and eye in the bind frame, n the view normal.
const FRAGMENT_PARS = /* glsl */ `
varying vec3 vVisorP;
varying vec3 vVisorEye;
uniform sampler2D visorPhoto, visorSky;
uniform float visorSeal, visorLight;
float visorSq(float a){return a*a;}
vec3 visorFace(vec3 p, vec3 eye, vec3 n, float seal){
 #define sq visorSq
 #define photo visorPhoto
 #define sky visorSky
 vec3 dir=normalize(p-eye);
 vec2 q=vec2(0.);
 float z=.151;
 for(int i=0;i<4;i++){
 q=(p.xy+dir.xy*(z-p.z)/dir.z-vec2(0.,1.634))/.065;
 z=.151-.033*min(1.4,sq(q.x)+.36*sq(q.y))+.016*exp(-sq(q.x/.22)-sq((q.y+.14)/.26));
 }
 vec2 uv=vec2(.5,.461)+q*vec2(.305,.229);

 // Soft contact shadow inside the fabric opening
 vec2 h=(p.xy+dir.xy*(.162-p.z)/dir.z-vec2(0.,1.625))/.065;
 vec2 a=abs(h);
 float cheek=abs(q.x)+.25*smoothstep(.36,1.3,-q.y);
 float brow=q.y+.22*sq(q.x);
 float mask=(1.-smoothstep(.61,.95,cheek))*(1.-smoothstep(.43,.88,brow))*
 (1.-smoothstep(.97,1.33,-q.y+.36*sq(q.x)));
 vec3 skin=texture2D(photo,uv).rgb*vec3(1.19,.98,.81);
 vec3 amber=vec3(1.,.43,.13);
 // In the dark only the eclipse's rim on one cheek and brow is left: a face, not whose.
 float rimLit=exp(-sq((q.x+.62)/.2))*(1.-smoothstep(-.2,.5,q.y));
 skin*=mix(.035+.5*rimLit,1.,visorLight);
 skin+=amber*(.17*exp(-sq((q.x+.58)/.28))+.04)*mix(.6,1.,visorLight);
 vec2 b=(p.xy-vec2(0.,1.624))/vec2(.126,.108);
 float rim=length(b);
 // Ribbed ear cushions and sewn brow panel
 float ear=a.x+.24*sq(h.y)-1.;
 float cap=h.y+.21*sq(h.x)-.93;
 float weave=.81+.19*sin(104.*ear+3.*sin(h.y*4.))*sin(137.*h.y);
 float pad=exp(-sq((ear-.005)/.175)-sq(h.y/1.03));
 float stitch=exp(-sq((ear+.10)/.016))*(.58+.42*sin(h.y*97.));
 vec3 lining=vec3(.017,.015,.021)+vec3(.21,.19,.18)*weave*pad+
 vec3(.18,.15,.13)*stitch*(1.-smoothstep(.64,1.,a.y));
 lining+=vec3(.13,.14,.17)*exp(-sq((cap-.09)/.14)-sq(h.x/.94))*(.8+.2*sin(cap*98.));
 lining+=vec3(.09,.072,.06)*exp(-sq((cap-.23)/.018)-sq(h.x/.81));
 lining+=vec3(.08,.073,.065)*exp(-sq((h.y+1.19-.31*sq(h.x))/.12));
 vec3 inside=mix(lining,skin,mask);
 // Recessed lamp rails closer to the glass than the hood
 vec2 rail=abs((p.xy+dir.xy*(.227-p.z)/dir.z-vec2(0.,1.624))/.065);
 float strip=abs(rail.x+.22*sq(rail.y)-1.245);
 float lamp=1.-smoothstep(.68,1.09,rail.y);
 inside+=lamp*(amber*(.47*exp(-strip*9.)+.67*exp(-strip*49.))+vec3(.56,.43,.28)*exp(-strip*85.));
 inside*=1.-smoothstep(.78,1.02,rim);
 vec3 N=normalize(n);
 vec3 R=reflect(normalize(vec3(b*.13,-1.)),N);
 vec2 st=vec2(atan(R.x,R.z),asin(clamp(R.y,-1.,1.)));
 vec3 env=texture2D(sky,clamp(vec2(.65,.44)+st*vec2(.28,.52),.001,.999)).rgb;
 float ring=abs(length(st-vec2(-.12,-.08))-.57);
 vec3 glow=vec3(1.,.33,.11)*(.68*exp(-ring*22.)+.21*exp(-ring*5.))+vec3(1.,.84,.58)*exp(-ring*180.);
 float edge=pow(1.-max(N.z,0.),2.);
 vec3 reflection=env*vec3(.68,.76,.98)+vec3(.024,.064,.13)+glow*(mix(.12+.5*smoothstep(-.32,.38,st.x+.58*st.y),1.,seal));
 reflection+=vec3(.27,.48,.70)*(edge+.52*exp(-sq((st.y-.86)/.11)-sq((st.x-.67)/.68)));
 float t=smoothstep(0.,1.,seal);
 vec3 shine=vec3(.48,.68,.94)*(.45*exp(-sq((st.y-.99+.24*st.x)/.19)-sq((st.x+.74)/.64))+.27*exp(-sq((st.y+.63+.09*st.x)/.047)-sq((st.x-.86)/.59)));
 float band=st.y-.51+.21*st.x+.14*sq(st.x);
 shine+=vec3(.39,.62,.90)*(.25*exp(-sq(band/.24))+.10*exp(-sq(band/.043)))*exp(-sq((st.x+.17)/1.14));
 return shine+inside*(1.-t)+reflection*(.29+.71*t+.29*smoothstep(.42,1.,rim));
 #undef sq
 #undef photo
 #undef sky
}
`;

// The study drew straight to the screen; here the picture is tone-mapped later, so its colour is
// taken back to linear. Past the middle of the seal the flight visor (image/look.ts) takes over.
const FRAGMENT = /* glsl */ `
if (visorSeal < .999) {
  vec3 visor = pow(max(visorFace(vVisorP, vVisorEye, normal, visorSeal), 0.), vec3(2.2));
  outgoingLight = mix(visor, outgoingLight, smoothstep(.5, 1., visorSeal));
}
#include <opaque_fragment>
`;

/** Put the face behind the suit's visor. Call after dressSuit (image/look.ts). */
export function fitVisor(model: THREE.Object3D, assets: VisorAssets): VisorFace {
  // As the study reads them: straight values, no colour conversion.
  assets.face.colorSpace = THREE.NoColorSpace;
  assets.sky.colorSpace = THREE.NoColorSpace;
  const seal = { value: 0 };
  const light = { value: 1 };
  model.traverse((m) => {
    if (!(m instanceof THREE.Mesh)) return;
    const mat = m.material as THREE.MeshStandardMaterial;
    if (!mat.name.includes('Visor')) return;
    const before = mat.onBeforeCompile.bind(mat);
    mat.customProgramCacheKey = () => 'storm-visor-face';
    mat.onBeforeCompile = (shader, renderer) => {
      before(shader, renderer);
      shader.uniforms['visorPhoto'] = { value: assets.face };
      shader.uniforms['visorSky'] = { value: assets.sky };
      shader.uniforms['visorSeal'] = seal;
      shader.uniforms['visorLight'] = light;
      shader.vertexShader =
        VERTEX_PARS + shader.vertexShader.replace('#include <project_vertex>', VERTEX);
      shader.fragmentShader =
        FRAGMENT_PARS + shader.fragmentShader.replace('#include <opaque_fragment>', FRAGMENT);
    };
  });
  return {
    setSeal(v) {
      seal.value = THREE.MathUtils.clamp(v, 0, 1);
    },
    setLight(v) {
      light.value = THREE.MathUtils.clamp(v, 0, 1);
    },
  };
}
