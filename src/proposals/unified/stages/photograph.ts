/**
 * The photograph: the shutter closes on the whole trip, seen from far, over the sea. The trail
 * turns into a hairline so it reads at any distance (core/trail.ts, `wide`); the shutter itself is
 * the interface's (core/app.ts). If Elias wants it, he takes the helmet off here (journey.ts).
 *
 * Owner: Opus. BLOCKOUT: the frame and the pull-back exist; the developing print is to be built.
 */
import * as THREE from 'three';
import type { StageModule } from '../core/stage';

export const photograph: StageModule = {
  id: 'photograph',
  owner: 'opus',
  create() {
    return { group: new THREE.Group(), update() {} };
  },
};
