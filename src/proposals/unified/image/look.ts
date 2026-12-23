/**
 * How the astronaut is lit and dressed: a coral rim on the shoulder, a silver moon from the side,
 * a blue bounce from the water below, and the visor that reflects the storm and the two
 * parentheses.
 *
 * Owner: Astra (the image). The rig and the visor are Astra's round-2 values; the rig now follows
 * him along the whole trip.
 */
import * as THREE from 'three';
import { brightestExit } from './exits';
import { crossing } from './gate';
import { KNOTS } from '../flight/route';
import { bandAt } from '../core/bands';
import { knotIndex } from '../core/journey';
import { PALETTE } from './palette';
import panorama from './storm.webp?url';
import type { StageModule } from '../core/stage';

const silver = { value: 0 };
const edgeLight = { value: 0 };
const signal = { value: new THREE.Vector3() };
const glassLight = { value: 0 };

/** Dress the suit's materials once the model has loaded (called by core/astronaut.ts). */
export function dressSuit(model: THREE.Object3D): void {
  const sky = new THREE.TextureLoader().load(panorama);
  sky.colorSpace = THREE.SRGBColorSpace;
  const lit = new Set<THREE.Material>();
  model.traverse((m) => {
    if (!(m instanceof THREE.Mesh)) return;
    const mat = m.material as THREE.MeshStandardMaterial;
    if (!mat.name.includes('Visor')) {
      if (!(mat instanceof THREE.MeshStandardMaterial) || lit.has(mat)) return;
      lit.add(mat);
      mat.customProgramCacheKey = () => 'crossing-rim';
      mat.onBeforeCompile = (shader) => {
        shader.uniforms['uSilver'] = silver;
        shader.uniforms['uEdgeLight'] = edgeLight;
        shader.fragmentShader =
          'uniform float uEdgeLight,uSilver;\n' +
          shader.fragmentShader.replace(
            '#include <opaque_fragment>',
            `
          if(uEdgeLight>0.){
            float edge=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
            float facing=clamp(.64-.37*normal.x+.29*normal.y,0.,1.);
            outgoingLight+=mix(vec3(1.43,.49,.15),vec3(.54,.88,1.4),uSilver)*uEdgeLight*pow(edge,3.8)*facing;
          }
          #include <opaque_fragment>
        `,
          );
      };
      return;
    }
    // The suit shares a blueprint hook. Keep the visor program distinct.
    mat.customProgramCacheKey = () => 'storm-visor';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms['uSignal'] = signal;
      shader.uniforms['uGlassLight'] = glassLight;
      shader.uniforms['stormGlass'] = { value: sky };
      shader.fragmentShader =
        `uniform vec3 uSignal; uniform sampler2D stormGlass; uniform float uGlassLight;\n` +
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
outgoingLight *= 1.-.8*uSignal.z;
vec2 glint=abs(rn.xy-vec2(.08,-.48));
outgoingLight+=vec3(.85,.94,1.)*uSignal.x*(3.*exp(-max(glint.x*12.,glint.y*19.))+.24*exp(-length(glint)*4.));
outgoingLight+=vec3(1.,.33,.075)*uSignal.y*exp(-abs(h+.13+.09*rn.x)*19.);

vec3 gilt = vec3(.46,.17,.046)*exp(-abs(h)*10.) + sky*vec3(.73,.45,.27);
outgoingLight = mix(outgoingLight, vec3(.026,.016,.023) + gilt + vec3(.65,.38,.19)*rim +
  vec3(1.,.68,.24) * exp(-arc * 78.), uGlassLight);
#include <opaque_fragment>`,
        );
    };
  });
}

/** The silver overcast follows the crossing and clears at the bay. */
export function naveLight(k: number): number {
  return (
    THREE.MathUtils.smoothstep(k, knotIndex('lift'), knotIndex('door')) *
    (1 - THREE.MathUtils.smoothstep(k, knotIndex('apse'), knotIndex('bay')))
  );
}

/** The doorway admits daylight before the climb, through the last high arc. */
export function daylight(k: number): number {
  return (
    // The day is there as soon as he is through the portal (Opus, integration; was to click).
    THREE.MathUtils.smoothstep(k, knotIndex('cloud') + 0.3, knotIndex('cloud') + 0.42) *
    (1 - THREE.MathUtils.smoothstep(k, knotIndex('liftoff'), knotIndex('pages')))
  );
}

