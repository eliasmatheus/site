/**
 * Half turn, the last of the dawn on the rock: the trip's own rock (stages/church-rock.ts), with
 * one warm light from the sun's side added to this scene's copy of its material. At frame 07 the
 * light is out and the rock is the trip's, to the pixel.
 */
import * as THREE from 'three';
import { SUN_DIR } from './dawn';

export function warmRock(church: THREE.Object3D): { value: number } {
  const amount = { value: 0 };
  church.traverse((x) => {
    const m = (x as Partial<THREE.Mesh>).material;
    if (!(m instanceof THREE.ShaderMaterial) || !m.uniforms['uTrace'] || !m.uniforms['uOpacity'])
      return;
    const fog = '  float fog = length(cameraPosition - vWorld) * uFogDensity;';
    if (!m.fragmentShader.includes(fog)) return;
    m.uniforms['uWarm'] = amount;
    m.uniforms['uSunSide'] = { value: SUN_DIR };
    m.fragmentShader = m.fragmentShader
      .replace('void main() {', 'uniform float uWarm;\nuniform vec3 uSunSide;\nvoid main() {')
      .replace(
        fog,
        /* glsl */ `
  if (uWarm > 0.0) {
    // The big facets, from the real shape, take the light; the grain breaks it.
    vec3 face = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
    face *= face.y < 0.0 ? -1.0 : 1.0;
    float side = max(0.0, dot(face, normalize(vec3(uSunSide.x, 0.22, uSunSide.z))));
    float foot = smoothstep(0.0, 0.12, vWorld.y);
    col += vec3(0.58, 0.246, 0.098) * uWarm * (0.1 + 1.5 * side) * (0.25 + 1.1 * h) * (0.35 + 0.65 * foot);
  }
${fog}`,
      );
    m.needsUpdate = true;
  });
  return amount;
}
