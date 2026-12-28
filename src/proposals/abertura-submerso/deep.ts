/**
 * What is under the sea: the peak under the church (baked by scripts/abertura-submerso), the
 * grains hanging in the water, his bubbles, and the light that reaches him. It is a scene of its
 * own, drawn with no fog: the water between it and the lens is laid on in one place (split.ts).
 */
import * as THREE from 'three';

/** Where the footing's amber light comes down through the surface, on the summit's left shoulder. */
export const EMBER = new THREE.Vector3(-5.1, 0.1, -30.6);

export interface Deep {
  scene: THREE.Scene;
  update(o: {
    time: number;
    p: number;
    eye: THREE.Vector3;
    body: THREE.Vector3;
    /** 0 to 1: the golden net on the rock, around the waterline. */
    gold: number;
    /** 0 to 1: how far into the climb his bubbles have come. */
    bubbles: number;
    pixels: number;
  }): void;
}

export const SHARED_GLSL = /* glsl */ `
uniform sampler2D tCaustic;
uniform float uTime;
uniform vec3 uEmber;
// The net of light on the rock: two of them, each dragged about by a slower one, so the threads
// stay whole while they move.
float net(vec2 p) {
  vec2 drag = vec2(texture2D(tCaustic, p * .021 + uTime * .003, 2.).r, texture2D(tCaustic, p.yx * .024 - uTime * .0027, 2.).r);
  float a = texture2D(tCaustic, p * .105 + drag * .5 + vec2(.006, .003) * uTime).r;
  float b = texture2D(tCaustic, vec2(-p.y, p.x) * .083 - drag * .4 + vec2(-.004, .006) * uTime + .37).r;
  return .62 * max(a, b) + .5 * min(a, b);
}`;

