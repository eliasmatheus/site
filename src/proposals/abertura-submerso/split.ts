/**
 * One lens, half in the water. The air and the deep are two pictures from the same eye; this pass
 * joins them along the line where the sea meets the glass, and lays the water itself on the lower
 * one: its colour with depth, the shafts of light, and the surface seen from below.
 *
 * The line is not a wipe. The glass is a window a little ahead of the eye, and each pixel is in the
 * air or in the water by where its ray leaves that window, so the line falls through the frame as
 * the eye climbs, both pictures always agree on where things are, and the way back is the same.
 */
import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { SHARED_GLSL, EMBER } from './deep';

/** How far ahead of the eye the glass is (metres): about where he is, so the sea cuts both together. */
export const GLASS = { wide: 3.6, tall: 2.6 };
export const DROPS = 6;
const DEEP_NEAR = 0.15;
const DEEP_FAR = 140;

const FRAGMENT = /* glsl */ `
uniform sampler2D tAir, tDeep, tDepth, tSky, tWaves;
uniform mat4 uRay, uSkyM;
uniform vec3 uEye, uForward;
uniform vec4 uDrops[${DROPS}];
uniform float uGlass, uAspect, uHeight, uPitch, uWet, uHasAir, uHasDeep, uRim;
varying vec2 vUv;
${SHARED_GLSL}

const vec3 LIGHT = normalize(vec3(-.34, 1., .3));

vec3 rayAt(vec2 uv) {
  vec4 p = uRay * vec4(uv * 2. - 1., 1., 1.);
  return normalize(p.xyz / p.w);
}

float hash(vec2 p) {
  vec3 q = fract(p.xyx * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

// Rings left by the pointer: slopes on the surface.
vec2 rings(vec2 p) {
  vec2 s = vec2(0.);
  for (int i = 0; i < ${DROPS}; i++) {
    vec4 d = uDrops[i];
    if (d.w <= 0.) continue;
    vec2 q = p - d.xy;
    float r = length(q) + 1e-3;
    float front = r - d.z * 1.15;
    s += q / r * cos(front * 9.) * exp(-front * front * 3.4) * d.w / (1. + r * .5);
  }
  return s;
}

vec2 slopes(vec2 p, float dist) {
  vec2 a = texture2D(tWaves, p * .052 + vec2(.004, .0065) * uTime).rg - .5;
  vec2 b = texture2D(tWaves, vec2(p.y, -p.x) * .137 + vec2(-.012, .009) * uTime + a * .05).rg - .5;
  vec2 c = texture2D(tWaves, p * .41 + vec2(.03, -.02) * uTime + b * .06).rg - .5;
  return a * .42 + vec2(-b.y, b.x) * .62 + c * .55 / (1. + dist * .03) + rings(p) * .34;
}

// The colour of the water itself, looking along \`dir\` from depth \`y\`.
vec3 water(vec3 dir, float y) {
  float up = clamp(dir.y * .5 + .5, 0., 1.);
  float light = exp(min(0., y) * .1);
  vec3 low = vec3(.0016, .0062, .0125), high = vec3(.0125, .052, .08);
  vec3 c = mix(low, high, smoothstep(.2, .78, up) * light + .1 * light);
  // Under the sky's brightest cloud the sea is paler.
  c += vec3(.012, .034, .047) * pow(max(0., dot(dir, normalize(vec3(-.32, .8, -.62)))), 3.) * light;
  return c;
}

vec3 emberGlow(vec3 o, vec3 dir, float d) {
  // Light spreading in the water around a point: the closed form of its inverse square.
  vec3 q = uEmber - o;
  float b = dot(q, dir);
  float h = sqrt(max(.35, dot(q, q) - b * b));
  float g = (atan((d - b) / h) + atan(b / h)) / h;
  return vec3(1., .33, .07) * g * exp(-length(q) * .055);
}

vec3 surface(vec3 dir, float dist) {
  vec3 p = vec3(uEye.x, min(uEye.y, -.02), uEye.z) + dir * dist;
  vec2 s = slopes(p.xz, dist);
  float calm = 1. / (1. + dist * .018);
  // The face turned this way or that moves the ray's height: that is what tears the window's rim.
  float toward = dot(s, normalize(dir.xz));
  vec3 r = normalize(dir + vec3(s.x * .4, toward, s.y * .4) * .5 * calm);
  // The lines of the church tremble: a little of the swell, and short waves that break them.
  vec2 fine = texture2D(tWaves, p.xz * 1.23 + vec2(.05, -.04) * uTime).rg + texture2D(tWaves, p.zx * .57 - vec2(.03, .045) * uTime).rg - 1.;
  float cross_ = dot(fine, normalize(dir.xz));
  float shake = smoothstep(.0, .3, uRim) * .75 + .25;
  vec3 soft = normalize(dir + (vec3(s.x, toward, s.y) * .034 * calm + vec3(fine.x, cross_, fine.y) * .012) * shake);
  float rise = asin(clamp(r.y, 0., 1.));
  float open = smoothstep(-.012, .03, rise - uRim);
  // Past the rim the whole sky is folded in, the horizon at the rim itself.
  vec3 mirror = vec3(r.x, -abs(r.y), r.z);
  vec3 dark = water(mirror, -1.) * .7;
  float facet = dot(s, normalize(vec2(-.5, -.8)));
  // Faces turned away from the deep catch a little of the sky's light.
  dark *= .55 + 2.1 * smoothstep(-.12, .3, facet);
  dark += vec3(.03, .062, .083) * smoothstep(.16, .36, facet) * calm;
  dark += emberGlow(p, mirror, 30.) * (.012 + .05 * smoothstep(0., .3, facet));
  vec3 col = dark;
  if (open > .001) {
    // The window's foot stays on the summit all the way up (render): at the surface what is seen
    // through it is where it stands in the air, so the church is one, below and above the line.
    float open_ = uRim / .43;
    float air = max(.001, (asin(clamp(soft.y, 0., 1.)) - uRim) * mix(1., 1.5, open_) + .02 * open_);
    vec2 flat_ = normalize(soft.xz);
    vec3 a = vec3(flat_.x * cos(air), sin(air), flat_.y * cos(air));
    vec4 q = uSkyM * vec4(a, 0.);
    vec2 uv = q.xy / max(1e-3, q.w) * .5 + .5;
    vec2 in_ = smoothstep(vec2(0.), vec2(.06), uv) * smoothstep(vec2(0.), vec2(.06), 1. - uv);
    vec3 sky = texture2D(tSky, clamp(uv, .002, .998)).rgb;
    float lum = dot(sky, vec3(.3, .55, .15));
    // Paler from the deep; near the top it is already the sky he will come out to.
    float under = smoothstep(.9, 5.4, -uEye.y);
    // Water takes the red out of the sky, not out of the lines of light.
    sky = mix(sky * vec3(.78, .95, 1.02) * mix(1.3, 4.5, under) + vec3(.022, .038, .05) * under, sky * mix(1.05, 1.15, under) * (1. + .5 * under * cross_), smoothstep(.25, .8, lum));
    sky = mix(vec3(.05, .1, .15), sky, in_.x * in_.y);
    // Bright where the night is, over the church; the window falls to the dark around it.
    vec2 off = (uv - vec2(.44, .32)) * vec2(1.7, 1.25);
    sky = mix(sky, vec3(.006, .017, .032) + sky * .22, under * smoothstep(.2, .7, length(off)) * (1. - smoothstep(.25, .8, lum)));
    sky *= .8 + 2.3 * clamp(facet, -.25, .5);
    col = mix(dark, sky, open);
  }
  return col;
}

vec3 deep(vec2 uv, vec3 dir) {
  float z = texture2D(tDepth, uv).r;
  vec3 c = texture2D(tDeep, uv).rgb;
  float d = z >= .99999 ? 200. :
    ${(DEEP_NEAR * DEEP_FAR).toFixed(3)} / (${DEEP_FAR.toFixed(1)} - z * ${(DEEP_FAR - DEEP_NEAR).toFixed(3)}) / max(.05, dot(dir, uForward));
  // With the eye above the sea, the water starts where the ray goes in.
  vec3 o = uEye;
  if (o.y > -.02) {
    float s = min(uGlass * 1.2, (o.y + .02) / max(1e-3, -dir.y));
    o += dir * s;
    o.y = min(o.y, -.02);
    d = max(0., d - s);
  }
  float y = o.y;
  if (dir.y > 1e-4) {
    float s = -y / dir.y;
    if (s < d) { d = s; c = surface(dir, s); }
  }
  // Red goes first, then green.
  vec3 fade = exp(-d * vec3(.085, .05, .042));
  float mid = y + dir.y * min(d, 9.) * .5;
  vec3 fog = water(dir, mid);
  vec3 col = c * fade + fog * (1. - exp(-d * .062));
  // The shafts: the net of light, followed up each step to the surface it came through.
  float end = min(d, 24.);
  float jitter = hash(gl_FragCoord.xy + fract(uTime * .37) * 61.);
  float cold = 0., warm = 0.;
  // Around the footing's light the steps are spread by the angle it sees them at, so its glow is
  // smooth with few of them (and little of the grain that hides them, SOFT).
  vec3 toE = uEmber - o;
  float along = dot(toE, dir);
  float off = sqrt(max(1e-3, dot(toE, toE) - along * along) + 14.);
  float a0 = atan(-along / off), a1 = atan((end - along) / off);
  for (int i = 0; i < STEPS; i++) {
    float u = (float(i) + jitter) / float(STEPS);
    float s = u * u * end;
    vec3 q = o + dir * s;
    float w = 2. * sqrt(s / end + .001);
    vec2 top = q.xz - LIGHT.xz / LIGHT.y * q.y;
    float beam = texture2D(tCaustic, top * .036 + vec2(.003, .002) * uTime, 1.5).r;
    cold += w * smoothstep(.16, .5, beam) * exp(q.y * .16 - s * .05);
    s = along + off * tan(mix(a0, a1, (float(i) + mix(.5, jitter, SOFT)) / float(STEPS)));
    vec3 e = o + dir * s - uEmber;
    vec2 fan = (e.xz + vec2(0., -2.)) / (4.2 - e.y);
    float ray = smoothstep(.13, .33, texture2D(tCaustic, fan * .5 + vec2(.002, -.0015) * uTime, RAYS).r);
    warm += (.1 + 1.9 * ray * ray) * exp(-length(e) * .3 - s * .03);
  }
  float per = end / float(STEPS);
  col += vec3(.026, .078, .1) * cold * per * .09;
  col += vec3(1., .35, .07) * warm * 14. * (a1 - a0) / off / float(STEPS) * .078;
  col += emberGlow(o, dir, d) * .009;
  return col;
}

void main() {
  vec2 uv = vUv;
  vec3 dir = rayAt(uv);
  vec2 n = uv * 2. - 1.;
  // Where this ray leaves the glass: metres above the sea there.
  float lean = dir.y / max(.2, mix(length(dir.xz), dot(dir.xz, normalize(uForward.xz)), .62));
  vec2 port = uEye.xz + normalize(dir.xz) * uGlass;
  float side = n.x * min(1.6, uAspect);
  float t = uTime;
  float wave = .02 * sin(side * 2.1 + t * .8) + .012 * sin(side * 4.7 - t * 1.23 + 1.) + .006 * sin(side * 11. + t * 2.1);
  wave += rings(port).x * .07;
  // The sea climbs the glass a little towards its edges, and the glass is round.
  wave += .075 * side * side - .03;
  float m = uEye.y + uGlass * lean - wave;
  float px = 2. * uGlass * uPitch / uHeight;
  vec3 col = vec3(0.);
  float air = uHasAir > .5 ? (uHasDeep > .5 ? smoothstep(-px, px, m) : 1.) : 0.;
  // The lip of water held against the glass: a thin wedge that bends what is behind it.
  float lip = .014;
  float in_ = -m / lip;
  float above = m / lip;
  if (air < .999) {
    vec2 q = uv;
    float bend = exp(-max(0., in_) * 1.15);
    q.y -= bend * .009 * uHasAir;
    q.x += bend * .004 * sin(side * 31. + t) * uHasAir;
    vec3 d2 = rayAt(q);
    col = deep(clamp(q, .001, .999), d2);
    if (uHasAir > .5) {
      // Light caught in the lip: the sky's grey blue on top, then the dark of the fold.
      vec3 glow = texture2D(tAir, vec2(uv.x, min(.995, uv.y + .05 + .02 * sin(side * 9.)))).rgb;
      col *= 1. - .18 * exp(-pow((in_ - 1.5) * 1.1, 2.));
      // Broken by the waves that touch the glass, so it is never one drawn line.
      float broken = smoothstep(-.1, .22, texture2D(tWaves, vec2(side * .31 + t * .02, t * .031)).r - .5 + wave);
      col += (glow * .6 + vec3(.012, .026, .036)) * broken * exp(-pow((in_ - .5) * 1.9, 2.));
    }
  }
  if (air > .001) {
    vec2 q = uv;
    // Just out of the water a film still runs down the glass.
    float film = exp(-max(0., above) * .1) * uWet;
    vec2 f = texture2D(tWaves, vec2(uv.x * 1.7 * uAspect, uv.y * .55 + t * .05)).rg - .5;
    q += f * film * vec2(.016, .03);
    q.y += exp(-max(0., above) * 1.1) * .007 * uHasDeep;
    vec3 a = texture2D(tAir, clamp(q, .001, .999)).rgb;
    a *= 1. - .1 * exp(-max(0., above) * 2.4) * uHasDeep;
    col = mix(col, a, air);
  }
  gl_FragColor = vec4(col, 1.);
}`;

