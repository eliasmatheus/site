/**
 * Elias's face on the astronaut, for the portrait without the helmet. The head (head/head.json) and
 * its two textures are in the repository by Elias's decision of 2026-12-19, for the proposal only:
 * they are imported here, so only this route downloads them. If any of them fails to load this
 * returns null and the trip starts and ends with the helmet on.
 *
 * The method is the face track's study (reference/handoff/2026-12-18-unificada/rosto, head v2):
 * the helmet shell is cut out of the suit by connected components, a sculpted head with two
 * blended projections sits on the neck, a dark collar and a ring cover the seam.
 *
 * Owner: Astra (the face in the scene). Loader and helmet switch by Opus.
 */
import * as THREE from 'three';
import { carryPart, HelmetGesture } from './gesture';
import headUrl from './head/head.json?url';
import frontUrl from './head/front.webp?url';
import sideUrl from './head/side.webp?url';

export interface FaceAssets {
  data: { v: number[]; uv: number[]; idx: number[]; side: number[] };
  front: THREE.Texture;
  side: THREE.Texture;
}

export interface FaceRig {
  /** true: helmet on, the face hidden. */
  setHelmet(on: boolean): void;
}

/** The head, or null when it cannot be loaded. Never throws. */
export async function loadFaceAssets(): Promise<FaceAssets | null> {
  try {
    const r = await fetch(headUrl);
    if (!r.ok || !(r.headers.get('content-type') ?? '').includes('json')) return null;
    const loader = new THREE.TextureLoader();
    const [data, front, side] = await Promise.all([
      r.json() as Promise<FaceAssets['data']>,
      loader.loadAsync(frontUrl),
      loader.loadAsync(sideUrl),
    ]);
    return { data, front, side };
  } catch {
    return null;
  }
}

