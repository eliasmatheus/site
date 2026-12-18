/**
 * Five years in flight, 2021 to 2026: one product rebuilt in production. A field of plates and
 * prisms that goes from chaos to an ordered lattice as he passes; four button systems become one;
 * the audited numbers on pins (docs/conteudo-e-privacidade.md); Inside / Outside unlocks here.
 *
 * Owner: Neon (round 2's instanced field, pins and Guts View). BLOCKOUT by Opus: instanced
 * boxes easing from scattered to a grid along the stretch.
 */
import * as THREE from 'three';
import type { StageModule } from '../core/stage';
import { knotIndex } from '../core/journey';
import { KNOTS } from '../flight/route';

export const rebuild: StageModule = {
  id: 'rebuild',
  owner: 'neon',
  create({ mobile }) {
    const group = new THREE.Group();
    const n = mobile ? 220 : 380;
    const mesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ color: 0x2b6c8f, roughness: 0.35, metalness: 0.2 }),
      n,
    );
    const centre = new THREE.Vector3(...(KNOTS[knotIndex('rebuild')]?.at ?? [0, 190, 20]));
    const chaos: THREE.Vector3[] = [];
    const order: THREE.Vector3[] = [];
    const spin: THREE.Euler[] = [];
    let r = 5;
    const rand = (): number => {
      r = (r * 16807) % 2147483647;
      return r / 2147483647;
    };
    for (let i = 0; i < n; i++) {
      chaos.push(
        new THREE.Vector3((rand() - 0.5) * 70, (rand() - 0.5) * 50, (rand() - 0.5) * 70).add(
          centre,
        ),
      );
      // A lattice: two walls of cells either side of his path.
      const side = i % 2 ? 1 : -1;
      const j = Math.floor(i / 2);
      order.push(
        new THREE.Vector3(
          side * (9 + (j % 3) * 3),
          ((Math.floor(j / 3) % 8) - 4) * 3,
          (Math.floor(j / 24) - 4) * 6,
        ).add(centre),
      );
      spin.push(new THREE.Euler(rand() * 6, rand() * 6, rand() * 6));
    }
    group.add(mesh);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const p = new THREE.Vector3();
    const s = new THREE.Vector3(2.4, 2.4, 0.3);
    const id = new THREE.Quaternion();
    const from = knotIndex('rebuildIn');
    const to = knotIndex('rebuildOut');
    return {
      group,
      update(f) {
        group.visible = f.k > from - 1.5 && f.k < to + 1.5;
        if (!group.visible) return;
        const t = THREE.MathUtils.smoothstep(f.k, from, knotIndex('rebuild'));
        for (let i = 0; i < n; i++) {
          const a = chaos[i];
          const b = order[i];
          const e = spin[i];
          if (!a || !b || !e) continue;
          p.copy(a).lerp(b, t);
          q.setFromEuler(e).slerp(id, t);
          m.compose(p, q, s);
          mesh.setMatrixAt(i, m);
        }
        mesh.instanceMatrix.needsUpdate = true;
      },
    };
  },
};
