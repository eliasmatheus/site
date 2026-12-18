/**
 * Dawn, today: AI engineer. The ringed planet backlit by a sun rising over its limb; his trail
 * splits into several he leads.
 *
 * Owner: Neon (round 2's backlit ring shader). BLOCKOUT by Opus: a planet and a ring far ahead.
 */
import * as THREE from 'three';
import type { StageModule } from '../core/stage';
import { knotIndex } from '../core/journey';

export const dawn: StageModule = {
  id: 'dawn',
  owner: 'neon',
  create() {
    const group = new THREE.Group();
    const planet = new THREE.Mesh(
      new THREE.SphereGeometry(120, 64, 32),
      new THREE.MeshStandardMaterial({ color: 0x1d4f73, roughness: 0.7 }),
    );
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(170, 300, 128, 1),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(0.9, 0.82, 0.7),
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.55,
        fog: false,
      }),
    );
    ring.rotation.x = -Math.PI / 2 + 0.32;
    group.add(planet, ring);
    group.position.set(-170, 330, -860);
    const from = knotIndex('rebuildOut');
    return {
      group,
      update(f) {
        group.visible = f.k > from - 0.5;
      },
    };
  },
};
