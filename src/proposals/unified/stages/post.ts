/**
 * The post, 2020: in the grey cloud, one card lights up ahead (learn to code, pay once you are
 * working) and opens the way in. The words of the moment are captions (core/copy.ts).
 *
 * Owner: Opus (card and words), Astra (the light through the gap). BLOCKOUT by Opus.
 */
import * as THREE from 'three';
import type { StageModule } from '../core/stage';
import { at, near, textTexture } from './blockout';

export const post: StageModule = {
  id: 'post',
  owner: 'opus',
  create() {
    const group = new THREE.Group();
    const card = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 3.2),
      new THREE.MeshBasicMaterial({
        map: textTexture(['Learn to code.', 'Pay only once', 'you are working', 'in tech.'], {
          w: 520,
          h: 640,
          px: 52,
          bg: '#1b1408',
          fg: '#ffcf86',
          border: '#ffb548',
        }),
        transparent: true,
      }),
    );
    card.position.copy(at('cloud', -2.5, 2.2, -5));
    group.add(card);
    const mat = card.material;
    return {
      group,
      update(f) {
        group.visible = near(f.k, 'cloud', 1.2, 0.8);
        card.lookAt(f.camera.position);
        mat.color.setScalar(1.4 + 0.4 * Math.sin(f.time * 2));
      },
    };
  },
};
