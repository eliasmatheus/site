/**
 * The sea as a mirror: the scene drawn a second time from the mirrored camera (three's Reflector),
 * broken on a sea of three scales (swell, chop, ripples) that cross and never run parallel, with
 * Fresnel and roughness that change with distance until the far water melts into the haze, foam
 * on the rocks and at the circle's foot, and the eclipse and his lamp glittering on the facets.
 * Each wave is filtered out before it drops under a few pixels, so nothing shimmers. It switches
 * itself off where the mood says there is no water to see (inside and above the cloud), which is
 * where the second half spends its GPU.
 *
 * Owner: Astra (the image). The reflection and the ripple are Astra's round-2 shader; the lamp's
 * glitter is Opus's.
 */
import * as THREE from 'three';
import { knotIndex } from '../core/journey';

import { TIDE_COVER_Y, VIOLET_DOOR_AT } from '../flight/route';
import { createExit, setExitLight } from './exits';
import { emulsion } from './neon';
import { reflectedTrail } from './return';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import type { StageModule } from '../core/stage';

/**
 * Three scales of sea, never parallel: direction (degrees), wavelength (m), height (m),
 * steepness. The first four are the swell, the rest the chop down to the shortest ripples the
 * geometry draws. Only slopes reach the image: the camera rides half a metre over the water, so
 * the swell shapes the light and the reflection, not the silhouette.
 */
const WAVES: readonly (readonly [number, number, number, number])[] = [
  [18, 61, 0.8, 0.3],
  [52, 43, 0.62, 0.36],
  [-34, 34, 0.48, 0.42],
  [82, 52, 0.55, 0.28],
  [116, 14.8, 0.2, 0.5],
  [-9, 9.3, 0.15, 0.55],
  [147, 5.6, 0.09, 0.58],
  [31, 3.5, 0.055, 0.62],
  [71, 2.3, 0.03, 0.6],
  [103, 1.6, 0.021, 0.6],
];
const f4 = (n: number): string => n.toFixed(4);
/** Worked out once here, per wave. D: direction, wavenumber, speed. A: height, steepness, wavelength, phase. */
const WAVE_GLSL = [
  `const vec4 D[${WAVES.length}] = vec4[${WAVES.length}](`,
  WAVES.map(([deg, length], i) => {
    const k = (2 * Math.PI) / length;
    // Swell on the dispersion relation; the chop drifts a little off it, each at its own pace.
    const speed = Math.sqrt(9.81 * k) * (i < 4 ? 1 : 0.83 + 0.03 * i);
    const r = (deg * Math.PI) / 180;
    return `vec4(${f4(Math.cos(r))}, ${f4(Math.sin(r))}, ${f4(k)}, ${f4(speed)})`;
  }).join(', '),
  `);\nconst vec4 A[${WAVES.length}] = vec4[${WAVES.length}](`,
  WAVES.map(
    ([, length, height, steep], i) =>
      `vec4(${f4(height)}, ${f4(steep)}, ${f4(length)}, ${f4(i * 1.7)})`,
  ).join(', '),
  ');',
].join('');

/**
 * Spray where the circle goes into the sea: a backlit plume of vapour torn off the foot, lit by
 * the ring. One quad facing the camera, drawn additively; nothing when motion is reduced.
 */
function ringSpray(): {
  mesh: THREE.Mesh;
  uniforms: {
    clock: THREE.IUniform<number>;
    amount: THREE.IUniform<number>;
    seed: THREE.IUniform<number>;
  };
} {
  const uniforms = { clock: { value: 0 }, amount: { value: 0 }, seed: { value: 0 } };
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0),
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
      fragmentShader: /* glsl */ `
uniform float clock, amount, seed;
varying vec2 vUv;
float hash(vec2 p) {
  p = 50. * fract(p * .3183099 + vec2(.71, .113));
  return fract(p.x * p.y * (p.x + p.y));
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}
void main() {
  vec2 q = vUv;
  float t = clock + seed * 7.;
  // Bursts: the plume swells and falls back as each crest hits the ring.
  float burst = .55 + .45 * sin(t * 1.3 + seed * 3.) * sin(t * .71 + 1.);
  float h = q.y / (.45 + .55 * burst);
  // A splash: a white skirt torn sideways at the waterline, a plume of vapour above it.
  float skirt = exp(-pow((q.x - .5) / .22, 2.)) * exp(-q.y * 14.) * smoothstep(0., .015, q.y);
  float width = .08 + .3 * h;
  float body = exp(-pow((q.x - .5) / width, 2.)) * smoothstep(0., .04, q.y) * pow(max(0., 1. - h), 1.4);
  vec2 n = vec2(q.x * 7., q.y * 4.5 - t * 1.4);
  float puff = noise(n + seed * 9.) * .6 + noise(n * 2.7 + vec2(0., -t * .9)) * .4;
  float tear = smoothstep(.35, .9, puff + .3 * (1. - h));
  float d = body * tear * (.6 + .9 * smoothstep(.2, 0., q.y)) + skirt * (.5 + .8 * tear);
  // White at the root, warm where the ring's light passes through the vapour.
  vec3 c = mix(vec3(1., .97, .92) * 1.3, vec3(1., .6, .33), smoothstep(.05, .5, q.y)) * (1.15 - .55 * h);
  gl_FragColor = vec4(c * d * amount, 1.);
}`,
    }),
  );
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