/** Where the summit's top is (deep.ts), seen from the eye: the foot of the window rests on it. */
const CREST = { y: -0.2, z: -30.3 };
export function rimAt(eye: THREE.Vector3): number {
  const up = Math.atan2(CREST.y - eye.y, eye.z - CREST.z);
  return THREE.MathUtils.clamp(up, 0, 0.43);
}

export interface SplitState {
  time: number;
  /** 0 to 1: how wet the glass still is. */
  wet: number;
}

export class SplitPass extends Pass {
  readonly drops = Array.from({ length: DROPS }, () => new THREE.Vector4());
  readonly deepCamera = new THREE.PerspectiveCamera();
  readonly state: SplitState = { time: 0, wet: 0 };
  hasAir = true;
  hasDeep = true;
  private readonly air: THREE.WebGLRenderTarget;
  private readonly deep: THREE.WebGLRenderTarget;
  private readonly sky: THREE.WebGLRenderTarget;
  private readonly skyCamera = new THREE.PerspectiveCamera();
  private readonly quad: FullScreenQuad;
  private readonly material: THREE.ShaderMaterial;
  private skyAge = 0;

  constructor(
    private readonly o: {
      scene: THREE.Scene;
      camera: THREE.PerspectiveCamera;
      deep: THREE.Scene;
      mobile: boolean;
      waves: THREE.Texture;
      caustic: THREE.Texture;
      /** Him: he is drawn in whichever picture is being made. */
      him: THREE.Object3D;
      /** Hidden from the picture of the sky the surface bends (the sea itself). */
      sea: THREE.Object3D;
      /** Lets the sky follow the camera that is about to draw it. */
      aimSky(camera: THREE.PerspectiveCamera): void;
    },
  ) {
    super();
    this.needsSwap = false;
    const samples = o.mobile ? 2 : 4;
    const type = THREE.HalfFloatType;
    this.air = new THREE.WebGLRenderTarget(2, 2, { type, samples });
    this.deep = new THREE.WebGLRenderTarget(2, 2, { type, samples });
    this.deep.depthTexture = new THREE.DepthTexture(2, 2, THREE.UnsignedIntType);
    this.sky = new THREE.WebGLRenderTarget(o.mobile ? 1024 : 2048, o.mobile ? 512 : 820, {
      type,
      samples,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
    });
    this.material = new THREE.ShaderMaterial({
      defines: {
        STEPS: 8,
        SOFT: o.mobile ? '0.7' : '0.6',
        RAYS: o.mobile ? '3.' : '3.6',
      },
      depthTest: false,
      depthWrite: false,
      vertexShader:
        'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: FRAGMENT,
      uniforms: {
        tAir: { value: this.air.texture },
        tDeep: { value: this.deep.texture },
        tDepth: { value: this.deep.depthTexture },
        tSky: { value: this.sky.texture },
        tWaves: { value: o.waves },
        tCaustic: { value: o.caustic },
        uRay: { value: new THREE.Matrix4() },
        uSkyM: { value: new THREE.Matrix4() },
        uEye: { value: new THREE.Vector3() },
        uForward: { value: new THREE.Vector3() },
        uEmber: { value: EMBER },
        uDrops: { value: this.drops },
        uAspect: { value: 1 },
        uGlass: { value: GLASS.wide },
        uHeight: { value: 900 },
        uPitch: { value: 0.5 },
        uWet: { value: 0 },
        uHasAir: { value: 1 },
        uHasDeep: { value: 1 },
        uRim: { value: 0.43 },
        uTime: { value: 0 },
      },
    });
    this.quad = new FullScreenQuad(this.material);
  }

