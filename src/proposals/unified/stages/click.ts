/**
 * The click, 2020: his first line of Python in the dark cloud, typed, failing, fixed and run (the
 * line is held in the camera's frame while it happens), then the colour arriving as a cloud of
 * light grains as he breaks out of the top of the cloud.
 *
 * Owner: Opus (the line, round 2). The grains are Astra's (image/neon.ts).
 */
import * as THREE from 'three';
import type { StageModule } from '../core/stage';
import { createCode } from '../core/code';
import { disposeObject } from '../core/dispose';
import { knotIndex } from '../core/journey';
import { KNOTS } from '../flight/route';
import { emulsion } from '../image/neon';

export const click: StageModule = {
  id: 'click',
  owner: 'opus',
  create({ camera, renderer, mobile, reduced }) {
    // Ahead of him on a wide screen, above him on a phone.
    const code = createCode(
      new THREE.Vector3(mobile ? 0.1 : 0.55, mobile ? 1.05 : 0.4, mobile ? -4.2 : -4.6),
      new THREE.Vector3(0, 0, 0),
      mobile,
    );
    camera.add(code.mesh);
    const group = new THREE.Group();
    const grains = emulsion(reduced ? 0 : mobile ? 60000 : 115000);
    grains.points.position.set(...(KNOTS[knotIndex('burst')]?.at ?? [0, 76, -128]));
    grains.points.position.y += 6;
    grains.points.scale.setScalar(1.6);
    group.add(grains.points);
    const burst = knotIndex('burst');
    const gone = knotIndex('liftoff');
    return {
      group,
      update(f) {
        code.update(f.click, f.time, f.fog);
        const open =
          THREE.MathUtils.smoothstep(f.click, 0.86, 1) *
          (1 - THREE.MathUtils.smoothstep(f.k, burst + 1.5, gone));
        grains.update(f.time, open, renderer.getPixelRatio());
      },
      dispose() {
        camera.remove(code.mesh);
        disposeObject(code.mesh);
      },
    };
  },
};