async function loadRock(): Promise<THREE.BufferGeometry> {
  const buf = await (await fetch('/models/abertura-submerso/rock.bin')).arrayBuffer();
  const [w = 0, h = 0] = new Uint16Array(buf, 0, 2);
  const box = new Float32Array(buf.slice(4, 28));
  const q = new Uint16Array(buf, 28);
  const pos = new Float32Array(w * h * 3);
  const uv = new Float32Array(w * h * 2);
  for (let i = 0; i < w * h; i++) {
    for (let a = 0; a < 3; a++) {
      const lo = box[a] ?? 0;
      pos[i * 3 + a] = lo + ((q[i * 3 + a] ?? 0) / 65535) * ((box[a + 3] ?? 0) - lo);
    }
    uv[i * 2] = (i % w) / (w - 1);
    uv[i * 2 + 1] = 1 - Math.floor(i / w) / (h - 1);
  }
  const index: number[] = [];
  for (let y = 0; y + 1 < h; y++) {
    for (let x = 0; x + 1 < w; x++) {
      const a = y * w + x;
      const b = a + 1;
      const c = a + w;
      const d = c + 1;
      index.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

export async function createDeep(o: {
  mobile: boolean;
  reduced: boolean;
  caustic: THREE.Texture;
}): Promise<Deep> {
  const { mobile, reduced, caustic } = o;
  const scene = new THREE.Scene();
  // What shows between him and the water at the very edge of his outline.
  scene.background = new THREE.Color(0.01, 0.036, 0.054);
  const shared = {
    tCaustic: { value: caustic },
    uTime: { value: 0 },
    uEmber: { value: EMBER },
  };
  const gold = { value: 0 };
  const small = mobile ? '-s' : '';
  const loader = new THREE.TextureLoader();
  const [geometry, normal, tone, grain] = await Promise.all([
    loadRock(),
    loader.loadAsync(`/models/abertura-submerso/rock-normal${small}.webp`),
    loader.loadAsync(`/models/abertura-submerso/rock-tone${small}.webp`),
    loader.loadAsync('/models/abertura-submerso/grain.webp'),
  ]);
  for (const t of [normal, tone, grain]) t.anisotropy = mobile ? 2 : 8;
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;

  const rock = new THREE.Mesh(
    geometry,
    new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: {
        ...shared,
        tNormal: { value: normal },
        tTone: { value: tone },
        tGrain: { value: grain },
        uGold: gold,
      },
      vertexShader: /* glsl */ `
varying vec3 vP;
varying vec2 vUv;
void main() {
  vP = position;
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
}`,
      fragmentShader: /* glsl */ `
uniform sampler2D tNormal, tTone, tGrain;
uniform float uGold;
varying vec3 vP;
varying vec2 vUv;
${SHARED_GLSL}
// The stone's grain from the three sides, blended by the way the face looks.
vec3 grain(vec3 p, vec3 w, inout vec3 bend) {
  vec3 x = texture2D(tGrain, p.zy).rgb, y = texture2D(tGrain, p.xz).rgb, z = texture2D(tGrain, p.xy).rgb;
  bend += w.x * vec3(0., x.g - .5, x.r - .5) + w.y * vec3(y.r - .5, 0., y.g - .5) + w.z * vec3(z.r - .5, z.g - .5, 0.);
  return vec3(w.x * x.b + w.y * y.b + w.z * z.b);
}
void main() {
  vec3 n = normalize(texture2D(tNormal, vUv).rgb * 2. - 1.);
  vec3 tone = texture2D(tTone, vUv).rgb;
  vec3 w = pow(abs(n), vec3(4.));
  w /= w.x + w.y + w.z;
  vec3 v = cameraPosition - vP;
  float d = length(v);
  v /= d;
  vec3 bend = vec3(0.);
  float g1 = grain(vP * .5, w, bend).x;
  vec3 bend2 = vec3(0.);
  float g2 = grain(vP.zxy * 1.9, w.zxy, bend2).x;
  float near = 1. - smoothstep(8., 28., d);
  n = normalize(n - bend * 1.9 - bend2.yzx * 1.5 * near);
  float ao = tone.r * tone.r;
  float pits = mix(.3, 1.7, g1) * mix(1., mix(.4, 1.6, g2), near);
  vec3 stone = mix(vec3(.052, .056, .062), vec3(.09, .088, .086), tone.b) * pits * (1. - .72 * tone.g);
  // Weed and silt settle where the rock looks up.
  stone = mix(stone, vec3(.05, .062, .05) * pits, smoothstep(.55, .95, n.y) * .5);

  float depth = max(0., -vP.y);
  float veins = net(vP.xz + vP.y * vec2(.28, .16));
  float burn = smoothstep(.16, .74, veins);
  // In patches, as the swell above gathers the light and lets it go.
  burn *= burn * (.25 + 1.3 * smoothstep(.14, .3, texture2D(tCaustic, vP.xz * .017 + vec2(.002, -.003) * uTime, 3.).r));
  // The night coming down through the water: silver blue on the summit, then the dark.
  vec3 sky = normalize(vec3(-.42, 1., .5));
  float lit = max(0., dot(n, sky));
  float high = exp(-depth * .3);
  vec3 col = stone * vec3(.3, .6, .86) * lit * (.8 + 1.4 * burn * exp(-depth * .2)) * (.1 + .9 * high) * 2.5;
  col += stone * mix(vec3(.018, .042, .07), vec3(.1, .22, .34), .5 + .5 * n.y) * ao * (.5 + .9 * high);
  // The first footing's light, spreading from where it enters the water.
  vec3 e = uEmber + vec3(0., .5, 1.9) - vP;
  float r2 = dot(e, e);
  vec3 l = e * inversesqrt(r2);
  float warm = max(0., dot(n, l) * .8 + .2) * exp(-sqrt(r2) * .2) / (1. + r2 * .06);
  col += stone * vec3(1., .37, .085) * (warm * ao * (2.4 + 11. * burn) + 20. * ao * max(0., dot(n, l) * .7 + .3) / (1. + r2 * r2 * .05));
  // Its net: threads of gold drawn on the stone, and the nearest cracks lit from inside.
  if (uGold > .001) {
    vec2 g = vP.xy * vec2(.9, .7) + vP.z * vec2(.35, -.5);
    float drag = texture2D(tCaustic, g * .03 + uTime * .004, 2.).r;
    float threads = texture2D(tCaustic, g * .13 + drag * .16 + bend.xz * .012 + vec2(.004, .006) * uTime).g;
    float reach = exp(-sqrt(r2) * .23) * smoothstep(-.3, .3, dot(n, l));
    float held = smoothstep(.13, .3, texture2D(tCaustic, vP.xy * .034 + vec2(.004, .003) * uTime, 3.).r);
    col += vec3(1., .33, .065) * uGold * reach * (threads * (.25 + 1.2 * held) * 8. + tone.g * .55) * mix(.4, 1., ao);
  }
  // Wet: a thin cold edge on the faces turned to the light.
  vec3 h = normalize(sky + v);
  col += vec3(.1, .17, .22) * pow(max(0., dot(n, h)), 18.) * ao * g1 * g2 * .24 * high;
  h = normalize(l + v);
  col += vec3(1., .4, .1) * pow(max(0., dot(n, h)), 22.) * warm * ao * .5;
  gl_FragColor = vec4(col * mix(.35, 1., ao), 1.);
}`,
    }),
  );
  rock.frustumCulled = false;
  scene.add(rock);

  // Grains hanging in the water, in a box that wraps around the lens.
  const count = mobile ? 260 : 700;
  const seeds = new Float32Array(count * 3);
  for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
  const motesGeometry = new THREE.BufferGeometry();
  motesGeometry.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
  const motesUniforms = {
    ...shared,
    uEye: { value: new THREE.Vector3() },
    uPixels: { value: 900 },
  };
  const motes = new THREE.Points(
    motesGeometry,
    new THREE.ShaderMaterial({
      uniforms: motesUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
uniform vec3 uEye;
uniform float uPixels, uTime;
uniform vec3 uEmber;
varying vec4 vC;
void main() {
  const vec3 box = vec3(13., 9., 13.);
  vec3 drift = vec3(sin(uTime * .11 + position.y * 40.), -.35 * uTime * .12, cos(uTime * .09 + position.x * 31.)) * .5;
  vec3 p = uEye + (fract(position + (drift - uEye) / box) - .5) * box;
  vec4 m = viewMatrix * vec4(p, 1.);
  gl_Position = projectionMatrix * m;
  float size = .0045 + .011 * pow(fract(position.x * 91.7), 6.);
  float px = size * projectionMatrix[1][1] * uPixels / max(.3, -m.z);
  gl_PointSize = clamp(px, 1.4, 11.);
  float warm = exp(-distance(p, uEmber) * .22);
  vec3 tint = mix(vec3(.42, .62, .78), vec3(1., .5, .18) * 2.4, warm);
  float soft = min(1., px / 1.4);
  vC = vec4(tint * soft * (.25 + .5 * fract(position.z * 57.3)) * smoothstep(.4, 1.6, -m.z) * smoothstep(0., -.12, p.y), smoothstep(5., 11., px));
}`,
      fragmentShader: /* glsl */ `
varying vec4 vC;
void main() {
  float r = length(gl_PointCoord - .5) * 2.;
  gl_FragColor = vec4(vC.rgb * (1. - smoothstep(mix(.2, .0, vC.a), 1., r)) * mix(1., .35, vC.a), 1.);
}`,
    }),
  );
  motes.frustumCulled = false;
  scene.add(motes);

  // His bubbles: fine, and only near him, rising a little faster than he does.
  const bubbleCount = reduced ? 0 : mobile ? 90 : 190;
  const bs = new Float32Array(bubbleCount * 3);
  for (let i = 0; i < bs.length; i++) bs[i] = Math.random();
  const bubbleGeometry = new THREE.BufferGeometry();
  bubbleGeometry.setAttribute('position', new THREE.BufferAttribute(bs, 3));
  const bubbleUniforms = {
    uTime: shared.uTime,
    uBody: { value: new THREE.Vector3() },
    uPixels: motesUniforms.uPixels,
    uOn: { value: 0 },
  };
  const bubbles = new THREE.Points(
    bubbleGeometry,
    new THREE.ShaderMaterial({
      uniforms: bubbleUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
uniform vec3 uBody;
uniform float uPixels, uTime, uOn;
varying float vA;
void main() {
  float age = fract(position.x * 7.3 + uTime * (.1 + .12 * position.y));
  float a = position.z * 6.283, r = .12 + .5 * pow(position.y, 2.) + .25 * age;
  vec3 p = uBody + vec3(cos(a) * r - .25 + .05 * sin(uTime * 3. + a * 5.), -1.25 + 1.5 * age, sin(a) * r * .8 + .35);
  vec4 m = viewMatrix * vec4(p, 1.);
  gl_Position = projectionMatrix * m;
  float px = (.005 + .012 * pow(fract(position.z * 33.1), 5.)) * projectionMatrix[1][1] * uPixels / max(.3, -m.z);
  gl_PointSize = max(1.8, px);
  vA = uOn * min(1., px / 1.8) * smoothstep(0., .15, age) * (1. - smoothstep(.7, 1., age)) * step(p.y, -.02);
}`,
      fragmentShader: /* glsl */ `
varying float vA;
void main() {
  vec2 q = gl_PointCoord - .5;
  float r = length(q) * 2.;
  float rim = smoothstep(.45, .85, r) * (1. - smoothstep(.85, 1., r));
  float dot_ = 1. - smoothstep(0., .3, length(q - vec2(-.12, -.14)) * 2.);
  gl_FragColor = vec4(vec3(.5, .72, .85) * (rim * .6 + dot_ + .12 * (1. - smoothstep(.8, 1., r))) * vA, 1.);
}`,
    }),
  );
  bubbles.frustumCulled = false;
  scene.add(bubbles);

  // The same number of lights as the journey's rig, so his suit keeps its programs.
  const target = new THREE.Object3D();
  const key = new THREE.DirectionalLight(0xd3e6f2, 2.5);
  const warm = new THREE.DirectionalLight(0xff7a2c, 1.4);
  const side = new THREE.DirectionalLight(0x7fa6bd, 0.8);
  const fill = new THREE.HemisphereLight(0x9dbccf, 0x16222c, 0.95);
  const spare = new THREE.PointLight(0xffffff, 0, 1);
  for (const l of [key, warm, side]) l.target = target;
  scene.add(target, key, warm, side, fill, spare);

  return {
    scene,
    update(u) {
      shared.uTime.value = u.time;
      gold.value = u.gold;
      motesUniforms.uEye.value.copy(u.eye);
      motesUniforms.uPixels.value = u.pixels * 0.5;
      bubbleUniforms.uBody.value.copy(u.body);
      bubbleUniforms.uOn.value = u.bubbles;
      bubbles.visible = u.bubbles > 0.01;
      target.position.copy(u.body);
      key.position.set(-2.4, 6, 1.6).add(u.body);
      side.position.set(-4, 0.5, 3).add(u.body);
      warm.position.subVectors(EMBER, u.body).normalize().multiplyScalar(6).add(u.body);
      warm.intensity = 9 / (1 + EMBER.distanceTo(u.body) * 0.34);
    },
  };
}
