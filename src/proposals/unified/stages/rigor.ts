/**
 * Rigor: a straight rail through gates that open only when they turn green, the unit tests and
 * the pull request review of a dental software company.
 *
 * Owner: Neon (the iris gates and the rail), Astra (lilac light). BLOCKOUT by Opus: three rings,
 * red ahead of him, green once he is through.
 */
import * as THREE from 'three';
import type { StageModule } from '../core/stage';
import { at, near } from './blockout';

export const rigor: StageModule = {
  id: 'rigor',
  owner: 'neon',
  create() {
    const group = new THREE.Group();
    const from = at('rebuildOut');
    const to = at('scale');
    const gates: { ring: THREE.Mesh; mat: THREE.MeshBasicMaterial; t: number }[] = [];
    for (let i = 0; i < 3; i++) {
      const t = (i + 1) / 4;
      const mat = new THREE.MeshBasicMaterial({ color: 0xff5a4f });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.06, 8, 64), mat);
      ring.position.copy(from).lerp(to, t);
      ring.lookAt(to);
      group.add(ring);
      gates.push({ ring, mat, t });
    }
    const red = new THREE.Color(1.6, 0.35, 0.3);
    const green = new THREE.Color(0.4, 1.7, 0.8);
    const dir = to.clone().sub(from);
    const len = dir.length();
    dir.normalize();
    const p = new THREE.Vector3();
    return {
      group,
      update(f) {
        group.visible = near(f.k, 'rigor', 1.6, 1.2);
        const along = p.copy(f.body).sub(from).dot(dir) / len;
        for (const g of gates) g.mat.color.copy(along > g.t - 0.06 ? green : red);
      },
    };
  },
};
