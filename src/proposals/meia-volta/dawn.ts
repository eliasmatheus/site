/**
 * Half turn, the sky. There is one sky, fixed in the world: the trip's own night (image/sky.ts,
 * held at frame 07) all the way round, and this dawn painted over it on the side of the sun. The
 * day turns to night because the camera turns; only its last glow, behind him by then, is put out
 * before frame 07, so that frame is the trip's own.
 *
 * The dawn is earlier than the one of the trip's last frame: peach and gold low on the horizon,
 * grey above, the sun not yet clear of the sea. Its cloud is the night's own cloud (the same
 * storm.webp at the same place), so a bank that starts lit from below ends silver on the other
 * side.
 */
import * as THREE from 'three';
import panorama from '../unified/image/storm.webp?url';
import { azimuth } from './path';

export interface Dawn {
  mesh: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  uniforms: {
    uDisc: { value: number };
    /** Radius of the sun (radians): it keeps its size on the screen as the lens changes. */
    uSize: { value: number };
    /** How quickly the day gives way round the horizon: more on a narrow screen. */
    uSpan: { value: number };
    /** The last of the dawn, 1 to 0: it goes out just before frame 07. */
    uKeep: { value: number };
    uTime: { value: number };
    uClouds: { value: THREE.Texture };
    uSun: { value: THREE.Vector3 };
  };
  ready: Promise<unknown>;
}

/** Where the sun is, on the horizon; app.ts turns it to the way the screen's shape asks for. */
export const SUN_DIR = new THREE.Vector3(-1, 0, 0);
export const placeSun = (az: number): void => {
  azimuth(az, SUN_DIR);
};

export function createDawn(): Dawn {
  const loader = new THREE.TextureLoader();
  let done: (v: unknown) => void = () => undefined;
  const ready = new Promise((r) => (done = r));
  const clouds = loader.load(panorama, done, undefined, done);
  clouds.colorSpace = THREE.SRGBColorSpace;
  clouds.wrapS = THREE.MirroredRepeatWrapping;
  const uniforms = {
    uDisc: { value: 1 },
    uSize: { value: 0.0095 },
    uSpan: { value: 1 },
    uKeep: { value: 1 },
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
uniform float uDisc, uTime, uSize, uSpan, uKeep;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float e = d.y;
  vec2 hz = normalize(d.xz + 1e-5);
  // How far round from the sun, 0 to pi; the night comes down from above as it comes round.
  float a = acos(clamp(dot(hz, normalize(uSun.xz)), -1.0, 1.0)) * uSpan;
  float up = max(e, 0.0);
  float edge = a + 0.75 * up * smoothstep(0.2, 0.85, a);
  float day = 1.0 - smoothstep(0.78, 1.42, edge);
  day *= uKeep;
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

  float near = exp(-a * a * 5.0);
  float wide = exp(-a * a * 0.8);
  vec3 high = mix(vec3(0.06, 0.066, 0.09), vec3(0.25, 0.215, 0.225), wide);
  vec3 mid = mix(vec3(0.34, 0.215, 0.19), vec3(0.66, 0.4, 0.29), wide);
  vec3 low = mix(vec3(0.94, 0.42, 0.21), vec3(1.5, 0.69, 0.32), near);
  vec3 haze = mix(vec3(0.8, 0.345, 0.185), vec3(0.98, 0.42, 0.24), near);
  vec3 col = mix(low, mid, smoothstep(0.06, 0.24, up));
  col = mix(col, high, smoothstep(0.16, 0.5, up));
  col = mix(haze, col, smoothstep(-0.004, 0.06, up));

  // Between the two, dusk: the gold goes grey, then slate, before the night's own cloud shows.
  vec3 slate = mix(vec3(0.115, 0.085, 0.085), vec3(0.042, 0.054, 0.078), smoothstep(0.02, 0.3, up));
  col = mix(col, slate, smoothstep(0.56, 1.02, edge));

  // Lit from under, towards the sun; a shade colder and darker away from it.
  vec3 under = mix(vec3(0.2, 0.14, 0.13), vec3(0.95, 0.56, 0.32), near);
  col += (veil - 0.42) * under * 0.24 * smoothstep(0.02, 0.14, up) * (1.0 - smoothstep(0.14, 0.4, up));
  float ridge = dot(bank, vec3(0.21, 0.72, 0.07));
  col *= 1.0 - 0.3 * smoothstep(0.5, 1.0, a) * (1.0 - smoothstep(0.0, 0.16, ridge));

  // The sun, a quarter of it still under the sea, and a halo that ends four of it away.
  float r = length(d - normalize(uSun + vec3(0.0, uSize * 0.5, 0.0)));
  float halo = max(0.0, 1.0 - r / (uSize * 9.0));
  col = mix(col, vec3(1.6, 0.62, 0.18), 0.42 * halo * halo * uDisc);
  // The film's bloom takes only the disc: the glow stays under its threshold, or it shows an edge.
  float lum = dot(col, vec3(0.21, 0.72, 0.07));
  col *= min(1.0, (0.68 + 0.14 * (1.0 - exp(-max(lum - 0.68, 0.0) / 0.14))) / max(lum, 1e-3));
  float disc = 1.0 - smoothstep(uSize * 0.95, uSize * 1.05, r);
  col = mix(col, vec3(5.0, 4.1, 2.5), disc * uDisc * smoothstep(-0.0005, 0.0008, e));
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
