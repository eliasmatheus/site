/**
 * Half turn, the sky. There is one sky, and it never changes: the trip's own night (image/sky.ts,
 * held at frame 07) all the way round, and this dawn painted over it on the side of the sun, fixed
 * in the world. Nothing fades in time. The day turns to night only because the camera turns.
 *
 * The dawn is colder and earlier than the one of the trip's last frame: the sun is still half
 * under the horizon. Its cloud is the night's own cloud (the same storm.webp at the same place),
 * so a bank that starts lit from below ends silver on the other side.
 */
import * as THREE from 'three';
import panorama from '../unified/image/storm.webp?url';
import { SUN_AZ, azimuth } from './path';

export interface Dawn {
  mesh: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  uniforms: {
    uDisc: { value: number };
    uTime: { value: number };
    uClouds: { value: THREE.Texture };
    uSun: { value: THREE.Vector3 };
  };
  ready: Promise<unknown>;
}

export const SUN_DIR = azimuth(SUN_AZ).setY(0.006).normalize();

export function createDawn(): Dawn {
  const loader = new THREE.TextureLoader();
  let done: (v: unknown) => void = () => undefined;
  const ready = new Promise((r) => (done = r));
  const clouds = loader.load(panorama, done, undefined, done);
  clouds.colorSpace = THREE.SRGBColorSpace;
  clouds.wrapS = THREE.MirroredRepeatWrapping;
  const uniforms = {
    uDisc: { value: 1 },
    uTime: { value: 0 },
    uClouds: { value: clouds },
    uSun: { value: SUN_DIR },
  };
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(900, 48, 24),
    new THREE.ShaderMaterial({
      uniforms,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      fog: false,
      vertexShader: /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0);
  gl_Position = p.xyww;
}`,
      fragmentShader: /* glsl */ `
uniform sampler2D uClouds;
uniform vec3 uSun;
uniform float uDisc, uTime;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float e = d.y;
  vec2 hz = normalize(d.xz + 1e-5);
  // How far round from the sun, 0 to pi; the night comes down from above as it comes round.
  float a = acos(clamp(dot(hz, normalize(uSun.xz)), -1.0, 1.0));
  float up = max(e, 0.0);
  float edge = a + 0.42 * up * smoothstep(0.1, 0.7, a);
  float day = 1.0 - smoothstep(0.44, 1.16, edge);
  if (day < 0.002) discard;

  // The night's cloud, read at the same place on the dome (image/sky.ts).
  float az = atan(hz.x, -hz.y);
  float lon = (az + 0.46) * (3.0 / 3.14159265) + 0.5;
  float lat = asin(up);
  vec3 bank = texture2D(uClouds, vec2(lon, 0.05 + lat * 1.75)).rgb;
  // High veils: the same cloud drawn out along the horizon.
  float v1 = texture2D(uClouds, vec2(lon * 0.31 + 0.12, 0.1 + lat * 0.62)).g;
  float v2 = texture2D(uClouds, vec2(lon * 0.17 + 0.71, 0.06 + lat * 1.1)).g;
  float veil = smoothstep(0.02, 0.34, v1) * 0.6 + smoothstep(0.03, 0.4, v2) * 0.55;

  float near = exp(-a * a * 1.5);
  float wide = exp(-a * a * 0.8);
  vec3 high = mix(vec3(0.045, 0.066, 0.125), vec3(0.115, 0.122, 0.21), wide);
  vec3 mid = mix(vec3(0.11, 0.115, 0.19), vec3(0.5, 0.345, 0.44), wide);
  vec3 low = mix(vec3(0.5, 0.225, 0.165), vec3(1.05, 0.5, 0.38), near);
  vec3 haze = mix(vec3(0.27, 0.13, 0.12), vec3(0.68, 0.345, 0.32), near);
  vec3 col = mix(low, mid, smoothstep(0.03, 0.2, up));
  col = mix(col, high, smoothstep(0.14, 0.62, up));
  col = mix(haze, col, smoothstep(-0.004, 0.05, up));

  // Lit from under, towards the sun; a shade colder and darker away from it.
  vec3 under = mix(vec3(0.16, 0.13, 0.18), vec3(0.95, 0.5, 0.36), near);
  col += (veil - 0.42) * under * 0.34 * smoothstep(0.02, 0.14, up) * (1.0 - smoothstep(0.14, 0.36, up));
  float ridge = dot(bank, vec3(0.21, 0.72, 0.07));
  col *= 1.0 - 0.3 * smoothstep(0.35, 0.95, a) * (1.0 - smoothstep(0.0, 0.16, ridge));

  float r = length(d - uSun);
  col += vec3(1.0, 0.47, 0.22) * (0.5 * exp(-r * 5.0) + 0.75 * exp(-r * 19.0));
  // The film's bloom takes only the disc: the glow stays under its threshold, or it shows an edge.
  float lum = dot(col, vec3(0.21, 0.72, 0.07));
  col *= min(1.0, (0.62 + 0.16 * (1.0 - exp(-max(lum - 0.62, 0.0) / 0.16))) / max(lum, 1e-3));
  float disc = 1.0 - smoothstep(0.0168, 0.0186, r);
  col = mix(col, vec3(3.3, 1.75, 0.68), disc * uDisc * smoothstep(-0.0005, 0.0008, e));
  // Below the horizon only the haze shows, and only where the sea has not reached.
  gl_FragColor = vec4(col, day);
  #include <colorspace_fragment>
}`,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = -2;
  return { mesh, uniforms, ready };
}
