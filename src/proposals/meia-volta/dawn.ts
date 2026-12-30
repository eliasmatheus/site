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
import { neon } from './door';
import { air, atmosphere } from './weather';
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
    ...air,
    ...neon,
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
${atmosphere}
uniform vec3 uAxis,uSide,uLeft,uRight;
uniform float uHalf;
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

  // Unwrap around the sun so the clouds keep their bearing on either aspect ratio.
  float bearing = atan(hz.x * uSun.z - hz.y * uSun.x, dot(hz, uSun.xz));
  float lon = 0.49 + bearing * 0.62 * uSpan;
  float lat = asin(up);
  vec2 uv = vec2(lon + uTime * uWind * 0.00048, 0.015 + lat * 1.24);
  if (uRain > 0.0) {
    uv.y += up * (0.23 + 0.59*uRain);
    uv.x += uTime * 0.0017 * uWind;
  }
  vec3 bank = texture2D(uClouds, uv).rgb;
  float veil = texture2D(uClouds, vec2(lon * 0.54 + 0.33 - uTime * uWind * 0.00019, 0.055 + lat * 0.51)).g;
  float near = exp(-a * a * 6.0);
  float wide = exp(-a * a * 1.3);
  vec3 high = mix(vec3(0.025, 0.064, 0.13), vec3(0.13, 0.19, 0.29), wide);
  vec3 mid = mix(vec3(0.26, 0.15, 0.18), vec3(0.66, 0.32, 0.24), wide);
  vec3 low = mix(vec3(0.69, 0.28, 0.14), vec3(1.6, 0.66, 0.23), near);
  vec3 col = mix(low, mid, smoothstep(0.0, 0.19, up));
  col = mix(col, high, smoothstep(0.09, 0.38, up));
  float ridge = sqrt(bank.g);
  float mass = smoothstep(0.04, 0.3, ridge) * smoothstep(0.006, 0.095, up);
  vec3 cloud = mix(vec3(0.054, 0.058, 0.11), vec3(0.34, 0.145, 0.1), near);
  cloud += vec3(1.52, 0.69, 0.32) * smoothstep(0.19, 0.69, ridge);
  vec3 gradient = mix(uHorizon, uZenith, smoothstep(0.0, 0.36, up));
  if (uDay) {
    gradient = mix(uHorizon, uZenith, pow(smoothstep(0.0, 0.39, up), 0.41));
    gradient += vec3(0.12,0.16,0.18) * near * exp(-up*8.0);
  }
  col = mix(col, gradient, uBlend);
  vec3 silver = uZenith * 0.54 + uTint * uLight * (0.11 + 0.83 * smoothstep(0.12, 0.63, ridge));
  if (uDay) {
    silver = mix(vec3(0.074,0.154,0.27),vec3(1.4,1.32,1.17),smoothstep(0.22,0.58,ridge));
    mass = smoothstep(0.14,0.35,ridge) * smoothstep(0.018,0.16,up);
  }
  cloud = mix(cloud, silver, uBlend);
  mass = mix(mass, smoothstep(0.0, 0.15, up), 0.64 * uRain);
  col = mix(col, cloud, mass * uCoverage);
  col += (1.0-uBlend) * vec3(0.51, 0.25, 0.17) * (sqrt(veil) - 0.2) * smoothstep(0.01, 0.15, up);
  vec3 slate = mix(vec3(0.115, 0.085, 0.085), vec3(0.042, 0.054, 0.078), smoothstep(0.02, 0.3, up));
  col = mix(col, slate, smoothstep(0.53, 1.18, edge));

  // The sun, a quarter of it still under the sea, and a halo that ends four of it away.
  float r = length(d - normalize(uSun + vec3(0.0, uSize * 0.5 + uElevation, 0.0)));
  float halo = max(0.0, 1.0 - r / (uSize * 9.0));
  col = mix(col, uTint * 1.6, 0.42 * halo * halo * uDisc * uLight * (1.0-step(0.1,uRain)));
  // The film's bloom takes only the disc: the glow stays under its threshold, or it shows an edge.
  float lum = dot(col, vec3(0.21, 0.72, 0.07));
  col *= min(1.0, (0.68 + 0.14 * (1.0 - exp(-max(lum - 0.68, 0.0) / 0.14))) / max(lum, 1e-3));
  float disc = 1.0 - smoothstep(uSize * 0.95, uSize * 1.05, r);
  col = mix(col, mix(vec3(5.0, 4.1, 2.5), uTint * 4.0, uBlend), disc * uDisc * (1.0-step(0.1,uRain)) * smoothstep(-0.0005, 0.0008, e));
  // Below the horizon only the haze shows, and only where the sea has not reached.
  if (uRain > 0.0) {
    float curtain = sqrt(texture2D(uClouds, vec2(lon*1.7 + uTime*0.003,0.08+up*0.19)).g);
    float fog = exp(-up * (16.0-7.0*uRain));
    col = mix(col, uHorizon * (0.78+curtain*0.56), fog);
    col += uTint * lightning(hz,uSun.xz) * (0.09 + ridge*0.78) * uDisc;
  }
  // Scatter into the cloud bank above each end, including in the water's baked sky.
  vec2 delta = vec2(dot(d-uAxis,uSide), up-0.13/uSpan) * uSpan;
  float spread = exp(-dot(delta, delta)*15.) * smoothstep(0.78,0.96,dot(d,uAxis));
  vec3 tint = mix(uLeft,uRight,smoothstep(-0.125,0.125,delta.x));
  col = mix(col, col * (0.46 + 0.54*tint), spread);
  col += tint * spread * (0.017 + 0.34 * ridge + 0.04 * sqrt(veil));
  gl_FragColor = vec4(col, day);
  #include <colorspace_fragment>
}`,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = -2;
  return { mesh, uniforms, ready };
}
