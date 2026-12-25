/**
 * The clouds of the climb, by Cloud Lab itself (vendor/cloud-lab, Lovis Odin, MIT): two stills
 * of its sea of clouds, made once at the gate, then shown behind everything as a backdrop fixed to
 * the world's directions. First among the towers as he rises, open sky above; then the deck from
 * above, backlit by the eclipse. Its own WebGL context is used for the bake and let go right
 * after, so in flight the clouds cost one textured pass, on a phone as on a desktop.
 *
 * Only where there is cloud is drawn (the engine's last pass leaves its cover in alpha): the sky,
 * the eclipse and the sun stay Astra's (image/sky.ts).
 *
 * Owner: Opus.
 */
import * as THREE from 'three';

/** One still: its texture, and the camera it was taken with (pitch, vertical fov, aspect). */
interface Still {
  texture: THREE.Texture;
  pitch: number;
  fov: number;
  aspect: number;
}

export interface CloudSea {
  climb: Still;
  above: Still;
}

/**
 * The light of the stills comes from where the eclipse burns above the deck (image/sky.ts,
 * sunbreak (0.38, 0.27, -1)), in the engine's frame: the world's -z is its +Z, x stays x.
 */
const SUN_BEARING = 20.8;
const SUN_ELEVATION = 14.2;

/** Makes the two stills; null if the engine cannot run here (the climb then keeps cumulus.ts). */
export async function bakeCloudSea(mobile: boolean): Promise<CloudSea | null> {
  try {
    const lab = await import('../vendor/cloud-lab/index.mjs');
    const canvas = document.createElement('canvas');
    canvas.width = mobile ? 1280 : 1920;
    canvas.height = mobile ? 720 : 1080;
    const renderer = await lab.createCloudRenderer(canvas);
    const passes = mobile ? 3 : 6;
    const aspect = canvas.width / canvas.height;
    const take = (pos: [number, number, number], pitch: number, fov: number): Still => {
      const state = lab.scene({ cloud: 'sea', lighting: 'gold', seed: 18 });
      state.bearing = SUN_BEARING;
      state.elevation = SUN_ELEVATION;
      renderer.still(state, { position: pos, yaw: 0, pitch, fov }, 12, passes);
      // Copied out before the next still overwrites the canvas.
      const copy = document.createElement('canvas');
      copy.width = canvas.width;
      copy.height = canvas.height;
      copy.getContext('2d')?.drawImage(canvas, 0, 0);
      const texture = new THREE.CanvasTexture(copy);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.minFilter = THREE.LinearFilter;
      texture.generateMipmaps = false;
      return { texture, pitch, fov, aspect };
    };
    // A task between the steps: each still is a long GPU wait, and a tap at the gate answers
    // between them, not after both.
    const pause = (): Promise<void> => new Promise((done) => setTimeout(done, 0));
    await pause();
    const climb = take([0, 2.6, -6], 0.18, 74);
    await pause();
    const above = take([0, 2.9, -6], 0.12, 74);
    // The lab's context is let go later, once its GPU work is long done: released at once, it
    // waits for the stills to finish, a long block at the gate.
    window.setTimeout(() => {
      renderer.dispose();
      canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
    }, 4000);
    return { climb, above };
  } catch {
    return null;
  }
}

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy * 2.0, 1.0, 1.0);
}`;

const FRAGMENT = /* glsl */ `
uniform sampler2D uClimb, uAbove;
uniform mat4 uInvViewProj;
uniform vec3 uCam;
uniform vec4 uClimbCam, uAboveCam;
uniform float uMix, uOpacity, uDrift, uRise;
varying vec2 vUv;

// Where a world direction falls in a still: x, y in 0..1, and how far inside its frame it is.
vec4 inStill(vec3 d, vec4 cam) {
  // The engine's frame: world -z is its forward, x stays x; then its camera's pitch.
  vec3 c = vec3(d.x, d.y, -d.z);
  float cp = cos(cam.x), sp = sin(cam.x);
  vec3 f = vec3(0.0, sp, cp);
  vec3 u = vec3(0.0, cp, -sp);
  float z = dot(c, f);
  if (z <= 0.01) return vec4(0.0);
  float t = tan(cam.y * 0.5);
  vec2 ndc = vec2(c.x / z / (t * cam.z), dot(c, u) / z / t);
  vec2 uv = ndc * 0.5 + 0.5;
  // Below the horizon the deck never ends: the still's edges are held, not faded.
  float edge = smoothstep(1.0, 0.92, uv.y);
  return vec4(clamp(uv, vec2(0.002), vec2(0.998)), edge, 1.0);
}

void main() {
  vec4 near = uInvViewProj * vec4(vUv * 2.0 - 1.0, -1.0, 1.0);
  vec4 far = uInvViewProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec3 d = normalize(far.xyz / far.w - near.xyz / near.w);
  vec4 a = inStill(d, uClimbCam);
  vec4 b = inStill(d, uAboveCam);
  // The deck sinks as he rises, and drifts: never wallpaper.
  vec2 move = vec2(uDrift, -uRise);
  vec4 ca = texture2D(uClimb, clamp(a.xy + move * 1.4, 0.002, 0.998)) * a.z;
  vec4 cb = texture2D(uAbove, clamp(b.xy + move, 0.002, 0.998)) * b.z;
  vec4 c = mix(ca * a.w, cb * b.w, uMix);
  // Above the horizon the sky, the eclipse and the sun are the site's: only cloud below it.
  c *= 1.0 - smoothstep(0.03, 0.09, d.y);
  // Straight alpha in, premultiplied out.
  gl_FragColor = vec4(c.rgb * c.a, c.a) * uOpacity;
}`;

export interface CloudBackdrop {
  object: THREE.Object3D;
  update(o: { camera: THREE.PerspectiveCamera; opacity: number; mix: number; time: number }): void;
}

/** The backdrop for two stills, drawn right after the sky; `mix` 0 is the climb, 1 above. */
export function createCloudBackdrop(sea: CloudSea): CloudBackdrop {
  const camOf = (s: Still): THREE.Vector4 =>
    new THREE.Vector4(s.pitch, THREE.MathUtils.degToRad(s.fov), s.aspect, 0);
  const uniforms = {
    uClimb: { value: sea.climb.texture },
    uAbove: { value: sea.above.texture },
    uInvViewProj: { value: new THREE.Matrix4() },
    uCam: { value: new THREE.Vector3() },
    uClimbCam: { value: camOf(sea.climb) },
    uAboveCam: { value: camOf(sea.above) },
    uMix: { value: 0 },
    uOpacity: { value: 0 },
    uDrift: { value: 0 },
    uRise: { value: 0 },
  };
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      depthTest: false,
      depthWrite: false,
      // Opaque list, right after the sky (-2) and the stars (-1): he is drawn over it.
      transparent: false,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = -0.5;
  const viewProj = new THREE.Matrix4();
  return {
    object: mesh,
    update({ camera, opacity, mix, time }) {
      mesh.visible = opacity > 0.003;
      uniforms.uOpacity.value = opacity;
      if (!mesh.visible) return;
      viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      uniforms.uInvViewProj.value.copy(viewProj).invert();
      uniforms.uMix.value = mix;
      // The deck drifts, very slowly: never a frozen picture.
      uniforms.uDrift.value = 0.035 * Math.sin(time * 0.05);
      uniforms.uRise.value = THREE.MathUtils.clamp((camera.position.y - 100) * 0.0016, -0.06, 0.08);
    },
  };
}
