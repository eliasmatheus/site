/**
 * The click, 2020: his first line of Python on the water, typed, failing, fixed and run, mirrored
 * by the sea; then the colour arriving as a cloud of light grains as he rises straight up out of
 * the water and through the cloud.
 *
 * Owner: Opus (the line, round 2). The grains are Astra's (image/neon.ts).
 */
import * as THREE from 'three';
import type { StageModule } from '../core/stage';
import { createCode } from '../core/code';
import { knotIndex } from '../core/journey';
import { KNOTS, TIDE_COVER_Y } from '../flight/route';
import { emulsion } from '../image/neon';

export const click: StageModule = {
  id: 'click',
  owner: 'opus',
  create({ camera, renderer, mobile, reduced }) {
    // The line stands on the water ahead of him, far enough to sit low in the frame (under his
    // words on a phone it would be lost, so there it sits a little higher, further out), and the
    // sea mirrors it. As he takes off, it stays on the water below.
    const code = createCode(new THREE.Vector3(), new THREE.Vector3(0, 0, 1), mobile);
    const group = new THREE.Group();
    code.mesh.matrixAutoUpdate = false;
    // The sea reflects it for real (image/water.ts is a Reflector): no mirror of our own.
    group.add(code.mesh);
    const far = mobile ? 26 : 15;
    // On a phone he stands left of centre: the line sits to his right, a little smaller.
    // Large enough to read from where he hangs (Opus, integration).
    const size = mobile ? far / 4.3 : far / 3.7;
    const side = mobile ? 0.17 : 0.3;
    const ahead = new THREE.Vector3();
    const right = new THREE.Vector3();
    const at = new THREE.Vector3();
    const turn = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const scale = new THREE.Vector3(size, size, size);
    // Fewer grains: colour arriving, not a snowstorm over the climb (Opus, integration).
    const grains = emulsion(reduced ? 0 : mobile ? 14000 : 28000);
    grains.points.position.set(...(KNOTS[knotIndex('burst')]?.at ?? [0, 76, -128]));
    grains.points.position.y += 6;
    grains.points.scale.setScalar(1.6);
    group.add(grains.points);
    const burst = knotIndex('burst');
    const gone = knotIndex('liftoff');
    // Placed once the line comes up, then left on the water: the sea holds it while he rises.
    let placed = false;
    let lift = 0;
    return {
      group,
      update(f) {
        code.update(f.click, f.time, f.fog);
        if (f.click <= 0 || f.click >= 1) placed = false;
        else if (!placed || f.click < 0.6) {
          placed = true;
          camera.getWorldDirection(ahead);
          ahead.y = 0;
          ahead.normalize();
          right.crossVectors(ahead, up).normalize();
          const h = ((code.mesh.geometry as THREE.PlaneGeometry).parameters.height ?? 0.7) * size;
          at.copy(camera.position)
            .addScaledVector(ahead, far)
            .addScaledVector(right, far * side);
          lift = 0.25 + h / 2;
          turn.setFromAxisAngle(up, Math.atan2(-ahead.x, -ahead.z));
        }
        // On the water, wherever the tide has it.
        const sea = TIDE_COVER_Y * f.half;
        at.y = sea + lift;
        code.mesh.matrix.compose(at, turn, scale);
        const open =
          THREE.MathUtils.smoothstep(f.click, 0.86, 1) *
          (1 - THREE.MathUtils.smoothstep(f.k, burst + 1.5, gone));
        grains.update(f.time, open, renderer.getPixelRatio());
      },
    };
  },
};
