/**
 * How the astronaut is lit and dressed: a coral rim on the shoulder, a silver moon from the side,
 * a blue bounce from the water below, and the visor that reflects the storm and the two
 * parentheses.
 *
 * Owner: Astra (the image). The rig and the visor are Astra's round-2 values; the rig now follows
 * him along the whole trip.
 */
import * as THREE from 'three';
import type { StageModule } from '../core/stage';

/** Dress the suit's materials once the model has loaded (called by core/astronaut.ts). */
export function dressSuit(model: THREE.Object3D): void {
  model.traverse((m) => {
    if (!(m instanceof THREE.Mesh)) return;
    const mat = m.material as THREE.MeshStandardMaterial;
    if (!mat.name.includes('Visor')) return;
    mat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        /* glsl */ `
vec3 rn = reflect(-normalize(vViewPosition), normal);
float rim = pow(1.0 - max(0.0, dot(normalize(vViewPosition), normal)), 3.0);
float line = exp(-abs(rn.y + 0.24) * 13.0);
float arc = abs(length(rn.xy - vec2(-0.34, 0.08)) - 0.26);
outgoingLight = vec3(0.004, 0.008, 0.018) + vec3(0.04, 0.12, 0.21) * smoothstep(0.05, 0.9, rn.y)
  + vec3(0.34, 0.12, 0.04) * line + vec3(0.3, 0.6, 1.0) * rim
  + vec3(1.0, 0.31, 0.07) * exp(-arc * 57.0) * smoothstep(0.07, 0.2, abs(rn.x + 0.34));
#include <opaque_fragment>`,
      );
    };
  });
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
    group.add(target, rim, moon, bounce, sky);
    return {
      group,
      update(f) {
        target.position.copy(f.body);
        rim.position.copy(f.body).add(new THREE.Vector3(-5, 2, -3));
        moon.position.copy(f.body).add(new THREE.Vector3(3, 4, 1));
        bounce.position.copy(f.body).add(new THREE.Vector3(0, -4, 1.5));
        // Inside the cloud the night closes in; at dawn the warm side wins.
        const veil = 1 - 0.6 * f.mood.clouds;
        rim.intensity = (5 + 3 * f.mood.dawn) * veil;
        moon.intensity = 1.8 * veil * (1 - 0.4 * f.mood.dawn);
        bounce.intensity = 0.7 * f.mood.water;
        sky.intensity = 0.64 * veil;
      },
    };
  },
};
