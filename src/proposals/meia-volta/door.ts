/**
 * Half turn, the door of violet light: the one of the trip's last frame (image/exits.ts,
 * createExit with `next`), given a reveal. Two frames of light, one behind the other, with the
 * violet between them, so it reads as an opening with a depth when the camera moves past.
 */
import * as THREE from 'three';

export const DOOR = { width: 2.05, height: 4.05, deep: 0.62 };
export const VIOLET = new THREE.Color(0x8050ff);

const VERTEX = /* glsl */ `
varying vec2 p;
varying float vDeep;
void main() {
  p = position.xy;
  vDeep = uv.x;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

/** Distance to the frame's centre line: two jambs and a lintel, open into the water. */
const FRAME = /* glsl */ `
float frameAt(vec2 p, vec2 h) {
  vec2 q = vec2(abs(p.x), p.y) - h;
  return abs(length(max(q, 0.0)) + min(max(q.x, q.y), 0.0));
}`;

export function createDoor(): THREE.Group {
  const group = new THREE.Group();
  const half = new THREE.Vector2(DOOR.width / 2, DOOR.height);
  const frame = (size: THREE.Vector2, z: number, core: number, gain: number): THREE.Mesh => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(6, 9).translate(0, 2.4, z),
      new THREE.ShaderMaterial({
        uniforms: { uHalf: { value: size }, uCore: { value: core }, uGain: { value: gain } },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        forceSinglePass: true,
        blending: THREE.AdditiveBlending,
        vertexShader: VERTEX,
        fragmentShader: /* glsl */ `
uniform vec2 uHalf;
uniform float uCore, uGain;
varying vec2 p;
varying float vDeep;
${FRAME}
void main() {
  // A hand under the water, so the mirror's half meets this one without a gap.
  if (p.y < -0.07) discard;
  float d = frameAt(p, uHalf);
  float aa = max(0.002, fwidth(d));
  float core = 1.0 - smoothstep(uCore - aa, uCore + aa, d);
  float glow = 0.5 * exp(-max(d - uCore, 0.0) * 13.0) + 0.16 * exp(-d * 3.4);
  float edge = (1.0 - smoothstep(1.6, 2.9, abs(p.x))) * (1.0 - smoothstep(5.0, 6.8, p.y));
  vec3 c = vec3(1.25, 0.86, 1.6) * core + vec3(0.42, 0.16, 1.0) * glow * edge;
  gl_FragColor = vec4(c * uGain, 1.0);
}`,
      }),
    );
    mesh.renderOrder = 3;
    return mesh;
  };
  const inner = half.clone().multiply(new THREE.Vector2(0.62, 0.905));
  group.add(frame(inner, -DOOR.deep, 0.022, 0.8), frame(half, 0, 0.066, 1));

  // The reveal: jambs and soffit splayed between the two frames, violet, fading into the depth.
  const w = half.x;
  const h = half.y;
  const positions: number[] = [];
  const uvs: number[] = [];
  const quad = (a: readonly [number, number], b: readonly [number, number]): void => {
    const z = -DOOR.deep;
    const v = [
      [a[0], a[1], 0, 0],
      [b[0], b[1], 0, 0],
      [b[0] * 0.62, b[1] * 0.905, z, 1],
      [a[0], a[1], 0, 0],
      [b[0] * 0.62, b[1] * 0.905, z, 1],
      [a[0] * 0.62, a[1] * 0.905, z, 1],
    ];
    for (const [x = 0, y = 0, d = 0, t = 0] of v) {
      positions.push(x, y, d);
      uvs.push(t, 0);
    }
  };
  quad([-w, -2], [-w, h]);
  quad([-w, h], [w, h]);
  quad([w, h], [w, -2]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  const reveal = new THREE.Mesh(
    geometry,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      vertexShader: VERTEX,
      fragmentShader: /* glsl */ `
varying vec2 p;
varying float vDeep;
void main() {
  // A hand under the water, so the mirror's half meets this one without a gap.
  if (p.y < -0.07) discard;
  vec3 c = mix(vec3(0.56, 0.26, 1.0), vec3(0.3, 0.11, 0.66), vDeep);
  gl_FragColor = vec4(c, 0.86);
}`,
    }),
  );
  reveal.renderOrder = 2;
  group.add(reveal);
  return group;
}
