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
import { openingEclipse } from './eclipse';
import { impactSpray } from './impact-spray';
import { emulsion } from './neon';
import { reflectedTrail } from './return';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import type { StageModule } from '../core/stage';

/**
 * Three scales of sea, never parallel: direction (degrees), wavelength (m), height (m),
 * steepness. The first four are the swell, the rest the chop down to the shortest ripples the
 * geometry draws. The short waves ride the horizontal displacement of the swell.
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

/** A periodic field of small slopes and foam seeds. Mipmaps filter the ripples at grazing angles. */
function rippleMap() {
  const size = 128;
  const pixels = new Uint8Array(size * size * 4);
  let seed = 872;
  for (let i = 0; i < pixels.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    pixels[i] = seed >>> 24;
  }
  const map = new THREE.DataTexture(pixels, size, size);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

/** Concentric rings keep the resolution under the camera through every turn of the flight. */
function seaGrid(mobile: boolean) {
  const rings = mobile ? 76 : 94;
  const grid = new THREE.RingGeometry(0, 1, mobile ? 128 : 176, rings);
  const p = grid.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const r = Math.hypot(x, y);
    // Spend most of the rings on the first 33 metres, then expand out to the horizon.
    const scale = r < 0.85 ? 15 + 28 * r : 38.8 * Math.pow(3100 / 38.8, (r - 0.85) / 0.15);
    p.setXY(i, x * scale, y * scale);
  }
  return grid;
}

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
  float side = seed < .5 ? -1. : 1.;
  float birth = clock - .26;
  float burst = .5 + .5 * cos(3.73 * birth + side * 1.8 + .65 * sin(birth));
  float h = q.y / (.45 + .55 * burst);
  // A splash: a white skirt torn sideways at the waterline, a plume of vapour above it.
  float skirt = exp(-pow(abs(q.x - .5) / .22, 2.)) * exp(-q.y * 14.) * smoothstep(0., .015, q.y);
  float width = .08 + .3 * h;
  float body = exp(-pow(abs(q.x - .5) / width, 2.)) * smoothstep(0., .04, q.y) * pow(max(0., 1. - h), 1.4);
  vec2 n = vec2(q.x * 7., q.y * 4.5 - t * 1.4);
  float puff = noise(n + seed * 9.) * .6 + noise(n * 2.7 + vec2(0., -t * .9)) * .4;
  float tear = smoothstep(.35, .9, puff + .3 * (1. - h));
  // The falling edge divides into jets. The finest spray travels beyond
  // the sheet as individual ballistic drops.
  vec2 streak = vec2((q.x - .5 - side * h * .19) / (.12 + h), h);
  float jets = noise(streak * vec2(12., 6.) - vec2(seed, t * 4.));
  float fleck = noise(n * 7. + vec2(0., -t * 3.));
  float sheet = smoothstep(.34, .74, .42 * jets + .34 * puff + .24 * fleck - .43 * h + .19);
  float d = body * (.29 * tear + 2.6 * sheet) + skirt * (.23 + .94 * fleck);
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
      uCopy: { value: 0 },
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
    const sea = new Reflector(seaGrid(mobile), {
      textureWidth: mobile ? 256 : 800,
      textureHeight: mobile ? 432 : 500,
      multisample: 0,
      shader: {
        name: 'Mirror',
        uniforms,
        vertexShader: /* glsl */ `
uniform mat4 textureMatrix;
varying vec4 projected;
varying vec3 world;
varying vec4 screen;
varying vec4 swell, shortSea;
varying vec3 breaker;
uniform float clock, uState, uEmber;
${WAVE_GLSL}
void main() {
  vec2 p = (modelMatrix * vec4(position, 1.)).xz;
  float radius = length(position.xy);
  float t = clock;
  vec2 push = vec2(0.);
  swell = vec4(0.);
  shortSea = vec4(0.);
  // Limit the displacement as the rings spread apart. The missing slopes feed roughness.
  for (int i = 0; i < 4; ++i) {
    vec4 d = D[i], w = A[i];
    float phase = d.z * dot(d.xy, p) - d.w * t + w.w;
    float a = w.x * uState * (1. - smoothstep(40., 135., radius));
    float h = sin(phase), c = cos(phase);
    push += d.xy * (w.y * a * c);
    swell.xy += d.xy * (a * d.z * c);
    swell.w += a * h;
  }
  vec2 q = p - push;
  float warp = sin(dot(q, vec2(.42, .27)) - t * .56)
    + .6 * sin(dot(q, vec2(-.67, .56)) + t * .36);
  for (int i = 4; i < ${WAVES.length}; ++i) {
    vec4 d = D[i], w = A[i];
    float fade = 1. - smoothstep(2.5, 5., radius / w.z);
    float a = w.x * uState * fade;
    float phase = d.z * dot(d.xy, q) - d.w * t + w.w + warp * (.25 + .1 * float(i - 4));
    float h = sin(phase), c = cos(phase);
    // A second harmonic narrows the crest. Foam forms on its leading face and trails behind.
    float peak = h + .43 * (h * h - .5);
    shortSea.xy += d.xy * (a * d.z * c * (1. + .86 * h));
    shortSea.w += a * peak;
    shortSea.z += fade * w.y * (peak - .38 * c);
  }

  float storm = uEmber * smoothstep(.1, 1.8, cameraPosition.y);
  // Keep the troughs close to the wet line painted on the basalt and the submerged ring.
  // A short shoaling train bends over the crossing swell. The group travels
  // at half the phase velocity, so the lip spills along only part of a crest.
  const vec2 dir = vec2(.43, .903);
  float across = dot(q, vec2(dir.y, -dir.x));
  float along = dot(q, dir);
  float phase = 1.42 * along - 3.73 * t + 1.12 * warp + .53 * sin(1.32 * across - .63 * t);
  float group = sin(1.05 * across + .37 * t) + .82 * sin(.69 * along - .91 * t + warp);
  float energy = (.24 + .76 * smoothstep(-.98, 1.23, group)) * (1. - smoothstep(19., 42., radius));
  float peak = cos(phase), front = sin(phase);
  float lip = smoothstep(.42, 1., peak);
  breaker = vec3(peak, front, energy);
  float wave = .18 * swell.w + 1.05 * shortSea.w + energy * (.16 * peak + .25 * lip);
  shortSea.xy -= dir * energy * front * (.13 + .33 * lip) * storm;
  float elevation = storm * (.45 * (wave + sqrt(wave * wave + .16)) - .075)
    * (1. - smoothstep(36., 105., radius));
  // Compress the front and tip the lip forward without letting the trough fold over.
  vec2 drift = dir * storm * energy * (.13 * lip - .25 * front);
  vec3 displaced = position + vec3(drift.x, -drift.y, min(elevation, .84));
  world = (modelMatrix * vec4(displaced, 1.)).xyz;
  projected = textureMatrix * vec4(displaced.xy, 0., 1.);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.);
  screen = gl_Position;
}`,
        fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse, uShore, uRipple;
uniform vec4 uTouch;
uniform vec4 uResponse; uniform float uHalf,uBay,uEmber,uCopy;
uniform float clock, uLamp, uFog, uState;
uniform vec3 uLampPos, uLampDir, uLampColor, uFogColor, uSun;
uniform vec4 uRing; uniform vec2 uRingAxis;
varying vec4 projected;
varying vec3 world;
varying vec4 screen;
varying vec4 swell, shortSea;
varying vec3 breaker;

void main() {
  float t = clock;
  vec3 toCam = cameraPosition - world;
  float dist = length(toCam);
  vec3 v = toCam / dist;
  vec2 p = world.xz;
  // Advect the capillaries with the swell. The two wind directions shear the foam apart.
  vec2 q0 = p - .7 * swell.xy;
  const mat2 turn = mat2(.799, .602, -.602, .799);
  vec4 broad = texture2D(uRipple, (q0 - vec2(.36, .52) * t) / 94., -1.1) - .5;
  vec4 chopNoise = texture2D(uRipple, (turn * q0 - vec2(-.34, .54) * t + broad.xy * .32) / 25., -.5) - .5;
  vec4 grain = texture2D(uRipple, (q0 - vec2(.08, .24) * t + chopNoise.zw * .05) / 6., -.3) - .5;
  float ripple = broad.z + chopNoise.z + grain.z;
  float crest = shortSea.z * .52;
  float wind = .55 + ripple * .55;
  vec2 fine = (.22 * broad.xy + .29 * chopNoise.xy + .25 * grain.xy) * (.48 + .52 * uState);
  vec4 S = swell;
  S.w = .28 * swell.w + 1.55 * shortSea.w;
  vec2 chop = shortSea.xy;
  vec2 slope = .5 * S.xy + 1.55 * chop + fine;
  // The unresolved chop still scatters light beyond the last visible crest.
  float lost = .025 * smoothstep(12., 100., dist);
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
    float lace = smoothstep(-.1, .45, chopNoise.w + grain.w + .5 * broad.w + .3 * crest);
    float rings = smoothstep(.1, .48, ripple + .3 * crest);
    foam = contact * uBay * (.6 + max(-.4, ripple)) * (mix(.8, 1.6, uEmber) * exp(-sheet * mix(19., 8., uEmber)) + .45 * rings * rings)
      * (.45 + .9 * lace);
  }
  vec3 refl = texture2D(tDiffuse, uv).rgb;
  // Facets: each tilt toward the viewer catches more of the sky above, each tilt away less. In
  // the middle distance this is what keeps the water cut into hundreds of faces, and where the
  // reflection is bright (the eclipse, the circle) the faces turned just right flash.
  vec2 toward = normalize(v.xz + 1e-5);
  float tilt = dot(.4 * S.xy + chop + fine, toward);
  float midBand = smoothstep(3., 15., dist) * (1. - smoothstep(70., 260., dist));
  float lum = dot(refl, vec3(.3, .55, .15));
  refl *= clamp(1. + tilt * (2.6 + 2. * uState) * (.5 + .5 * midBand) * (.35 + .65 * max(uEmber, 1. - uBay)), .45, 1.7);
  float glint = smoothstep(.11, .24, tilt + .06 * broad.w) * midBand;
  // In the storm the middle water is a dark field the glints are struck on, not a sheet.
  vec3 sparks = refl * glint * smoothstep(.04, .4, lum) * (1.2 + 2.6 * uEmber);
  refl = refl * mix(1., .22, midBand * uEmber) + sparks;

  // Fresnel on the faceted normal; at grazing angles roughness takes a little of it back.
  // At grazing angles Fresnel swings on the smallest tilt: read it from a calmer normal, so the
  // chop's sharp crests do not print hard lines into the middle distance.
  vec3 nCalm = normalize(vec3(-(S.xy + .35 * chop).x, 1., -(S.xy + .35 * chop).y));
  float nv = max(dot(mix(n, nCalm, smoothstep(18., 80., dist)), v), .02);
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
  vec3 body = deep + vec3(.0052, .015, .023) * 2.7 * smoothstep(-.1, .8, S.w / max(.2, uState)) * (.35 + back);
  vec3 col = mix(body, refl, Fr);
  // Long, low facets still catch the corona at grazing angles where a whole wave fits in a pixel.
  float glitter = smoothstep(.035, .24, tilt + broad.z * .28 + .09 * ripple);
  float trail = pow(max(0., dot(-toward, sunH.xz)), 38.);
  col += vec3(.77, .4, .22) * trail * glitter * midBand * uEmber;
  // Volume: the swell's troughs and backs go dark, its crests catch the light. Strongest in the
  // storm of the opening, so the long waves read as water moving, not a mirror that ripples.
  float swellH = smoothstep(-.8, .9, S.w / (2. * max(.2, uState)));
  col *= mix(1., mix(.3, 1.25, swellH), (.1 + .9 * uEmber) * (1. - smoothstep(60., 300., dist)));

  // The eclipse's corona on the facets: GGX, hundreds of sparks, never a smooth band.
  if (uEmber > .001) {
    vec3 h = normalize(uSun + v);
    // Far off the sparks come from the calm normal and a wider lobe: points, never lines.
    float far = smoothstep(18., 80., dist);
    vec3 ng = normalize(mix(n, nCalm, far * .45));
    float rg = max(rough, mix(.14, .23, far));
    float nh = max(dot(ng, h), 0.);
    float a2 = rg * rg * rg * rg;
    float dd = nh * nh * (a2 - 1.) + 1.;
    float ggx = a2 / (3.1416 * dd * dd);
    float sun = ggx * F * max(dot(ng, uSun), 0.);
    float spark = smoothstep(.15, .7, (1. - far) * chopNoise.w + grain.w + .7 * broad.w + .4);
    col += vec3(1., .42, .17) * uEmber * sun * (.25 + 1.5 * spark) * .46;
  }
  // Phase gives the age of the foam at a fixed patch of water. As the crest
  // passes, the falling sheet thins into islands carried by the slower ripples.
  float patchiness = .56 * broad.x + .42 * chopNoise.x + .25 * grain.y;
  float strength = breaker.z * smoothstep(.32, 1., breaker.z + patchiness + .25 * crest);
  float spill = smoothstep(.63, 1.14, breaker.x + .21 * breaker.y + .57 * ripple);
  float wake = smoothstep(-.85, .96, breaker.x - .85 * breaker.y + .33 * ripple);
  float breaking = smoothstep(.29, .8, crest + .21 * S.w + .3 * ripple);
  // The anchored filaments stay on the rocks as the moving sheet recedes.
  vec4 bubbles = texture2D(uRipple, p / 3.8 + .018 * broad.xy, -.45) - .5;
  float froth = abs(chopNoise.w + grain.z * .55 + broad.z * .38 + .47 * bubbles.x);
  float lace = (1. - smoothstep(.012, .145, froth)) * smoothstep(.15, .78, wind + .2 * broad.w);
  float whitecap = breaking * (.044 + .94 * lace) + strength *
    (spill * (.24 + .64 * lace + .43 * ripple) + wake * (.027 + .83 * lace));
  whitecap *= uEmber * (1. - smoothstep(18., 48., dist));
  // Swash over the submerged skirt of the starting ledge.
  float skirt = length(p / vec2(1.48, 1.14)) - 1.;
  float wash = max(0., skirt + .13 * broad.y + .08 * ripple);
  float surge = smoothstep(-.25, .45, shortSea.w + .35 * breaker.x);
  float trapped = (1. - smoothstep(.015, .115, abs(bubbles.y + .46 * bubbles.w))) * (.7 + .3 * surge);
  foam += uEmber * .75 * trapped * (exp(-wash * 3.) + 1. - smoothstep(.04, .7, height));
  foam += uEmber * exp(-wash * (3.5 - 2.1 * surge)) * (.18 + 1.25 * lace) * (.52 + surge);
  foam += uEmber * (1. - smoothstep(.08, 1.65, height)) * (.12 + .8 * lace) * (.4 + surge);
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
      float churn = smoothstep(-.05, .45, chopNoise.w + grain.w + .6 * broad.w + .2 * crest);
      float threads = 1. - smoothstep(.02, .2, abs(chopNoise.w + grain.w + .3 * broad.w));
      float bore = smoothstep(.12, .86, .45 * breaker.x + crest + ripple + .32);
      float f = exp(-r * r * .54) * (.39 + .57 * churn + .42 * bore)
        + exp(-r * .34) * (.8 * threads + .86 * lace) * (.48 + bore);
      ringFoam += f * uRing.w;
      ringLight += vec3(1., .55, .25) * exp(-r * .35) * uRing.w;
    }
  }
  // Along rocks and anything standing in the water the foam is a light lace over the reflection;
  // on the crests and at the circle's foot it is white water, lit by the sky and the ring.
  col += vec3(.3, .38, .48) * foam;
  float white = clamp(whitecap + ringFoam, 0., 1.);
  if (white > .001) {
    vec3 foamLight = vec3(.24, .31, .38) + .17 * texture2D(tDiffuse, mirror + vec2(0., .06)).rgb;
    col = mix(col, foamLight + ringLight * vec3(.49, .69, 1.24), white * .85);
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
  float copy = (1. - smoothstep(-.55, -.05, sc.y)) * (uTouch.w < 1. ? 1. : 1. - smoothstep(-.05, .35, sc.x));
  float bright = dot(col, vec3(.3, .55, .15));
  col /= 1. + copy * 2.2 * bright * uCopy;
  float shade = 1. - smoothstep(-.63, -.18, sc.y);
  col *= 1. - shade * uCopy * (uTouch.w < 1. ? .86 : .48);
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
    mat.uniforms['uRipple'] = { value: rippleMap() };
    mat.uniforms['uShore'] = { value: target.depthTexture };
    const group = new THREE.Group();
    const next = createExit(0, true);
    const trail = reflectedTrail();
    // A small spray at the answer itself, before the larger cloud above.
    const spray = emulsion(reduced ? 0 : mobile ? 1200 : 2400);
    const forward = new THREE.Vector3();
    const drops = reduced ? null : impactSpray(mobile);
    if (drops) {
      drops.uniforms.axis.value.copy(uniforms.uRingAxis.value);
      group.add(drops.points);
    }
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
        if (drops) drops.points.visible = false;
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
        const lift = knotIndex('lift');
        const ember = 1 - THREE.MathUtils.smoothstep(f.k, lift - 0.58, lift + 0.16);
        const bay = 1 - THREE.MathUtils.smoothstep(f.k, knotIndex('shore'), knotIndex('roof'));
        if (u['uCopy']) u['uCopy'].value = 1 - THREE.MathUtils.smoothstep(f.s, 0.003, 0.017);
        if (u['uEmber']) u['uEmber'].value = ember;
        if (u['uBay']) u['uBay'].value = bay;
        // The storm's sea at the opening; calmer where he hangs over his reflection, calmer
        // still once the colour has come.
        if (u['uState']) u['uState'].value = 0.42 + 0.58 * ember - 0.12 * f.colour;
        // The same eclipse the sky draws (image/sky.ts).
        if (u['uSun']) openingEclipse(u['uSun'].value, f.camera.aspect < 1, f.s);
        // Where the circle (image/gate.ts) goes into the sea: two points either side of its foot.
        const ring = 1 - THREE.MathUtils.smoothstep(f.k, lift + 0.02, lift + 0.24);
        if (ring > 0) {
          const portrait = f.camera.aspect < 1;
          const radius = 2.8 * (portrait ? 1.83 : 1);
          const shift = portrait ? 3 : 0;
          const cx = -9 + Math.cos(0.56) * shift;
          const cz = -14.3 - Math.sin(0.56) * shift;
          const half = Math.sqrt(Math.max(0, radius * radius - 2.5 * 2.5));
          u['uRing']?.value.set(cx, cz, half, ring);
          if (drops) {
            drops.points.visible = true;
            drops.uniforms.ring.value.set(cx, cz, half, ring);
            drops.uniforms.clock.value = f.time;
            drops.uniforms.pixels.value = renderer.domElement.height * 0.5;
          }
          sprays.forEach((sp, i) => {
            const side = i === 0 ? -1 : 1;
            sp.mesh.visible = true;
            sp.mesh.position.set(
              cx + side * half * Math.cos(0.56),
              -0.05,
              cz - side * half * Math.sin(0.56),
            );
            sp.mesh.quaternion.copy(f.camera.quaternion);
            sp.mesh.scale.set(3.6 * (portrait ? 1.57 : 1), 2.35 * (portrait ? 1.55 : 1), 1);
            sp.uniforms.clock.value = f.time;
            sp.uniforms.amount.value = ring * f.mood.water * 0.49;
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
