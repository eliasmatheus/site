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
    o.w += amp * (r * r - .33) * fade;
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
  float m2 = 1. - smoothstep(.18, .5, fp / .62);
  // Far away the finer layers are filtered out entirely: skip them there.
  vec3 c1 = m1 > 0. ? vnoise(R1 * p / 1.9 + vec2(.31, .12) * t) : vec3(0.);
  vec3 c2 = m2 > 0. ? vnoise(R2 * p / .62 - vec2(.17, .43) * t * 1.3) : vec3(0.);
  // A slow, large noise that keeps the chop's crests from lining up into a lattice, and the
  // ripples' own wobble so no crest runs straight for long.
  float warp = 3.2 * sin(dot(p, vec2(.071, .113)) + .11 * t) * sin(dot(p, vec2(-.093, .052)) - .07 * t)
    + 1.1 * sin(dot(p, vec2(.21, -.17)) + .2 * t);
  float wobble = 2.2 * c1.z * m1;
  vec4 S = sea(p, t, dx, dy, warp, wobble, lost, chop);
  float crest = S.z / 4.6;
  float micro = .55 + .3 * uState;
  vec2 fine = micro * (transpose(R1) * c1.xy * m1 * .1 + transpose(R2) * c2.xy * m2 * .22);
  lost += micro * micro * (.005 * (1. - m1) + .024 * (1. - m2));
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
  vec2 bend = -brk * vec2(.45, 1.) * (.35 + .55 * uState) / (1. + dist * .004);
  bend *= .2 + .8 * smoothstep(.3, 7., height);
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
    float contact = 1. - smoothstep(.05, 1.1, height);
    uv = mix(uv, mirror + .2 * bend, contact * .85);
    float sheet = max(0., height + .075 * ripple + .03 * S.w);
    float lace = smoothstep(-.1, .45, c2.z * m2 + .5 * c1.z * m1 + .3 * crest);
    float rings = .5 + .5 * cos(36. * sheet - 2.8 * clock + 3.8 * ripple);
    foam = contact * uBay * (.5 + max(-.4, ripple)) * (.8 * exp(-sheet * 19.) + .4 * rings * rings)
      * (.55 + .75 * lace);
  }
  vec3 refl = texture2D(tDiffuse, uv).rgb;

  // Fresnel on the faceted normal; at grazing angles roughness takes a little of it back.
  float nv = max(dot(n, v), .02);
  float F = .02 + .98 * pow(1. - nv, 5.) / (1. + 2.2 * rough * rough);
  // A floor above the physical 2%: the film keeps his reflection under him readable.
  float floorF = mix(.46, .24, uEmber);
  float Fr = floorF + (1. - floorF) * F;
  // The body: obsidian in the troughs, a petrol green in the thin crests against the light.
  vec3 deep = vec3(.0018, .0042, .0095) + uFogColor * .06;
  vec3 sunH = normalize(vec3(uSun.x, 0., uSun.z));
  float back = pow(max(0., dot(-v, sunH)), 3.);
  vec3 body = deep + vec3(.0052, .018, .033) * 3.2 * smoothstep(-.1, .8, S.w / max(.2, uState)) * (.35 + back);
  vec3 col = mix(body, refl, Fr);

  // The eclipse's corona on the facets: GGX, hundreds of sparks, never a smooth band.
  if (uEmber > .001) {
    vec3 h = normalize(uSun + v);
    float nh = max(dot(n, h), 0.);
    float a2 = rough * rough * rough * rough;
    float dd = nh * nh * (a2 - 1.) + 1.;
    float ggx = a2 / (3.1416 * dd * dd);
    float sun = ggx * F * max(dot(n, uSun), 0.);
    float spark = smoothstep(.15, .7, c2.z * m2 + .7 * c1.z + .4);
    col += vec3(1., .42, .17) * uEmber * sun * (.25 + 1.5 * spark) * .9;
  }
  // Lace on the crests where the sea folds, near only: the storm before the circle.
  float whitecap = smoothstep(.42, .8, crest + .25 * c1.z * m1) * smoothstep(.45, 1., uState);
  whitecap *= (1. - smoothstep(8., 45., dist)) * smoothstep(.15, .8, c2.z * m2 + c1.z + .5);
  // Foam where the circle goes into the sea, lit by its own light.
  vec3 ringLight = vec3(0.);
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
      float f = exp(-r * r * .7) * (.25 + 1.1 * churn) + exp(-r * .5) * threads * .55;
      foam += f * uRing.w;
      ringLight += vec3(1., .55, .25) * exp(-r * .35) * uRing.w;
    }
  }
  foam += whitecap * .8;
  col += (vec3(.27, .36, .46) + ringLight * .6) * foam;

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
          u['uRing']?.value.set(
            -9 + Math.cos(0.56) * shift,
            -14.3 - Math.sin(0.56) * shift,
            Math.sqrt(Math.max(0, radius * radius - 2.5 * 2.5)),
            ring,
          );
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
