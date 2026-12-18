/**
 * A hundred pages: the four month React contract. A field of over a hundred design boards in
 * wireframe; each one he passes takes on colour and depth, as the designs became real screens.
 *
 * Owner: Neon (the field and the dive), Astra (the registration and colour). BLOCKOUT by Opus.
 */
import * as THREE from 'three';
import type { StageModule } from '../core/stage';
import { at, near } from './blockout';

export const pages: StageModule = {
  id: 'pages',
  owner: 'neon',
  create({ mobile }) {
    const group = new THREE.Group();
    const n = mobile ? 64 : 112;
    const mesh = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1.6, 1.0),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      }),
      n,
    );
    const centre = at('pages');
    const spots: THREE.Vector3[] = [];
    const m = new THREE.Matrix4();
    let r = 3;
    const rand = (): number => {
      r = (r * 16807) % 2147483647;
      return r / 2147483647;
    };
    for (let i = 0; i < n; i++) {
      const p = centre
        .clone()
        .add(new THREE.Vector3((rand() - 0.5) * 22, (rand() - 0.5) * 22, (rand() - 0.5) * 18));
      spots.push(p);
      m.makeRotationY((rand() - 0.5) * 0.6).setPosition(p);
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, new THREE.Color(0.25, 0.3, 0.36));
    }
    group.add(mesh);
    const done = new THREE.Color(0.22, 0.49, 1.0);
    const wire = new THREE.Color(0.25, 0.3, 0.36);
    const c = new THREE.Color();
    return {
      group,
      update(f) {
        group.visible = near(f.k, 'pages', 1.4, 1.2);
        if (!group.visible) return;
        spots.forEach((p, i) => {
          // Almost half of them become real: the ones he passes close to.
          const real = i % 9 < 4 ? 1 - THREE.MathUtils.smoothstep(p.distanceTo(f.body), 4, 9) : 0;
          mesh.setColorAt(i, c.copy(wire).lerp(done, real));
        });
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      },
    };
  },
};
