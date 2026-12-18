/**
 * The AI scale, in flight: four beats on the way to the planet. A line, a block, a file, a whole
 * feature, each one a size up. The names (Tabnine, Copilot, Cursor, Claude Code) are captions.
 *
 * Owner: Opus (the four scales; later, the trail itself changing scale). BLOCKOUT by Opus.
 */
import * as THREE from 'three';
import type { StageModule } from '../core/stage';
import { at, near } from './blockout';

export const scale: StageModule = {
  id: 'scale',
  owner: 'opus',
  create() {
    const group = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.6, 0.4, 0.75),
      transparent: true,
      opacity: 0.85,
    });
    const sizes: [number, number, number][] = [
      [3, 0.05, 0.05],
      [3, 0.9, 0.08],
      [3, 3.2, 0.1],
      [7, 5, 0.12],
    ];
    const from = at('rigor', 9, 2, -4);
    const to = at('dawnIn', 12, 4, 2);
    sizes.forEach((s, i) => {
      const box = new THREE.Mesh(new THREE.BoxGeometry(...s), mat);
      box.position.copy(from).lerp(to, (i + 0.5) / sizes.length);
      group.add(box);
    });
    return {
      group,
      update(f) {
        group.visible = near(f.k, 'scale', 1.4, 1.6);
        for (const o of group.children) o.lookAt(f.camera.position);
      },
    };
  },
};