  override setSize(w: number, h: number): void {
    this.air.setSize(w, h);
    this.deep.setSize(w, h);
    this.set('uAspect', w / h);
    this.set('uHeight', h);
    this.set('uGlass', w < h ? GLASS.tall : GLASS.wide);
  }

  private set(name: string, value: number): void {
    const u = this.material.uniforms[name];
    if (u) u.value = value;
  }

  /** The sky and the church as they stand over the water: a wide, low frame from the surface. */
  private drawSky(renderer: THREE.WebGLRenderer): void {
    const { camera, scene, sea, aimSky } = this.o;
    const c = this.skyCamera;
    c.position.set(camera.position.x, 0.25, camera.position.z);
    const f = camera.getWorldDirection(new THREE.Vector3());
    c.rotation.set(0, Math.atan2(-f.x, -f.z), 0);
    const near = 0.2;
    const side = 1.75 * near;
    c.projectionMatrix.makePerspective(-side, side, 1.3 * near, -0.1 * near, near, 2200);
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    c.updateMatrixWorld(true);
    (this.material.uniforms['uSkyM']?.value as THREE.Matrix4)
      .copy(c.matrixWorldInverse)
      .premultiply(c.projectionMatrix);
    const was = sea.visible;
    sea.visible = false;
    aimSky(c);
    renderer.setRenderTarget(this.sky);
    renderer.clear();
    renderer.render(scene, c);
    aimSky(camera);
    sea.visible = was;
  }

