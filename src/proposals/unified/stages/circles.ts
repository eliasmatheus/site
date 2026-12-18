/**
 * In circles: four unlit markers on the bay, the roads he weighed (another engineering, medicine,
 * a public exam, a bank), passed as the flight nearly closes a loop before the church.
 *
 * Owner: Neon (the loop and the markers), Astra (their light). BLOCKOUT by Opus.
 */
import * as THREE from 'three';
import type { StageModule } from '../core/stage';
import { at, near, textTexture } from './blockout';

const ROADS = ['Another engineering', 'Medicine', 'Public exam', 'Banking'];

export const circles: StageModule = {
  id: 'circles',
  owner: 'neon',
  create() {
    const group = new THREE.Group();
    const spots = [
      at('loop1', 6, -1, -8),
      at('loop2', -2, -1, -9),
      at('loop3', -8, -1, 4),
      at('bay', -10, -1, -4),
    ];
    ROADS.forEach((road, i) => {
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(4.4, 1.1),
        new THREE.MeshBasicMaterial({
          map: textTexture([road], {
            w: 512,
            h: 128,
            px: 44,
            bg: 'rgba(10, 16, 24, 0.55)',
            fg: '#9fb2c2',
          }),
          transparent: true,
          opacity: 0.8,
        }),
      );
      const post = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 5, 0.12),
        new THREE.MeshStandardMaterial({ color: 0x2a3038 }),
      );
      const p = spots[i] ?? new THREE.Vector3();
      post.position.copy(p).setY(2.5);
      sign.position.copy(p).setY(5.2);
      group.add(post, sign);
    });
    return {
      group,
      update(f) {
        group.visible = near(f.k, 'bay', 1.2, 4.2);
        for (const o of group.children) {
          if (o instanceof THREE.Mesh && o.geometry instanceof THREE.PlaneGeometry)
            o.lookAt(f.camera.position);
        }
      },
    };
  },
};
