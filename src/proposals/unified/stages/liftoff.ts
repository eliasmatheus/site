/**
 * The take-off, still 2020: up out of the sea of cloud, through three lights, one for each step
 * of that year (an intro to computing course, a frontend bootcamp, the first job in tech).
 *
 * Owner: Neon (the flight and what is met on the way). BLOCKOUT by Opus: three rings of light at
 * the right knots. To be built: the drops turning to light points, the first plates crossing the
 * lens, speed.
 */
import * as THREE from 'three';
import type { StageModule } from '../core/stage';
import { knotIndex } from '../core/journey';
import { KNOTS } from '../flight/route';

export const liftoff: StageModule = {
  id: 'liftoff',
  owner: 'neon',
  create() {
    const group = new THREE.Group();
    const colours = [0xffb347, 0xff5e62, 0x4fd1ff];
    ['gate1', 'liftoff', 'gate3'].forEach((id, i) => {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(4.2, 0.07, 8, 96),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(colours[i]).multiplyScalar(2.2) }),
      );
      const k = knotIndex(id);
      const here = new THREE.Vector3(...(KNOTS[k]?.at ?? [0, 0, 0]));
      const next = new THREE.Vector3(...(KNOTS[k + 1]?.at ?? [0, 0, 0]));
      ring.position.copy(here);
      ring.lookAt(next);
      group.add(ring);
    });
    const from = knotIndex('above');
    const to = knotIndex('rebuildIn');
    return {
      group,
      update(f) {
        group.visible = f.k > from - 1 && f.k < to + 1;
      },
    };
  },
};
