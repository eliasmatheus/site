/**
 * The light trail: what a long exposure records when someone walks through the dark with a lamp.
 * It is drawn ahead of time from the poses he will take (flight.ts), as one tube, and revealed up
 * to where he is, so scrolling back rewinds it. Each stretch keeps the colour his light had there
 * (core/bands.ts): the photograph at the end is those bands side by side.
 */
import * as THREE from 'three';
import { bandAt, bandTexture } from './bands';
import { newPose, poseAt, KNOT_COUNT } from './flight';
import { knotIndex } from './journey';

const VERTEX = /* glsl */ `
varying float vK;
varying vec3 vWorld;
varying float vSwell;
uniform float uFrom, uTo, uHead, uSwell, uSwellFrom, uSwellTo;
void main() {
  vK = mix(uFrom, uTo, uv.x);
  // In the bay the turns he has already made stand out, a hand thick, for him to cross again.
  float older = smoothstep(uHead - 0.25, uHead - 0.6, vK);
  float inBay = smoothstep(uSwellFrom, uSwellFrom + 0.3, vK) * smoothstep(uSwellTo, uSwellTo - 0.3, vK);
  vSwell = uSwell * older * inBay;
  vec3 p = position + normal * 0.06 * vSwell;
  vec4 w = modelMatrix * vec4(p, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAGMENT = /* glsl */ `
