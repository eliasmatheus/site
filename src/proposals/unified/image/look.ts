/**
 * How the astronaut is lit and dressed: a coral rim on the shoulder, a silver moon from the side,
 * a blue bounce from the water below, and the visor that reflects the storm and the two
 * parentheses.
 *
 * Owner: Astra (the image). The rig and the visor are Astra's round-2 values; the rig now follows
 * him along the whole trip.
 */
import * as THREE from 'three';
import { bandAt } from '../core/bands';
import { knotIndex } from '../core/journey';
import panorama from './storm.webp?url';
import type { StageModule } from '../core/stage';

/** Dress the suit's materials once the model has loaded (called by core/astronaut.ts). */
export function dressSuit(model: THREE.Object3D): void {
  const sky = new THREE.TextureLoader().load(panorama);
  sky.colorSpace = THREE.SRGBColorSpace;
  model.traverse((m) => {
    if (!(m instanceof THREE.Mesh)) return;
    const mat = m.material as THREE.MeshStandardMaterial;
    if (!mat.name.includes('Visor')) return;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms['stormGlass'] = { value: sky };
      shader.fragmentShader =
        'uniform sampler2D stormGlass;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          /* glsl */ `
vec3 rn = reflect(-normalize(vViewPosition), normal);
float rim = pow(1.0 - max(0.0, dot(normalize(vViewPosition), normal)), 3.0);
// The sky bends into the gold coating, with a dim second image below the seal.
float h = rn.y + 0.2 + .12 * rn.x * rn.x;
vec3 sky = texture2D(stormGlass, vec2(.5 + .48 * rn.x, .05 + abs(h)*.68)).rgb;
vec2 pane = vec2(rn.x + .34, h-.23);
float arc = abs(length(pane * vec2(1.16,1.)) - .232);
float reflection = mix(.22,1.,smoothstep(-.016,.01,h));
vec3 neon = vec3(1.,.28,.056) * (exp(-arc * 110.)+.22*exp(-arc*18.));
outgoingLight = vec3(.004,.009,.018) + vec3(.3,.6,1.)*rim +
  reflection * (sky * vec3(.58,.69,.78) + neon * smoothstep(.07,.13,abs(pane.x))) +
  vec3(.27,.064,.014)*exp(-abs(h)*42.);
#include <opaque_fragment>`,
        );
    };
  });
}

/** The silver overcast arrives at the shore and disappears into the cloud. */
export function naveLight(k: number): number {
  return (
    THREE.MathUtils.smoothstep(k, knotIndex('bay'), knotIndex('door')) *
    (1 - THREE.MathUtils.smoothstep(k, knotIndex('apse'), knotIndex('cloud')))
  );
}

/** The light that travels with him. */
export const rig: StageModule = {
  id: 'env:rig',
  owner: 'astra',
  create() {
    const group = new THREE.Group();
    const target = new THREE.Object3D();
    const rim = new THREE.DirectionalLight(0xff8d45, 6);
    const moon = new THREE.DirectionalLight(0x98d9ff, 2);
    const bounce = new THREE.DirectionalLight(0x6f8fb0, 0.7);
    const sky = new THREE.HemisphereLight(0xc3dfff, 0x526077, 0.64);
    for (const l of [rim, moon, bounce]) l.target = target;
    const band = new THREE.Color();
    group.add(target, rim, moon, bounce, sky);
    return {
      group,
      update(f) {
        target.position.copy(f.body);
        const m = f.mood;
        const portrait = 1 - THREE.MathUtils.smoothstep(f.k, 0, 1.8);
        const sunrise = THREE.MathUtils.smoothstep(m.dawn, 0.52, 1);
        const nave = naveLight(f.k);
        // The aimed helmet spot now reaches the truss directly.
        const fill =
          1 -
          0.5 *
            THREE.MathUtils.smoothstep(f.k, knotIndex('bay'), knotIndex('shore')) *
            (1 - THREE.MathUtils.smoothstep(f.k, knotIndex('apse'), knotIndex('roof')));
        const veil = 1 - 0.52 * m.clouds;
        rim.position.set(-5, 2 + sunrise * 2, -3).add(f.body);
        moon.position.set(3, 4, 1 + portrait * 2.5).add(f.body);
        bounce.position.set(0, -4, 1.5).add(f.body);
        rim.color.setRGB(1, 0.19 + 0.25 * sunrise, 0.068 + 0.11 * sunrise);
        // The slit in the cloud is the only warm source until the line runs.
        bandAt(f.k, band);
        const slit = 1 - THREE.MathUtils.smoothstep(Math.abs(f.k - knotIndex('cloud')), 0.12, 0.87);
        const dusk = THREE.MathUtils.smoothstep(f.k, knotIndex('lift'), knotIndex('bay'));
        rim.color.lerp(band, dusk);
        rim.position.x += 3 * slit;
        rim.intensity = fill * (5.2 + sunrise * 5) * veil + 4 * slit;
        moon.color.setRGB(0.32 + 0.29 * portrait, 0.68 + 0.19 * portrait, 1);
        moon.intensity =
          (1 - 0.66 * slit) *
          fill *
          (1.72 + 0.9 * nave - 0.15 * portrait) *
          veil *
          (1 - 0.34 * sunrise);
        bounce.intensity = 0.46 * m.water + 0.74 * nave;
        sky.intensity = fill * (0.63 * nave + 0.68 * veil + 0.26 * sunrise);
      },
    };
  },
};
