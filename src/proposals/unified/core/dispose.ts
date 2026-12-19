/**
 * Frees what a stage put on the GPU: geometry, materials and their textures. Used by the app when
 * a stage goes out of reach (core/app.ts), and by a stage for what it keeps outside its group.
 *
 * Owner: Opus.
 */
import * as THREE from 'three';

function disposeMaterial(m: THREE.Material): void {
  for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose();
  if (m instanceof THREE.ShaderMaterial) {
    for (const u of Object.values(m.uniforms)) {
      const v: unknown = (u as { value?: unknown }).value;
      if (v instanceof THREE.Texture) v.dispose();
    }
  }
  m.dispose();
}

/**
 * `keep` collects the materials instead of freeing them: a material that is never freed keeps its
 * compiled shader program, so the same stage made again later draws without compiling.
 */
export function disposeObject(root: THREE.Object3D, keep?: THREE.Material[]): void {
  root.traverse((o) => {
    const mesh = o as Partial<THREE.Mesh>;
    mesh.geometry?.dispose();
    const mats = mesh.material === undefined ? [] : [mesh.material].flat();
    for (const m of mats) {
      if (keep) {
        for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose();
        keep.push(m);
      } else disposeMaterial(m);
    }
    if (o instanceof THREE.InstancedMesh) o.dispose();
    // Whatever the object borrowed (the particle budget, core/particles.ts) goes back.
    const release: unknown = o.userData['release'];
    if (typeof release === 'function') (release as () => void)();
  });
}