export const water: StageModule = {
  id: 'env:water',
  owner: 'astra',
  create({ mobile, reduced, renderer }) {
    const uniforms = {
      textureMatrix: { value: null },
      tDiffuse: { value: null },
      color: { value: null },
      uTouch: { value: new THREE.Vector4() },
      uResponse: { value: new THREE.Vector4() },
      uHalf: { value: 0 },
      uEmber: { value: 0 },
      uState: { value: 1 },
      uSun: { value: new THREE.Vector3(0, 1, 0) },
      uRing: { value: new THREE.Vector4() },
      uRingAxis: { value: new THREE.Vector2(Math.cos(0.56), -Math.sin(0.56)) },
      uBay: { value: 0 },
      clock: { value: 0 },
      uLampPos: { value: new THREE.Vector3() },
      uLampDir: { value: new THREE.Vector3(0, -1, 0) },
      uLampColor: { value: new THREE.Color() },
      uLamp: { value: 0 },
      uFog: { value: 0 },
      uFogColor: { value: new THREE.Color() },
    };
    const sea = new Reflector(new THREE.PlaneGeometry(4400, 4400), {
      textureWidth: mobile ? 320 : 800,
      textureHeight: mobile ? 540 : 500,
      multisample: 0,
      shader: {
        name: 'Mirror',
        uniforms,
        vertexShader: /* glsl */ `
uniform mat4 textureMatrix;
varying vec4 projected;
varying vec3 world;
varying vec4 screen;
void main() {
  world = (modelMatrix * vec4(position, 1.0)).xyz;
  projected = textureMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  screen=gl_Position;
}`,
        fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse, uShore;
uniform vec4 uTouch;
uniform vec4 uResponse; uniform float uHalf,uBay,uEmber;
uniform float clock, uLamp, uFog, uState;
uniform vec3 uLampPos, uLampDir, uLampColor, uFogColor, uSun;
uniform vec4 uRing; uniform vec2 uRingAxis;
varying vec4 projected;
varying vec3 world;
varying vec4 screen;

${WAVE_GLSL}

float hash(vec2 p) {
  p = 50. * fract(p * .3183099 + vec2(.71, .113));
  return fract(p.x * p.y * (p.x + p.y));
}
// Value noise with its gradient (xy) and value (z).
vec3 vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3. - 2. * f), du = 6. * f * (1. - f);
  float a = hash(i), b = hash(i + vec2(1, 0)), c = hash(i + vec2(0, 1)), d = hash(i + 1.);
  float k1 = b - a, k2 = c - a, k4 = a - b - c + d;
  return vec3(du * vec2(k1 + k4 * u.y, k2 + k4 * u.x), a + k1 * u.x + k2 * u.y + k4 * u.x * u.y - .5);
}

// Wind chop: sharp crests, round troughs, pushed about by a noise so no two crests line up.
float chopOctave(vec2 uv, float push) {
  uv += push;
  vec2 wv = 1. - abs(sin(uv));
  vec2 swv = abs(cos(uv));
  wv = mix(wv, swv, wv);
  float c = 1. - pow(wv.x * wv.y, .65);
  c *= c;
  return c * c;
}

// Slope (xy), crest compression (z) and height (w), each wave faded out before its wavelength
// drops under a few pixels; what is faded goes into roughness instead (Toksvig), so far water
// turns to a soft sheen instead of shimmering.
vec4 sea(vec2 p, float t, vec2 dx, vec2 dy, float warp, float wobble, out float lost, out vec2 chop) {
  vec4 o = vec4(0.);
  lost = 0.;
  chop = vec2(0.);
  vec2 push = vec2(0.);
  // The swell: round Gerstner waves.
  for (int i = 0; i < 4; i++) {
    vec4 d = D[i], w = A[i];
    // The footprint along the wave's own direction: waves that cross the view survive further.
    float fade = 1. - smoothstep(.22, .55, length(vec2(dot(dx, d.xy), dot(dy, d.xy))) / w.z);
    float amp = w.x * uState, sl = amp * d.z;
    lost += .5 * sl * sl * (1. - fade * fade);
    float th = d.z * dot(d.xy, p) - d.w * t + w.w;
    float s = sin(th), c = cos(th);
    push += d.xy * (2.2 * w.y * amp * c);
    o.xy += d.xy * (sl * c * fade);
    o.z += w.y * s * fade;
    o.w += amp * s * fade;
  }
  // The chop rides the swell (its Gerstner push), its crests bend along their length, and they
  // are sharp with round troughs: facets, not swells.
  vec2 q = p + push;
  for (int i = 4; i < ${WAVES.length}; i++) {
    vec4 d = D[i], w = A[i];
    float fade = 1. - smoothstep(.22, .55, length(vec2(dot(dx, d.xy), dot(dy, d.xy))) / w.z);
    float amp = w.x * uState, sl = amp * d.z;
    lost += .5 * sl * sl * (1. - fade * fade);
    if (fade <= 0.) continue;
    // Each wave takes the slow warp in its own measure, so the crests bend apart.
    float th = d.z * dot(d.xy, q) - d.w * t + w.w + warp * (.6 + .25 * float(i - 4))
      + wobble * min(1., 4. / w.z);
    float s = sin(th), c = cos(th);
    float r = 1. - abs(s);
    chop += d.xy * (sl * c * fade * mix(1., -2. * r * sign(s), w.z < 8. ? .4 : .1));
    o.z += w.y * (2. * r * r - 1.) * fade;

  }
  return o;
}

void main() {
  float t = clock;
  vec3 toCam = cameraPosition - world;
  float dist = length(toCam);
  vec3 v = toCam / dist;
  vec2 p = world.xz;
  // Pixel footprint on the water, in metres.
  vec2 dx = dFdx(p), dy = dFdy(p);
  float fp = max(length(dx), length(dy));
  float lost;
  vec2 chop;
  // Capillary ripples: two rotated layers of noise, the finest detail, gone before they alias.
  const mat2 R1 = mat2(.799, .602, -.602, .799), R2 = mat2(.485, -.875, .875, .485);
  float m1 = 1. - smoothstep(.18, .5, fp / 1.9);
  float m2 = 1. - smoothstep(.12, .4, fp / .9);
  // Far away the finer layers are filtered out entirely: skip them there.
  vec3 c1 = m1 > 0. ? vnoise(R1 * p / 1.9 + vec2(.31, .12) * t) : vec3(0.);
  // The small chop the wind cuts near the camera: two octaves of sharp crests, their slope read
  // from the screen derivatives of their height (no extra evaluations).
  vec3 c2 = vec3(0.);
  float mc = 1. - smoothstep(.12, .4, fp / .3);
  float wind = 0.;
  if (mc > 0.) {
    vec2 a = R2 * p / .3;
    // One noise pushes both octaves about, so no two crests line up.
    float push = 1.6 * vnoise(a + vec2(.9, .4) * t * 3.).z;
    wind = chopOctave(a + vec2(.9, .4) * t * 3., push) + .5 * chopOctave(R1 * a * 2.1 - vec2(.5, 1.1) * t * 4., -1.3 * push);
    // Gusts: the wind roughens the water in patches, never evenly.
    wind *= mc * (.45 + .55 * smoothstep(-.5, .6, sin(dot(p, vec2(.31, .17)) + .4 * t) * sin(dot(p, vec2(-.13, .27)) - .3 * t + 1.)));
  }
  // World slope from screen slope: solve [dx dy]^T grad = (dFdx h, dFdy h). Outside the branch,
  // where derivatives are defined.
  mat2 J = mat2(dx.x, dy.x, dx.y, dy.y);
  vec2 hs = vec2(dFdx(wind), dFdy(wind));
  vec2 windSlope = abs(determinant(J)) > 1e-9 ? inverse(J) * hs : vec2(0.);
  windSlope = clamp(windSlope * .032, -.25, .25);
  c2 = vec3(windSlope, wind - .5);
  // A slow, large noise that keeps the chop's crests from lining up into a lattice, and the
  // ripples' own wobble so no crest runs straight for long.
  float warp = 3.2 * sin(dot(p, vec2(.071, .113)) + .11 * t) * sin(dot(p, vec2(-.093, .052)) - .07 * t)
    + 1.1 * sin(dot(p, vec2(.21, -.17)) + .2 * t);
  float wobble = 2.2 * c1.z * m1;
  vec4 S = sea(p, t, dx, dy, warp, wobble, lost, chop);
  float crest = S.z / 4.6;
  float micro = .55 + .3 * uState;
  vec2 fine = micro * transpose(R1) * c1.xy * m1 * .1 + windSlope * (.6 + .4 * uState) * (.2 + .8 * uEmber);
  lost += micro * micro * .005 * (1. - m1) + .03 * (1. - mc);
  float ripple = c1.z * m1 + .5 * c2.z * m2;
  vec2 slope = S.xy + chop + fine;
  // Roughness grows with distance, as the lost slopes say.
  float rough = clamp(.14 + .06 * uState + sqrt(lost) * 1.6, .14, .55);
  vec3 n = normalize(vec3(-slope.x, 1., -slope.y));
  // What breaks the reflection: little of the swell, all of the chop and the ripples.
  vec2 brk = .25 * S.xy + chop + fine;

  vec2 mirror = projected.xy / projected.w;
  // How far above the water the reflected thing stands (the mirror's own depth, near plane on
  // the water): what stands in the water barely moves on the facets, the sky moves most.
  float height = texture2D(uShore, mirror).x * projected.w;
  // The reflection breaks on the facets; reflections stretch toward the viewer, so the break is
  // taller than wide.
  vec2 bend = -brk * vec2(.45, 1.) * (.35 + .55 * uState) / (1. + dist * mix(.004, .03, uEmber));
  bend *= .25 + .75 * smoothstep(.1, 7., height);
  // Soft limit, so the steepest facets near the camera do not reach past the mirror's edge.
  bend *= .07 / (.07 + length(bend));
  vec2 uv = mirror + bend;
  float caustic = 0.;
  if (uTouch.z > .002) {
    vec2 d = (screen.xy / screen.w - uTouch.xy) * vec2(uTouch.w, 1.65);
    float r = length(d);
    float waveFront = sin(73. * r - clock * 6. + 2. * ripple);
    caustic = waveFront * uTouch.z * (1. - smoothstep(.035, .32, r));
    uv += vec2(-.013, .029) * caustic * d / max(.025, r);
  }
  // The mirror uses the water itself as its oblique near plane. Its
  // depth tends to zero where reflected rocks meet the actual surface.
  float foam = 0.;
  if (uBay > .001) {
    float contact = 1. - smoothstep(.05, 1.2, height);
    uv = mix(uv, mirror + .2 * bend, contact * contact * .5);
    float sheet = max(0., height + .075 * ripple + .03 * S.w);
    float lace = smoothstep(-.1, .45, c2.z * m2 + .5 * c1.z * m1 + .3 * crest);
    float rings = .5 + .5 * cos(36. * sheet - 2.8 * clock + 3.8 * ripple);
    foam = contact * uBay * (.6 + max(-.4, ripple)) * (mix(.8, 1.6, uEmber) * exp(-sheet * mix(19., 8., uEmber)) + .45 * rings * rings)
      * (.45 + .9 * lace);
  }
  vec3 refl = texture2D(tDiffuse, uv).rgb;
  // Facets: each tilt toward the viewer catches more of the sky above, each tilt away less. In
  // the middle distance this is what keeps the water cut into hundreds of faces, and where the
  // reflection is bright (the eclipse, the circle) the faces turned just right flash.
  vec2 toward = normalize(v.xz + 1e-5);
  float tilt = dot(.4 * S.xy + chop + fine, toward);
  float midBand = smoothstep(6., 22., dist) * (1. - smoothstep(70., 260., dist));
  float lum = dot(refl, vec3(.3, .55, .15));
  refl *= clamp(1. + tilt * (2.6 + 2. * uState) * (.5 + .5 * midBand) * (.35 + .65 * max(uEmber, 1. - uBay)), .45, 1.7);
  float glint = smoothstep(.11, .24, tilt + .06 * c1.z * m1) * midBand;
  // In the storm the middle water is a dark field the glints are struck on, not a sheet.
  vec3 sparks = refl * glint * smoothstep(.04, .4, lum) * (1.2 + 2.6 * uEmber);
  refl = refl * mix(1., .38, midBand * uEmber) + sparks;

  // Fresnel on the faceted normal; at grazing angles roughness takes a little of it back.
  // At grazing angles Fresnel swings on the smallest tilt: read it from a calmer normal, so the
  // chop's sharp crests do not print hard lines into the middle distance.
  vec3 nCalm = normalize(vec3(-(S.xy + .35 * chop).x, 1., -(S.xy + .35 * chop).y));
  float nv = max(dot(mix(n, nCalm, smoothstep(8., 40., dist)), v), .02);
  float F = .02 + .98 * pow(1. - nv, 5.) / (1. + 2.2 * rough * rough);
  // A floor above the physical 2%: the film keeps his reflection under him readable.
  float floorF = mix(.46, .07, uEmber);
  float Fr = floorF + (1. - floorF) * F;
  // The camera rides low, where water mirrors most; in the storm of the opening the near sea is
  // kept dark (as from a little higher), and lets the mirror back in toward the horizon.
  Fr *= mix(1., .45 + .55 * smoothstep(60., 500., dist), uEmber);
  // The body: obsidian in the troughs, a petrol green in the thin crests against the light.
  vec3 deep = vec3(.0018, .0042, .0095) + uFogColor * .06;
  vec3 sunH = normalize(vec3(uSun.x, 0., uSun.z));
  float back = pow(max(0., dot(-v, sunH)), 3.);
  vec3 body = deep + vec3(.0052, .018, .033) * 3.2 * smoothstep(-.1, .8, S.w / max(.2, uState)) * (.35 + back);
  vec3 col = mix(body, refl, Fr);
  // Volume: the swell's troughs and backs go dark, its crests catch the light. Strongest in the
  // storm of the opening, so the long waves read as water moving, not a mirror that ripples.
  float swellH = smoothstep(-.8, .9, S.w / (2. * max(.2, uState)));
  col *= mix(1., mix(.3, 1.25, swellH), (.1 + .9 * uEmber) * (1. - smoothstep(60., 300., dist)));

  // The eclipse's corona on the facets: GGX, hundreds of sparks, never a smooth band.
  if (uEmber > .001) {
    vec3 h = normalize(uSun + v);
    // Far off the sparks come from the calm normal and a wider lobe: points, never lines.
    float far = smoothstep(8., 40., dist);
    vec3 ng = normalize(mix(n, nCalm, far));
    float rg = max(rough, mix(.14, .3, far));
    float nh = max(dot(ng, h), 0.);
    float a2 = rg * rg * rg * rg;
    float dd = nh * nh * (a2 - 1.) + 1.;
    float ggx = a2 / (3.1416 * dd * dd);
    float sun = ggx * F * max(dot(ng, uSun), 0.);
    float spark = smoothstep(.15, .7, (1. - far) * c2.z * m2 + .7 * c1.z * m1 + .4);
    col += vec3(1., .42, .17) * uEmber * sun * (.25 + 1.5 * spark) * .9;
  }
  // Lace on the crests where the sea folds, near only: the storm before the circle.
  // White on the crests: where the long folds peak, the wind chop breaks into lace.
  float fold = smoothstep(-.1, .6, crest + .3 * c1.z * m1);
  // Foam runs in threads along the swell's crests, torn by the wind chop.
  float whitecap = smoothstep(.35, .8, swellH + .2 * fold) * smoothstep(.62, .82, wind / 1.5)
    * smoothstep(.45, 1., uState);
  whitecap += .35 * smoothstep(.55, .9, crest) * smoothstep(.45, 1., uState) * (1. - mc);
  whitecap *= 1. - smoothstep(14., 70., dist);
  // Foam where the circle goes into the sea, lit by its own light.
  vec3 ringLight = vec3(0.);
  float ringFoam = 0.;
  vec2 q = p - uRing.xy;
  if (uRing.w > .001 && dot(q, q) < (uRing.z + 14.) * (uRing.z + 14.)) {
    float along = dot(q, uRingAxis);
    float across = dot(q, vec2(-uRingAxis.y, uRingAxis.x));
    for (int s = -1; s <= 1; s += 2) {
      vec2 e = vec2(along - float(s) * uRing.z, across);
      float r = length(e * vec2(1., 1.3));
      // Lace: churned water near the foot, threads of foam drifting out from it.
      float churn = smoothstep(-.05, .45, c2.z * m2 + .6 * c1.z * m1 + .2 * crest);
      float threads = smoothstep(.2, .02, abs(c2.z * m2 + .3 * c1.z * m1));
      float f = exp(-r * r * .22) * (.3 + 1.1 * churn) + exp(-r * .3) * threads * .6;
      ringFoam += f * uRing.w;
      ringLight += vec3(1., .55, .25) * exp(-r * .35) * uRing.w;
    }
  }
  // Along rocks and anything standing in the water the foam is a light lace over the reflection;
  // on the crests and at the circle's foot it is white water, lit by the sky and the ring.
  col += vec3(.3, .38, .48) * foam;
  float white = clamp(whitecap + ringFoam, 0., 1.);
  if (white > .001) {
    vec3 foamLight = vec3(.2, .24, .3) + .35 * texture2D(tDiffuse, mirror + vec2(0., .06)).rgb;
    col = mix(col, foamLight + ringLight * .9, white * .85);
  }

  // His lamp on the water: a soft pool where the beam lands, and glitter on the facets.
  if (uLamp > .001) {
    vec3 toL = uLampPos - world;
    float ld = length(toL);
    vec3 l = toL / ld;
    float cone = smoothstep(.8, .97, dot(-l, uLampDir));
    float fall = 1. / (1. + ld * ld * .02);
    float spec = pow(max(dot(n, normalize(l + v)), 0.), 160.) * 10.;
    col += uLampColor * uLamp * fall * (.2 * cone + spec * (.2 + .8 * cone));
  }
  col += vec3(.24, .39, .52) * pow(max(0., caustic), 4.);
  // Where the copy sits (the lower third, the left on a wide screen) the highlights are pressed
  // down, not veiled: dark water stays dark, the flashes lose their bite.
  vec2 sc = screen.xy / screen.w;
  float copy = smoothstep(-.05, -.55, sc.y) * (uTouch.w < 1. ? 1. : 1. - smoothstep(-.05, .35, sc.x));
  float bright = dot(col, vec3(.3, .55, .15));
  col /= 1. + copy * 2.2 * bright * uEmber;
  float f = uFog * dist * .38;
  col = mix(col, uFogColor, 1. - exp(-f * f));
  col *= 1. - .5 * uHalf;
  if (uResponse.w > 0.) {
    float radius = length(world.xz - uResponse.xy);
    float crestR = abs(radius - uResponse.z + .19 * ripple);
    col += vec3(1., .29, .052) * uResponse.w * (exp(-crestR * 3.) + .16 * exp(-crestR * .5)) * (1. + ripple);
  }
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`,
      },
    });
    sea.rotation.x = -Math.PI / 2;
    const mat = sea.material as THREE.ShaderMaterial;
    const target = sea.getRenderTarget();
    target.depthTexture = new THREE.DepthTexture(target.width, target.height);
    mat.uniforms['uShore'] = { value: target.depthTexture };
    const group = new THREE.Group();
    const next = createExit(0, true);
    const trail = reflectedTrail();
    // A small spray at the answer itself, before the larger cloud above.
    const spray = emulsion(reduced ? 0 : mobile ? 1200 : 2400);
    const forward = new THREE.Vector3();
    const sprays = reduced ? [] : [ringSpray(), ringSpray()];
    sprays.forEach((sp, i) => {
      sp.uniforms.seed.value = i * 0.61 + 0.2;
      group.add(sp.mesh);
    });
    group.add(sea, next, trail.mesh, spray.points);
    return {
      group,

      update(f) {
        trail.update(f);
        const reveal = THREE.MathUtils.smoothstep(
          f.k,
          knotIndex('descent') - 0.35,
          knotIndex('home') - 0.15,
        );
        next.visible = reveal > 0;
        if (next.visible) {
          next.position.set(...VIOLET_DOOR_AT);
          // In portrait the breathing pack sweeps across the left horizon.
          // Keep the lintel above it, with both jambs inside the narrow sky.
          if (f.camera.aspect < 1) {
            const halfWidth =
              (f.camera.position.z - next.position.z) / f.camera.projectionMatrix.elements[0];
            next.position.x = -0.8 * halfWidth;
            next.scale.set(Math.min(1, 0.078 * halfWidth), 1.55, 1);
          } else {
            next.scale.setScalar(1);
          }
          next.lookAt(0, 0, 0);
          setExitLight(next, reveal);
        }
        const answer = THREE.MathUtils.smoothstep(f.click, 0.76, 0.96);
        const energy =
          answer * (1 - THREE.MathUtils.smoothstep(f.k, knotIndex('above'), knotIndex('gate1')));
        spray.update(f.time, energy, 0.27 * renderer.getPixelRatio());
        if (energy > 0) {
          f.camera.getWorldDirection(forward);
          spray.points.position.copy(f.body).addScaledVector(forward, 4);
          spray.points.scale.setScalar(0.21 + 0.23 * answer);
        }
        const on = f.mood.water > 0.01;
        sea.visible = on;
        for (const sp of sprays) sp.mesh.visible = false;
        if (!on) return;
        sea.position.set(f.camera.position.x, TIDE_COVER_Y * f.half, f.camera.position.z);
        const u = mat.uniforms;
        if (u['uHalf']) u['uHalf'].value = f.half;
        u['uResponse']?.value.set(
          f.body.x,
          f.body.z,
          (mobile ? 26 : 15) * (1 - answer),
          answer * (1 - THREE.MathUtils.smoothstep(f.k, knotIndex('runs'), knotIndex('burst'))),
        );
        u['uTouch']?.value.set(f.pointer.ndc.x, f.pointer.ndc.y, f.pointer.active, f.camera.aspect);
        const ember = 1 - THREE.MathUtils.smoothstep(f.k, 1, knotIndex('lift'));
        const bay = 1 - THREE.MathUtils.smoothstep(f.k, knotIndex('shore'), knotIndex('roof'));
        if (u['uEmber']) u['uEmber'].value = ember;
        if (u['uBay']) u['uBay'].value = bay;
        // The storm's sea at the opening; calmer where he hangs over his reflection, calmer
        // still once the colour has come.
        if (u['uState']) u['uState'].value = 0.42 + 0.58 * ember - 0.12 * f.colour;
        // The same eclipse the sky draws (image/sky.ts).
        u['uSun']?.value.set(-282, 420, -860).sub(f.camera.position).normalize();
        // Where the circle (image/gate.ts) goes into the sea: two points either side of its foot.
        const lift = knotIndex('lift');
        const ring = 1 - THREE.MathUtils.smoothstep(f.k, lift + 0.02, lift + 0.24);
        if (ring > 0) {
          const portrait = f.camera.aspect < 1;
          const radius = 2.8 * (portrait ? 1.83 : 1);
          const shift = portrait ? 3 : 0;
          const cx = -9 + Math.cos(0.56) * shift;
          const cz = -14.3 - Math.sin(0.56) * shift;
          const half = Math.sqrt(Math.max(0, radius * radius - 2.5 * 2.5));
          u['uRing']?.value.set(cx, cz, half, ring);
          sprays.forEach((sp, i) => {
            const side = i === 0 ? -1 : 1;
            sp.mesh.visible = true;
            sp.mesh.position.set(
              cx + side * half * Math.cos(0.56),
              -0.05,
              cz - side * half * Math.sin(0.56),
            );
            sp.mesh.quaternion.copy(f.camera.quaternion);
            sp.mesh.scale.set(3.4 * (portrait ? 1.4 : 1), 2.6 * (portrait ? 1.4 : 1), 1);
            sp.uniforms.clock.value = f.time;
            sp.uniforms.amount.value = ring * f.mood.water * 0.95;
          });
        } else u['uRing']?.value.setW(0);
        if (u['clock']) u['clock'].value = reduced ? f.time * 0.3 : f.time;
        u['uLampPos']?.value.copy(f.lampPos);
        u['uLampDir']?.value.copy(f.lampDir);
        u['uLampColor']?.value.copy(f.lampColor);
        if (u['uLamp']) u['uLamp'].value = f.lamp * f.mood.water;
        if (u['uFog']) u['uFog'].value = f.fog;
        u['uFogColor']?.value.copy(f.fogColor).multiplyScalar(1 - 0.55 * f.half);
      },
    };
  },
};