uniform float uHead, uFrom, uTo, uClickK, uColour, uFogDensity, uGain, uTime;
uniform vec3 uFogColor, uBody;
uniform float uBayGone, uSwellTo, uAdGone, uShort;
uniform sampler2D uBands;
varying float vK;
varying vec3 vWorld;
varying float vSwell;
float h1(float x) { return fract(sin(x * 91.7) * 43758.5453); }
float n1(float x) { float i = floor(x); float f = fract(x); return mix(h1(i), h1(i + 1.0), f * f * (3.0 - 2.0 * f)); }
void main() {
  if (vK > uHead) discard;
  float start = smoothstep(uFrom, uFrom + 0.35, vK);
  float head = smoothstep(uHead, uHead - 0.04, vK);
  // A hand-held light is never even: it breathes along the line.
  float breath = 0.72 + 0.28 * n1(vK * 38.0) + 0.12 * n1(vK * 140.0);
  // The newest part of the line glows hottest.
  float hot = 1.0 + 0.6 * exp(-(uHead - vK) * 3.0);
  // The colour he had there; from the click on, the light is fuller.
  vec3 band = texture2D(uBands, vec2((vK - uFrom) / (uTo - uFrom), 0.5)).rgb;
  float coloured = smoothstep(uClickK, uClickK + 0.15, vK) * uColour;
  vec3 col = band * (1.0 + 0.6 * coloured);
  float a = start * head * breath * hot * uGain * (1.0 + 2.5 * vSwell);
  float fd = length(cameraPosition - vWorld);
  float fog = exp(-(uFogDensity * fd * 0.8) * (uFogDensity * fd * 0.8));
  // Close to the lens a thin line would turn into a bar of light: let it go.
  fog *= smoothstep(0.8, 9.0, fd);
  // Never from his body: the light is a line behind him, a few metres out, not a tail.
  fog *= smoothstep(1.6, 4.0, distance(vWorld, uBody));
  // At the ad's place the turns of the bay are behind him: they leave the frame.
  fog *= 1.0 - uBayGone * smoothstep(uSwellTo - 0.2, uSwellTo - 0.6, vK);
  // At the ad's place only the newest stretch is left: no line across the frame.
  fog *= 1.0 - uAdGone * smoothstep(uHead - 0.35, uHead - 0.7, vK);
  // The dive to the bridge: no tail, or his way down reads as a laser in the sky.
  fog *= 1.0 - uShort * smoothstep(uHead - 0.005, uHead - 0.03, vK);
  gl_FragColor = vec4(col * a * fog, 1.0);
}`;

/**
 * The whole exposure, for whoever draws it again (the reflection on the way down, image/, Astra):
 * the path of his light from where it starts to the end of the trip, its colours, and how long the
 * visitor stayed at each place of it. Read only; nothing here is to be disposed by the reader.
 */
export interface Exposure {
  /** The knots the trail covers: sample `i` of `count` sits at `from + (to - from) * i / (count - 1)`. */
  from: number;
  to: number;
  count: number;
  /** The path of the light, world metres, one point per sample. */
  points: readonly THREE.Vector3[];
  /** The same path as the curve the tube is drawn along (`getPoint(u)`, u from 0 to 1). */
  curve: THREE.Curve<THREE.Vector3>;
  /** The tube itself (uv.x along the trail, 0 to 1). */
  geometry: THREE.BufferGeometry;
  /** The colour bands along the trail, 1 texel high, u from 0 (from) to 1 (to). Linear colour. */
  bands: THREE.Texture;
  /** Seconds the visitor spent at each sample, this visit (grows as they fly). */
  dwell: Float32Array;
  /**
   * `dwell` as a 1 texel high texture, normalised to the longest stay (red, 0 to 1), refreshed
   * twice a second. Brighter where he lingered: the turns by the stone, the corner of the board.
   */
  dwellTexture: THREE.DataTexture;
  /** Where the head of the light is now (knot). */
  head: number;
}

export interface Trail {
  object: THREE.Object3D;
  exposure: Exposure;
  update(o: {
    /** Where he is (knot) and the frame's seconds: the dwell is counted from them. */
    k: number;
    /** His waist (world): the line fades out before it reaches him. */
    body: THREE.Vector3;
    dt: number;
    /** The whole exposure seen from far: a hairline that keeps one pixel at any distance. */
    wide: number;
    head: number;
    colour: number;
    fogDensity: number;
    fogColor: THREE.Color;
    gain: number;
    time: number;
    /** The head of the light on its own, ahead of him (the AI scale): a spark where it is. */
    spark: number;
  }): void;
}

/** The trail starts once the helmet is on and the shutter open. */
const FROM = 0.6;
/** Where the light turns to colour (just after the click's stop). */
export const CLICK_K = knotIndex('click') + 0.12;

export function createTrail(lampLocal: THREE.Vector3, mobile: boolean): Trail {
  const pose = newPose();
  const pts: THREE.Vector3[] = [];
  const to = KNOT_COUNT - 1;
  const steps = 700;
  const off = new THREE.Vector3();
  for (let i = 0; i <= steps; i++) {
    const k = FROM + ((to - FROM) * i) / steps;
    poseAt(k, pose);
    off.copy(lampLocal).applyQuaternion(pose.quat);
    pts.push(pose.pos.clone().add(off));
  }
  // Parametrised by sample, not by length: uv.x along the tube is then linear in the knot
  // position, which the shader turns back into `k`.
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  curve.getPointAt = (u, target) => curve.getPoint(u, target);
  curve.getTangentAt = (u, target) => curve.getTangent(u, target);
  const geo = new THREE.TubeGeometry(curve, mobile ? 1800 : 3000, 0.012, 5, false);
  const uniforms = {
    uHead: { value: 0 },
    uFrom: { value: FROM },
    uTo: { value: to },
    uClickK: { value: CLICK_K },
    uColour: { value: 0 },
    uFogDensity: { value: 0 },
    uGain: { value: 1 },
    uTime: { value: 0 },
    uFogColor: { value: new THREE.Color() },
    uBody: { value: new THREE.Vector3() },
    uBayGone: { value: 0 },
    uAdGone: { value: 0 },
    uShort: { value: 0 },
    uBands: { value: bandTexture(FROM, to) },
    uSwell: { value: 0 },
    uSwellFrom: { value: knotIndex('bay') - 0.4 },
    uSwellTo: { value: knotIndex('shore') + 0.2 },
  };
  const kBay = knotIndex('bay');
  const kShore = knotIndex('shore');
  const kClickT = knotIndex('click');
  const kDawnT = knotIndex('dawn');
  const kPhotoT = knotIndex('photograph');
  const kTestT = knotIndex('test');
  const kDescendT = knotIndex('descend');
  const kOutT = knotIndex('rebuildOut');
  const kThreadT = knotIndex('thread');
  const mesh = new THREE.Mesh(
    geo,
    new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  // The same path as a line, for the photograph, where the tube would be thinner than a pixel.
  const lg = new THREE.BufferGeometry().setFromPoints(pts);
  lg.setAttribute(
    'uv',
    new THREE.Float32BufferAttribute(
      pts.flatMap((_, i) => [i / steps, 0]),
      2,
    ),
  );
  const lineUniforms = { ...uniforms, uGain: { value: 0 } };
  const line = new THREE.Line(
    lg,
    new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: lineUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  line.frustumCulled = false;
  line.renderOrder = 4;
  // The spark: the head of the light when it runs on without him.
  const glow = document.createElement('canvas');
  glow.width = glow.height = 64;
  const g2 = glow.getContext('2d');
  if (g2) {
    const rg = g2.createRadialGradient(32, 32, 0, 32, 32, 32);
    rg.addColorStop(0, 'rgba(255,255,255,1)');
    rg.addColorStop(0.25, 'rgba(255,255,255,0.35)');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    g2.fillStyle = rg;
    g2.fillRect(0, 0, 64, 64);
  }
  const sparkMat = new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(glow),
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const spark = new THREE.Sprite(sparkMat);
  spark.renderOrder = 5;
  const sparkColour = new THREE.Color();
  const object = new THREE.Group();
  object.add(mesh, line, spark);
  const count = steps + 1;
  const dwell = new Float32Array(count);
  const dwellData = new Uint8Array(count * 4);
  const dwellTexture = new THREE.DataTexture(dwellData, count, 1, THREE.RGBAFormat);
  dwellTexture.magFilter = THREE.LinearFilter;
  dwellTexture.minFilter = THREE.LinearFilter;
  dwellTexture.wrapS = THREE.ClampToEdgeWrapping;
  dwellTexture.needsUpdate = true;
  let dwellAge = 0;
  const exposure: Exposure = {
    from: FROM,
    to,
    count,
    points: pts,
    curve,
    geometry: geo,
    bands: uniforms.uBands.value,
    dwell,
    dwellTexture,
    head: 0,
  };
  return {
    object,
    exposure,
    update(o) {
      exposure.head = o.head;
      uniforms.uBody.value.copy(o.body);
      // Gone before the tide, not after it: at the shore the camera flies back through the bay's
      // turns, and one of them crossed the frame as a thick white bar (s 0.36; Opus, 21/12).
      uniforms.uBayGone.value = THREE.MathUtils.smoothstep(o.k, kShore - 0.7, kShore - 0.1);
      // Also before the black hole: no golden line of the old way crossing the frame.
      uniforms.uAdGone.value = Math.max(
        THREE.MathUtils.smoothstep(o.k, kShore - 0.6, kShore) *
          (1 - THREE.MathUtils.smoothstep(o.k, kClickT, kClickT + 0.4)),
        THREE.MathUtils.smoothstep(o.k, kDawnT - 1, kDawnT - 0.5) *
          (1 - THREE.MathUtils.smoothstep(o.k, kPhotoT + 0.5, kPhotoT + 1)),
        // Down at the bridge the way up to No net would hang over it as a straight line in the
        // sky (read as a laser): only the newest stretch, until he rises again on the thread.
        THREE.MathUtils.smoothstep(o.k, kTestT + 0.2, kDescendT) *
          (1 - THREE.MathUtils.smoothstep(o.k, kOutT, kThreadT + 0.3)),
      );
      uniforms.uShort.value =
        THREE.MathUtils.smoothstep(o.k, kTestT + 0.1, kTestT + 0.4) *
        (1 - THREE.MathUtils.smoothstep(o.k, kOutT - 0.3, kOutT + 0.2));
      // The bay's old turns stand out while he is there, and thin again as the tide comes in.
      uniforms.uSwell.value =
        THREE.MathUtils.smoothstep(o.k, kBay - 0.2, kBay + 0.4) *
        (1 - THREE.MathUtils.smoothstep(o.k, kShore - 0.8, kShore - 0.1));
      const i = Math.round(((o.k - FROM) / (to - FROM)) * (count - 1));
      if (i >= 0 && i < count) dwell[i] = (dwell[i] ?? 0) + o.dt;
      dwellAge += o.dt;
      if (dwellAge > 0.5) {
        dwellAge = 0;
        let most = 1e-3;
        for (const v of dwell) most = Math.max(most, v);
        for (let j = 0; j < count; j++) {
          const v = Math.round(((dwell[j] ?? 0) / most) * 255);
          dwellData[j * 4] = v;
          dwellData[j * 4 + 3] = 255;
        }
        dwellTexture.needsUpdate = true;
      }
      spark.visible = o.spark > 0.01;
      if (spark.visible) {
        curve.getPoint(THREE.MathUtils.clamp((o.head - FROM) / (to - FROM), 0, 1), spark.position);
        bandAt(o.head, sparkColour);
        sparkMat.color.copy(sparkColour).multiplyScalar(2.2 * o.spark);
        spark.scale.setScalar(1.1 + 0.25 * Math.sin(o.time * 9));
      }
      lineUniforms.uGain.value = o.gain * 2.2 * o.wide;
      line.visible = o.wide > 0.01;
      uniforms.uHead.value = o.head;
      uniforms.uColour.value = o.colour;
      uniforms.uFogDensity.value = o.fogDensity;
      uniforms.uFogColor.value.copy(o.fogColor);
      uniforms.uGain.value = o.gain;
      uniforms.uTime.value = o.time;
      mesh.visible = o.head > FROM;
    },
  };
}
