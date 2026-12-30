/**
 * Half turn, the sea: a calm mirror with a long ripple. Each pixel takes its slope from the tile
 * (waves.ts), at three sizes, each drifting both ways across the other, and reflects two things:
 * the sky, read from the baked dome in the very direction the slope sends the eye, and whatever
 * stands over the water (the door, him, the church), from a second drawing seen from below.
 *
 * The slope a pixel is too big to draw becomes roughness: it blurs the sky it reads, stretches the
 * reflections down towards the viewer and widens the sun's column.
 */
import * as THREE from 'three';
import { neon } from './door';
import { air, atmosphere } from './weather';
import { SUN_DIR } from './dawn';
import { waveTile, type Ripples } from './waves';

/** What no mirror sees, this one or the trip's: this water itself. */
export const NO_MIRROR = 1;
/** What only the mirror has: plain shapes that tell it how far a thing drawn in light stands. */
export const ONLY_MIRROR = 2;

/** [tile in metres, turn in degrees, drift in m/s, slope] */
const LAYERS: readonly (readonly [number, number, number, number])[] = [
  [74, 10, 1.9, 0.013],
  [31, -24, 1.15, 0.019],
  [11.3, 30, 0.62, 0.025],
  [4.1, -6, 0.36, 0.024],
  [1.55, 21, 0.2, 0.024],
];
const g = (n: number): string => n.toFixed(5);

export interface Sea {
  mesh: THREE.Mesh;
  /** Draws what stands over the water, from below. Call before the frame. */
  reflect(scene: THREE.Scene, camera: THREE.PerspectiveCamera): void;
  update(o: {
    time: number;
    camera: THREE.PerspectiveCamera;
    night: number;
    keep: number;
    /** How much of this water there is, 1 to 0, over the trip's own (image/water.ts). */
    here: number;
  }): void;
  setSize(w: number, h: number): void;
}