/** Fit the head on the suit. `model` must still be in its rest pose (no clip applied yet). */
export function fitFace(model: THREE.Object3D, assets: FaceAssets): FaceRig {
  model.updateMatrixWorld(true);
  // The helmet shell: every connected piece of the suit with a vertex inside the helmet's box.
  const gesture = new HelmetGesture(model);
  const parts: [THREE.BufferGeometry, THREE.BufferAttribute, THREE.BufferAttribute][] = [];
  model.traverse((m) => {
    if (!(m instanceof THREE.SkinnedMesh)) return;
    const geo = m.geometry as THREE.BufferGeometry;
    const p = geo.attributes['position'] as THREE.BufferAttribute;
    const original = geo.index;
    if (!original) return;
    const parent = Array.from({ length: p.count }, (_, i) => i);
    const root = (k: number): number => {
      let r = k;
      while (parent[r] !== r) r = parent[r] ?? r;
      return r;
    };
    const arr = original.array;
    for (let i = 0; i < original.count; i += 3) {
      const a = arr[i] ?? 0;
      parent[root(arr[i + 1] ?? 0)] = root(a);
      parent[root(arr[i + 2] ?? 0)] = root(a);
    }
    const shell = new Set<number>();
    for (let k = 0; k < p.count; k++) {
      if (p.getY(k) > 1.535 && p.getZ(k) > -0.043 && Math.abs(p.getX(k)) < 0.18) shell.add(root(k));
    }
    if (!shell.size) return;
    const keep: number[] = [],
      carried: number[] = [];
    for (let i = 0; i < original.count; i += 3) {
      const dest = shell.has(root(arr[i] ?? 0)) ? carried : keep;
      dest.push(arr[i] ?? 0, arr[i + 1] ?? 0, arr[i + 2] ?? 0);
    }
    carryPart(gesture.shell, m, carried);
    const open = new THREE.BufferAttribute(new Uint32Array(keep), 1);
    parts.push([geo, original, open]);
  });

  const { data, front, side } = assets;
  front.colorSpace = THREE.SRGBColorSpace;
  side.colorSpace = THREE.SRGBColorSpace;
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(data.v, 3));
  shape.setAttribute('uv', new THREE.Float32BufferAttribute(data.uv, 2));
  shape.setAttribute('profile', new THREE.Float32BufferAttribute(data.side, 3));
  shape.setIndex(data.idx);
  // Give the crown headroom above the eye line without stretching the face.
  const positions = shape.getAttribute('position');
  for (let i = 0; i < positions.count; i++) {
    const y = positions.getY(i);
    const crown = THREE.MathUtils.smoothstep(y, 0.081, 0.142);
    // Extend only the neck into the seal, keeping the jaw above its rim.
    const neck = THREE.MathUtils.smoothstep(-y, 0.084, 0.153);
    positions.setY(i, y + 0.012 * crown - 0.026 * neck);
  }
  shape.computeVertexNormals();
  const skin = new THREE.MeshStandardMaterial({
    map: front,
    side: THREE.DoubleSide,
    roughness: 0.83,
    color: 0xeaf6ff,
  });
  skin.onBeforeCompile = (s) => {
    s.uniforms['lateral'] = { value: side };
    s.vertexShader =
      'attribute vec3 profile; varying vec3 blendUv; varying vec3 localPos;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nblendUv = profile; localPos = position;',
      );
    s.fragmentShader =
      'uniform sampler2D lateral; varying vec3 blendUv; varying vec3 localPos;\n' +
      s.fragmentShader.replace(
        '#include <map_fragment>',
        `diffuseColor *= mix(texture2D(map, vMapUv), texture2D(lateral, blendUv.xy), smoothstep(0.0, 1.0, blendUv.z));
// Cool skylight stays in the shadows. The pressure seal occludes the neck.
float seal = smoothstep(.084, .128, -localPos.y) * (1. - smoothstep(.049,.083,localPos.z));
diffuseColor.rgb *= mix(vec3(1.), vec3(.67,.69,.72), seal);`,
      );
    s.fragmentShader = s.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float grazing = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 4.);
       // Keep the warm rim on the suit. On skin only roll off excess red
       // from the grazing light, preserving the photographed skin tone.
       float excess = max(0., outgoingLight.r - 2.35 * outgoingLight.g - .025);
       outgoingLight.r -= .84 * excess;
       float crown = smoothstep(.055,.12,localPos.y);
       outgoingLight += vec3(.075,.13,.18) * grazing * (.14 + .86*crown) * (1.-seal);
       #include <opaque_fragment>`,
    );
  };
  const head = new THREE.Group();
  const portrait = new THREE.Mesh(shape, skin);
  portrait.scale.setScalar(1.22);
  portrait.position.y = 0.051;
  head.add(portrait);
  // The collar under the chin and the ring that seats the helmet.
  const collar = new THREE.Mesh(
    new THREE.SphereGeometry(1, 24, 16),
    new THREE.MeshStandardMaterial({ color: 0x171f2d }),
  );
  collar.position.set(0, -0.17, -0.012);
  collar.scale.set(0.119, 0.044, 0.117);
  head.add(collar);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.122, 0.01, 12, 64),
    new THREE.MeshStandardMaterial({ color: 0x93918d, metalness: 0.45, roughness: 0.42 }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.set(0, -0.17, -0.012);
  head.add(ring);
  const gasket = new THREE.Mesh(new THREE.TorusGeometry(0.101, 0.012, 16, 64), collar.material);
  gasket.rotation.x = Math.PI / 2;
  gasket.position.set(0, -0.151, -0.012);
  head.add(gasket);
  head.traverse((o) => (o.frustumCulled = false));

  // In the model's frame at rest, then carried by the head bone.
  head.position.set(0, 1.688, 0.105);
  const holder = model.getObjectByName('mixamorigHead') ?? model.getObjectByName('mixamorigNeck');
  model.add(head);
  model.updateMatrixWorld(true);
  if (holder) holder.attach(head);
  gesture.watch(head);

  return {
    setHelmet(on) {
      head.visible = !on;
      for (const [geo, closed, open] of parts) geo.setIndex(on ? closed : open);
    },
  };
}