  override render(
    renderer: THREE.WebGLRenderer,
    _write: THREE.WebGLRenderTarget,
    read: THREE.WebGLRenderTarget,
  ): void {
    const { scene, camera, deep, him, mobile } = this.o;
    const auto = renderer.autoClear;
    renderer.autoClear = true;
    // In the open air this is the journey's own render pass, nothing added.
    if (!this.hasDeep) {
      scene.add(him);
      renderer.setRenderTarget(read);
      renderer.render(scene, camera);
      renderer.autoClear = auto;
      return;
    }
    deep.add(him);
    // With the eye out of the water nothing under the line looks up through the surface.
    if (camera.position.y < 0.05 && this.skyAge-- <= 0) {
      this.drawSky(renderer);
      this.skyAge = mobile ? 2 : 1;
    }
    const d = this.deepCamera;
    d.position.copy(camera.position);
    d.quaternion.copy(camera.quaternion);
    d.fov = camera.fov;
    d.aspect = camera.aspect;
    d.near = DEEP_NEAR;
    d.far = DEEP_FAR;
    d.updateProjectionMatrix();
    d.updateMatrixWorld(true);
    // Each picture is only drawn on its own side of the line, and a tenth of the frame past it.
    const h = this.air.height;
    const w = this.air.width;
    const heading = camera.getWorldDirection(new THREE.Vector3());
    const pitch = Math.asin(heading.y);
    const half = Math.tan((camera.fov * Math.PI) / 360);
    const glass = this.material.uniforms['uGlass']?.value as number;
    const row = (wave: number): number =>
      0.5 + Math.tan(Math.atan((wave - camera.position.y) / glass) - pitch) / half / 2;
    const cut = this.hasAir;
    const from = Math.floor(THREE.MathUtils.clamp(row(-0.1) - 0.1, 0, 1) * h);
    const to = Math.ceil(THREE.MathUtils.clamp(row(0.24) + 0.1, 0, 1) * h);
    this.deep.scissorTest = this.air.scissorTest = cut;
    this.deep.scissor.set(0, 0, w, to);
    this.air.scissor.set(0, from, w, h - from);
    renderer.setRenderTarget(this.deep);
    renderer.render(deep, d);
    scene.add(him);
    if (this.hasAir) {
      renderer.setRenderTarget(this.air);
      renderer.render(scene, camera);
    }
    const u = this.material.uniforms;
    // Directions only: the eye's place is taken out.
    const spin = new THREE.Matrix4().makeRotationFromQuaternion(camera.quaternion);
    (u['uRay']?.value as THREE.Matrix4).copy(spin).multiply(d.projectionMatrixInverse);
    (u['uEye']?.value as THREE.Vector3).copy(camera.position);
    camera.getWorldDirection(u['uForward']?.value as THREE.Vector3);
    this.set('uPitch', Math.tan((camera.fov * Math.PI) / 360));
    this.set('uWet', this.state.wet);
    this.set('uTime', this.state.time);
    this.set('uHasAir', this.hasAir ? 1 : 0);
    this.set('uHasDeep', 1);
    this.set('uRim', rimAt(camera.position));
    renderer.setRenderTarget(read);
    this.quad.render(renderer);
    renderer.autoClear = auto;
  }
}