/** The light that travels with him. */
export const rig: StageModule = {
  id: 'env:rig',
  owner: 'astra',
  create({ scene, reduced }) {
    const group = new THREE.Group();
    const target = new THREE.Object3D();
    const rim = new THREE.DirectionalLight(0xff8d45, 6);
    const moon = new THREE.DirectionalLight(0x98d9ff, 2);
    const bounce = new THREE.DirectionalLight(0x6f8fb0, 0.7);
    const sky = new THREE.HemisphereLight(0xc3dfff, 0x526077, 0.64);
    for (const l of [rim, moon, bounce]) l.target = target;
    const backlight = new THREE.Vector3();
    const band = new THREE.Color();
    const moonBlue = new THREE.Color(0xb5dfff);
    const gold = new THREE.Color(PALETTE.gold);
    const sunset = new THREE.Color(1, 0.42, 0.17);
    const duskSky = new THREE.Color(0.55, 0.68, 0.95);
    const duskRim = new THREE.Vector3();
    const baton = new THREE.PointLight(gold, 0, 1.35);
    const eclipse = new THREE.Vector3(...(KNOTS[knotIndex('lift')]?.at ?? [-9, 3.3, -14.3]));
    let hand: THREE.Object3D | undefined;
    group.add(target, rim, moon, bounce, sky, baton);
    return {
      group,
      update(f) {
        target.position.copy(f.body);
        const m = f.mood;
        const home = THREE.MathUtils.smoothstep(f.k, knotIndex('descent'), knotIndex('home'));
        glassLight.value = home;
        const portrait = Math.max(home, 1 - THREE.MathUtils.smoothstep(f.k, 0, 1.8));
        const conducting =
          THREE.MathUtils.smoothstep(f.k, knotIndex('dawn') - 0.35, knotIndex('dawn')) *
          (1 - THREE.MathUtils.smoothstep(f.k, knotIndex('dawn'), knotIndex('dawn') + 0.22));
        // Reuse the conductor's light, keeping the number of lights constant.
        const approach = 1 - THREE.MathUtils.smoothstep(f.k, knotIndex('lift'), knotIndex('door'));
        const crossingLight = crossing(f.k);
        edgeLight.value = crossingLight;
        silver.value = THREE.MathUtils.smoothstep(
          f.k,
          knotIndex('lift') - 0.08,
          knotIndex('lift') + 0.09,
        );
        baton.intensity = 0;
        if (approach > 0) {
          baton.color.set(0xff984c);
          baton.position.copy(eclipse);
          baton.position.y -= 1.6;
          baton.distance = 18;
          baton.intensity = approach * (1 - crossingLight) * 76;
        }
        if (naveLight(f.k) > 0) {
          const second = THREE.MathUtils.smoothstep(
            f.k,
            knotIndex('nave') + 0.35,
            knotIndex('nave2') - 0.2,
          );
          baton.position.set(-5.6, 10.6, -74.5 - 6 * second);
          baton.color.set(0xffcb91).lerp(moonBlue, second);
          baton.distance = 10;
          baton.intensity = 32 * naveLight(f.k);
        }
        if (conducting > 0) {
          baton.color.copy(gold);
          baton.distance = 1.35;
          hand ??= scene.getObjectByName('mixamorigRightHand');
          if (hand) {
            hand.getWorldPosition(baton.position);
            baton.position.y += 0.16;
            baton.intensity = conducting * (reduced ? 0.36 : 0.36 + 0.16 * Math.sin(f.time * 3.1));
          }
        }
        const ad =
          THREE.MathUtils.smoothstep(f.k, knotIndex('cloud') - 0.2, knotIndex('cloud') + 0.06) *
          (1 - THREE.MathUtils.smoothstep(f.k, knotIndex('cloud') + 0.55, knotIndex('click'))) *
          (reduced ? 1 : 0.9 + 0.1 * Math.sin(f.time * 28));
        signal.value.set(
          ad,
          f.flash +
            f.colour * (1 - THREE.MathUtils.smoothstep(f.k, knotIndex('runs'), knotIndex('burst'))),
          f.lampOut + 0.6 * f.half + 0.8 * (1 - THREE.MathUtils.smoothstep(f.k, 0, 1)),
        );
        if (ad > 0) {
          hand ??= scene.getObjectByName('mixamorigRightHand');
          if (hand) {
            hand.getWorldPosition(baton.position);
            baton.position.lerp(f.lampPos, 0.26);
            baton.distance = 0.85;
            baton.color.set(0xe0eeff);
            baton.intensity = 0.115 * ad;
          }
        }
        const day = daylight(f.k);
        const sunrise = THREE.MathUtils.smoothstep(m.dawn, 0.52, 1);
        const nave = naveLight(f.k);
        // The aimed helmet spot now reaches the truss directly.
        const fill =
          1 -
          0.5 *
            THREE.MathUtils.smoothstep(f.k, knotIndex('bay'), knotIndex('shore')) *
            (1 - THREE.MathUtils.smoothstep(f.k, knotIndex('shore'), knotIndex('roof')));
        const veil = 1 - 0.52 * m.clouds;
        rim.position.set(-5, 2 + sunrise * 2, -3).add(f.body);
        moon.position.set(3, 4, 1 + portrait * 2.5).add(f.body);
        bounce.position.set(0, -4, 1.5).add(f.body);
        rim.color.setRGB(1, 0.19 + 0.25 * sunrise, 0.068 + 0.11 * sunrise);
        // The slit in the cloud is the only warm source until the line runs.
        bandAt(f.k, band);
        const slit = 1 - THREE.MathUtils.smoothstep(Math.abs(f.k - knotIndex('cloud')), 0.12, 0.87);
        const dusk = THREE.MathUtils.smoothstep(f.k, knotIndex('lift'), knotIndex('door'));
        rim.color.lerp(band, dusk).lerp(gold, home);
        rim.color.lerp(moonBlue, crossingLight * silver.value);
        rim.color.lerp(
          gold,
          nave *
            (1 - THREE.MathUtils.smoothstep(f.k, knotIndex('nave'), knotIndex('nave2'))) *
            0.62,
        );
        rim.position.x += 3 * slit;
        rim.intensity = fill * (5.2 + sunrise * 5 - 6.1 * home) * veil + 4 * slit;
        moon.color.setRGB(0.32 + 0.29 * portrait, 0.68 + 0.19 * portrait, 1);
        moon.intensity =
          (1 - 0.66 * slit) *
          fill *
          (1.72 + 0.9 * nave - 0.15 * portrait) *
          veil *
          (1 - 0.34 * sunrise);
        moon.color.lerp(gold, 0.73 * home);
        moon.intensity += home * 0.72;
        bounce.intensity = 0.46 * m.water + 0.74 * nave;
        sky.intensity = fill * (0.63 * nave + 0.68 * veil + 0.26 * sunrise);
        if (f.k >= knotIndex('bay') && f.k < knotIndex('roof')) {
          const source = brightestExit();
          const active =
            source.power.value *
            THREE.MathUtils.smoothstep(f.k, knotIndex('bay'), knotIndex('bay') + 0.25) *
            (1 - THREE.MathUtils.smoothstep(f.k, knotIndex('shore'), knotIndex('roof')));
          baton.color.copy(source.color);
          baton.position.copy(source.position);
          baton.distance = 15;
          baton.intensity = active * 48;
          backlight.subVectors(source.position, f.body).normalize().multiplyScalar(5).add(f.body);
          rim.position.lerp(backlight, active * 0.82);
          rim.color.lerp(source.color, active);
          rim.intensity *= 1 - 0.43 * active;
          if (!reduced && active > 0.02)
            f.lens.add({ amount: active * 0.065, chroma: active * 0.025, radius: 0.8 });
        }
        rim.color.lerp(gold, day);
        sky.intensity += day * 0.72;
        moon.intensity += day * 0.46;
        // The first job's dusk: the low sun on the far shore warms him and the bridge from ahead
        // and to the left, a cold sky fills the rest (image/sky.ts, bridgeSun).
        const bridge =
          THREE.MathUtils.smoothstep(f.k, knotIndex('test') + 0.3, knotIndex('descend')) *
          (1 - THREE.MathUtils.smoothstep(f.k, knotIndex('rebuildOut'), knotIndex('thread') + 0.3));
        if (bridge > 0) {
          rim.color.lerp(sunset, bridge);
          rim.position.lerp(duskRim.set(-1.1, 0.4, -5).add(f.body), bridge);
          rim.intensity += (3.6 - rim.intensity) * bridge;
          moon.color.lerp(duskSky, bridge);
          moon.intensity += (0.95 - moon.intensity) * bridge;
          sky.intensity += (0.55 - sky.intensity) * bridge;
          bounce.intensity += (0.35 - bounce.intensity) * bridge;
        }
        const dim = (1 - 0.5 * f.half) * (1 - 0.94 * f.lampOut);
        for (const light of [rim, moon, bounce, sky]) light.intensity *= dim;
        if (crossingLight > 0) {
          sky.intensity *= 1 - 0.82 * crossingLight;
          bounce.intensity *= 1 - 0.94 * crossingLight;
          moon.intensity *= 1 - 0.92 * crossingLight;
          backlight
            .copy(f.body)
            .addScaledVector(f.camera.position, -1)
            .normalize()
            .multiplyScalar(5)
            .add(f.body);
          backlight.y += 2.25;
          backlight.x -= 1.35;
          rim.position.lerp(backlight, crossingLight);
          rim.intensity += crossingLight * 8;
        }
      },
    };
  },
};