export function createSea(
  renderer: THREE.WebGLRenderer,
  o: {
    /** The sky with the dawn in it, and the night alone. */
    sky: THREE.CubeTexture;
    dark: THREE.CubeTexture;
    ripples: Ripples | null;
    mobile: boolean;
    door: THREE.Vector3;
    body: THREE.Vector3;
  },
): Sea {
  const { mobile, ripples } = o;
  const tile = waveTile(256);
  tile.anisotropy = Math.min(mobile ? 4 : 12, renderer.capabilities.getMaxAnisotropy());
  const layers = mobile ? LAYERS.slice(0, 4) : LAYERS;

  const target = new THREE.WebGLRenderTarget(2, 2, {
    type: THREE.HalfFloatType,
    samples: mobile ? 2 : 4,
  });
  target.depthTexture = new THREE.DepthTexture(2, 2);
  const uniforms = {
    ...air,
    ...neon,
    uTile: { value: tile },
    uSky: { value: o.sky },
    uDark: { value: o.dark },
    uKeep: { value: 1 },
    uMirror: { value: target.texture },
    uMirrorDepth: { value: target.depthTexture },
    uViewProj: { value: new THREE.Matrix4() },
    uNearFar: { value: new THREE.Vector2() },
    uForward: { value: new THREE.Vector3() },
    uTime: { value: 0 },
    uSun: { value: SUN_DIR },
    uRipples: { value: ripples?.texture ?? null },
    uPool: { value: ripples?.place ?? new THREE.Vector3(0, 0, 1) },
    uDoor: { value: o.door },
    uBody: { value: o.body },
    uNight: { value: 0 },
    uHere: { value: 1 },
  };
  const sample = layers
    .map(([size, deg, drift, slope]) => {
      const r = (deg * Math.PI) / 180;
      const c = Math.cos(r);
      const s = Math.sin(r);
      // Two sheets of the same tile, one a little larger and turned, sliding past each other.
      return `
  add(p.xz, vec2(${g(c)}, ${g(s)}), ${g(1 / size)}, ${g(drift / size)}, ${g(slope)}, 0.0, slope, lost);
  add(p.xz, vec2(${g(Math.cos(r + 0.62))}, ${g(Math.sin(r + 0.62))}), ${g(1 / (size * 1.37))}, ${g((drift * 1.17) / (size * 1.37))}, ${g(slope * 0.9)}, 0.37, slope, lost);`;
    })
    .join('');

  const material = new THREE.ShaderMaterial({
    uniforms,
    // It gives way to the trip's own water: drawn over it, thinner and thinner.
    transparent: true,
    defines: ripples ? { RIPPLES: '' } : {},
    vertexShader: /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
    fragmentShader: /* glsl */ `
${atmosphere}
uniform vec3 uAxis,uSide,uLeft,uRight;
uniform float uHalf;
uniform sampler2D uTile, uMirror, uMirrorDepth, uRipples;
uniform samplerCube uSky, uDark;
uniform mat4 uViewProj;
uniform vec2 uNearFar;
uniform vec3 uSun, uPool, uDoor, uBody, uForward;
uniform float uTime, uNight, uKeep, uHere;
varying vec3 vWorld;

void add(vec2 p, vec2 dir, float scale, float drift, float amount, float shift, inout vec2 slope, inout float lost) {
  // The tile's own +x turned to the way this sheet runs.
  vec2 q = vec2(dot(p, dir), dot(p, vec2(-dir.y, dir.x))) * scale;
  if (uRain > 0.0) q -= uTime * drift * vec2(dot(dir,rainDrift()),dot(vec2(-dir.y,dir.x),rainDrift()));
  q.x -= uTime * drift * mix(1.0, uWind, uKeep);
  vec3 t = texture2D(uTile, q + shift).xyz;
  slope += amount * vec2(t.x * dir.x - t.y * dir.y, t.x * dir.y + t.y * dir.x);
  lost += amount * amount * max(0.0, t.z - dot(t.xy, t.xy));
}

/** The sky, as much of the dawn in it as there is left. */
vec3 skyAt(vec3 d, float lod) {
  vec3 lit = textureLod(uSky, d, lod).rgb;
  return uKeep > 0.999 ? lit : mix(textureLod(uDark, d, lod).rgb, lit, uKeep);
}
/** Where on the mirror's picture the ray r from p lands after len metres. */
vec2 onMirror(vec3 p, vec3 r, float len) {
  vec4 c = uViewProj * vec4(p + r * len, 1.0);
  return c.xy / c.w * 0.5 + 0.5;
}
/** How far from the water, along the ray, the thing in the mirror stands. */
float standing(vec2 uv, float dist, float along) {
  float z = texture2D(uMirrorDepth, uv).r * 2.0 - 1.0;
  float d = 2.0 * uNearFar.x * uNearFar.y / (uNearFar.y + uNearFar.x - z * (uNearFar.y - uNearFar.x));
  return max(0.0, d / along - dist);
}

void main() {
  vec3 p = vWorld;
  vec3 toCam = cameraPosition - p;
  float dist = length(toCam);
  vec3 v = toCam / dist;
  vec2 toward = normalize(v.xz + 1e-5);

  vec2 slope = vec2(0.0);
  float lost = 0.0;
${sample}
  // Calm lanes: the wind touches the water in long patches.
  float lane = texture2D(uTile, p.xz / 340.0 + uTime * 0.0012).x;
  float wind = (0.8 + 0.34 * lane) * mix(1.0, uWind, uKeep);
  slope *= wind;
  lost *= wind * wind;
#ifdef RIPPLES
  vec2 pool = (p.xz - uPool.xy) / uPool.z + 0.5;
  if (pool.x > 0.0 && pool.x < 1.0 && pool.y > 0.0 && pool.y < 1.0)
    slope += clamp(texture2D(uRipples, pool).ba, -0.35, 0.35);
#endif
  // The sloping front of a ring refracts both the sky and the mirror.
  float crown = 0.0;
  if (uWet > 0.0 && dist < 20.0) {
    vec2 grid = p.xz / pitch;
    vec3 seed = impactSeed(floor(grid));
    vec3 drop = impact(seed, uTime - 40.0, 1.0);
    vec2 radial = (fract(grid) - drop.xy) * pitch;
    float radius = length(radial);
    float age = drop.z;
    float wave = (radius - age * 0.31) * 86.0;
    float envelope = uWet * (1.0-smoothstep(6.0,20.0,dist)) * (1.0-smoothstep(0.08,0.53,age));
    float ring = envelope * exp(-0.16*wave*wave);
    slope += radial / max(0.001,radius) * (0.16 * sin(wave) * ring);
    crown = ring * (0.5+0.5*cos(wave));
  }
  // Looked at from above, a slope throws the picture further: ease it, so lines stay lines.
  slope *= 1.0 - 0.5 * smoothstep(0.1, 0.42, v.y);
  float sigma = sqrt(lost * 0.5 + 1e-6);

  // At a grazing look the faces turned to the eye hide the ones turned away.
  float seen = min(sigma, lost / (v.y + sigma + 1e-4));
  vec2 s = slope - toward * seen;
  vec3 n = normalize(vec3(-s.x, 1.0, -s.y));
  vec3 r = reflect(-v, n);
  r.y = abs(r.y) + 0.002;
  r = normalize(r);

  // The sky, from the dome itself, blurred by the slope that was lost.
  float lod = clamp(log2(1.0 + sigma * 190.0) - 0.6, 0.0, 5.5);
  // The small water near the eye, in broken patches: it draws light and shade a few pixels apart
  // and frays what is mirrored there. Further off its own mipmaps smooth it away.
  vec2 near = mat2(0.93, 0.37, -0.37, 0.93) * p.xz;
  vec2 small = texture2D(uTile, near * vec2(1.35, 1.0) + vec2(uTime * 0.05, uTime * 0.03)).xy
    + texture2D(uTile, near.yx * vec2(-0.62, 0.8) + vec2(uTime * 0.035, 0.4)).yx;
  small *= smoothstep(0.03, 0.14, v.y) * (0.75 + 0.5 * clamp(slope.x * 14.0 + lane, -1.0, 1.0));

  vec3 sky = skyAt(normalize(r + vec3(small.x, 0.0, small.y) * 0.03), lod);

  // What stands over the water: nearer things break less, so a jamb leaves the water whole and
  // frays on the way down.
  vec3 flat_ = vec3(-v.x, v.y, -v.z);
  vec2 uv0 = onMirror(p, flat_, 1.0);
  float along = max(0.2, dot(flat_, uForward));
  float len = min(standing(uv0, dist, along), standing(onMirror(p, r, 7.0), dist, along));
  // At a silhouette the depth tap can miss both boots and hit the far plane.
  // Bound the wave displacement by the range to the moving suit in that cone.
  vec2 delta = uBody.xz - cameraPosition.xz;
  float lateral = abs(dot(delta, vec2(toward.y, -toward.x)));
  float cone = (1.0 - smoothstep(0.75, 1.7, lateral)) * step(0.0, -dot(delta, toward));
  float range = max(0.0, length(delta) / max(length(v.xz), 0.1) - dist);
  len = min(len, mix(46.0, 0.54 * range, cone));
  vec4 thing = vec4(0.0);
  vec3 rt = normalize(r + vec3(small.x, 0.0, small.y) * 0.012 * smoothstep(0.08, 0.24, v.y));
  float spread = 0.6 * sigma + 0.004;
  float total = 0.0;
  for (int i = 0; i < TAPS; i++) {
    float k = float(i) / float(TAPS - 1) * 2.0 - 1.0;
    vec3 rr = normalize(rt + vec3(0.0, k * spread * 1.7, 0.0));
    vec2 uv = onMirror(p, rr, len);
    // Off the picture: its own edge, never a hard cut.
    uv = clamp(uv, vec2(0.002), vec2(0.998));
    float w = 1.0 - 0.6 * k * k;
    vec4 c = texture2D(uMirror, uv);
    thing += vec4(min(c.rgb, vec3(6.0)), min(c.a, 1.0)) * w;
    total += w;
  }
  thing /= total;
  // Behind the sill, a steep facet cannot reflect a light between it and the eye.
  // Limit this correction to rays towards the frame, clear of the church.
  float past = dot(p.xz-uDoor.xz,uAxis.xz);
  thing *= 1.0 - smoothstep(-0.25,0.32,past) * smoothstep(0.91,0.96,dot(-toward,uAxis.xz));
  // Opaque fabric returns diffuse light even on the faces turned away from the sun.
  vec3 refl = sky * (1.0 - thing.a) + thing.rgb * (1.0 + 0.65 * thing.a * uKeep);

  float nv = max(dot(n, v), 0.0);
  float F = 0.02 + 0.98 * pow(1.0 - nv, 5.0) / (1.0 + 5.0 * sigma);
  // The film keeps a little more mirror under him than physics gives.
  F = mix(0.13, 0.32, uKeep) * (1.0 - F) + F;

  // The body of the water: dark, holding some of the light of its own side of the sky.
  vec3 ambient = skyAt(vec3(-toward.x, 0.55, -toward.y), 6.0);
  vec3 body = vec3(0.004, 0.0075, 0.013) * (1.0 + 0.7 * uNight) + ambient * vec3(0.05, 0.062, 0.075);
  if (uDay) {
    float sunlit = (1.0-uNight) * uKeep;
    body += vec3(0.001,0.048,0.063) * sunlit;
    refl *= mix(vec3(1.0), vec3(0.34,0.61,0.79), sunlit * smoothstep(0.03,0.29,v.y) * (1.0-thing.a));
  }
  vec3 col = mix(body, refl, F);

  // The sun's column: every slope in the pixel that would send the sun to the eye.
  vec3 h = normalize(normalize(uSun + vec3(0.0, uElevation, 0.0)) + v);
  vec2 want = -h.xz / h.y - slope;
  float width = lost * 0.8 + 0.0008;
  float hit = exp(-dot(want, want) / (2.0 * width)) / (6.2832 * width);
  float glow = hit * F * 0.017 / max(v.y, 0.03);
  // Sparks on the crests, not a column: short dashes that come and go, the same size to the eye.
  float across = dot(-v.xz, vec2(-uSun.z, uSun.x));
  vec2 q = vec2(across * 9.0, v.y * 34.0);
  float spark = texture2D(uTile, q + uTime * vec2(0.012, 0.05)).x
    + texture2D(uTile, q * vec2(1.7, 1.45) + vec2(0.3, -0.04 * uTime)).y;
  spark = smoothstep(0.75, 1.7, spark);
  col += mix(vec3(1.0, 0.6, 0.27), uTint, uBlend) * uLight * (1.0-step(0.1,uRain)) * min(glow, 2.4) * (0.1 + 1.5 * spark) * uKeep;

  // Distance to the nearest point on the sill, in the plane of the water.
  vec2 dd = p.xz - uDoor.xz;
  float x = dot(dd,uSide.xz);
  vec2 foot = dd - uSide.xz * clamp(x,-uHalf,uHalf);
  vec3 tint = mix(uLeft,uRight,smoothstep(-uHalf,uHalf,x));
  col += tint * 0.13 * exp(-dot(foot, foot)*0.21) * (0.6 + 8.0 * abs(dot(slope, toward)));

  col *= 1.0 + 0.07 * clamp(small.x + 0.6 * small.y, -1.6, 1.6);

  // Air: far water melts into the sky just over the horizon.
  vec3 far = skyAt(vec3(-v.x, 0.02, -v.z), 2.0);
  float f = dist * (0.0011 + 0.008 * uKeep * (1.0 - uNight));
  if (uWet > 0.0) {
    f += dist * 0.027 * uWet;
    col += crown * (uTint * 0.37 + tint * exp(-dot(foot,foot)*0.13));
  }
  col = mix(col, far, 1.0 - exp(-f * f));
  if (uFlash > 0.0) col += uTint * lightning(-toward,uSun.xz) * F * 0.46;
  gl_FragColor = vec4(col, uHere);
  #include <colorspace_fragment>
}`.replaceAll('TAPS', mobile ? '3' : '5'),
  });
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(2100, 64).rotateX(-Math.PI / 2), material);
  mesh.frustumCulled = false;
  mesh.layers.set(NO_MIRROR);
  // After the dawn (-2), before anything else that lets light through.
  mesh.renderOrder = -1;

  // The camera under the water, looking up at the same things.
  const below = new THREE.PerspectiveCamera();
  below.layers.enable(ONLY_MIRROR);
  const forward = uniforms.uForward.value;
  const at = new THREE.Vector3();
  const clear = new THREE.Color();
  return {
    mesh,
    reflect(scene, camera) {
      camera.getWorldDirection(forward);
      forward.y *= -1;
      below.position.copy(camera.position);
      below.position.y *= -1;
      below.lookAt(at.copy(below.position).add(forward));
      below.projectionMatrix.copy(camera.projectionMatrix);
      below.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
      below.updateMatrixWorld();
      uniforms.uViewProj.value.multiplyMatrices(below.projectionMatrix, below.matrixWorldInverse);
      const before = renderer.getRenderTarget();
      renderer.getClearColor(clear);
      const alpha = renderer.getClearAlpha();
      renderer.setClearColor(0x000000, 0);
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, below);
      renderer.setRenderTarget(before);
      renderer.setClearColor(clear, alpha);
    },
    update({ time, camera, night, keep, here }) {
      uniforms.uHere.value = here;
      uniforms.uKeep.value = keep;
      uniforms.uTime.value = time;
      uniforms.uNight.value = night;
      uniforms.uNearFar.value.set(camera.near, camera.far);
      if (ripples) uniforms.uRipples.value = ripples.texture;
      // Over the trip's water, a finger's width: the two are the same plane.
      mesh.position.set(camera.position.x, here < 1 ? 0.01 : 0, camera.position.z);
    },
    setSize(w, h) {
      target.setSize(Math.max(2, Math.round(w)), Math.max(2, Math.round(h)));
    },
  };
}
