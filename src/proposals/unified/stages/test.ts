/**
 * The test, in flight: a bare table from an endpoint takes on the colours of the company's site as
 * he passes. The date on the film turns from February 28 to March 1 (core/copy.ts captions).
 *
 * Owner: Opus (table and date), Astra (the colour it takes). BLOCKOUT by Opus.
 */
import * as THREE from 'three';
import type { StageModule } from '../core/stage';
import { at, near, textTexture } from './blockout';

const ROWS = [
  'id   name        status',
  '01   ...         ok',
  '02   ...         ok',
  '03   ...         ok',
];

export const test: StageModule = {
  id: 'test',
  owner: 'opus',
  create() {
    const group = new THREE.Group();
    const bare = new THREE.MeshBasicMaterial({
      map: textTexture(ROWS, { w: 640, h: 320, px: 34, bg: '#e9ecef', fg: '#30363d' }),
    });
    const dressed = new THREE.MeshBasicMaterial({
      map: textTexture(ROWS, {
        w: 640,
        h: 320,
        px: 34,
        bg: '#0f3b33',
        fg: '#c9fff0',
        border: '#36dcad',
      }),
      transparent: true,
      opacity: 0,
    });
    const geo = new THREE.PlaneGeometry(4, 2);
    const a = new THREE.Mesh(geo, bare);
    const b = new THREE.Mesh(geo, dressed);
    b.position.z = 0.01;
    const table = new THREE.Group();
    table.add(a, b);
    table.position.copy(at('test', 2.5, 1.2, -3));
    group.add(table);
    const centre = table.position.clone();
    return {
      group,
      update(f) {
        group.visible = near(f.k, 'test', 1.2, 0.9);
        table.lookAt(f.camera.position);
        dressed.opacity = 1 - THREE.MathUtils.smoothstep(f.body.distanceTo(centre), 3, 8);
      },
    };
  },
};
