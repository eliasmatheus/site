/**
 * The portrait: the flat stone he stands on in the mirror. The face behind the visor and the light
 * on him are elsewhere (image/visor.ts, image/look.ts); the sea and the sky are environment layers.
 *
 * Owner: Astra (the image). Wet basalt and spray on the way out.
 */
import * as THREE from 'three';
import { knotIndex } from '../core/journey';
import { wetBasalt } from '../image/basalt';
import { driftingLight } from '../image/flecks';
import { exposureLens, optics } from '../image/lens';
import { launchGate } from '../image/gate';
import type { StageModule } from '../core/stage';

/** How far from the stone the camera may be to draw it (m). */
const STONE_FAR = 220;

export const portrait: StageModule = {
  id: 'portrait',
  owner: 'astra',
  create({ scene, mobile, reduced }) {
    let found = false;
    const home = knotIndex('home');
    const lens = new THREE.Vector3();
    const twist = new THREE.Quaternion();
    const axis = new THREE.Vector3();
    let shoulder: THREE.Object3D | undefined;
    let elbow: THREE.Object3D | undefined;
    const group = new THREE.Group();
    const portal = launchGate(reduced);
    group.add(portal.gate);
    const basalt = new THREE.MeshStandardMaterial();
    wetBasalt(basalt);
    // The summit stays level under the boots. Outside it, slanted joints split
    // the weathered ledges into blocks with a common grain.
    const rock = new THREE.SphereGeometry(1, mobile ? 100 : 144, mobile ? 56 : 80);
    const p = rock.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i);
      const edge = THREE.MathUtils.smoothstep(Math.hypot(x, z), 0.38, 0.78);
      const bed = y + 0.15 * x - 0.08 * z;
      const joint = Math.abs(Math.sin(9 * x + 3 * z - bed + 0.25 * Math.sin(13 * z)));
      const cleft = 1 - THREE.MathUtils.smoothstep(joint, 0, 0.24);
      const rough =
        0.024 * Math.sin(23 * x + 8 * y) * Math.cos(17 * z - 11 * y) +
        0.013 * Math.sin(48 * bed + 19 * z);
      const ledge = 0.048 * Math.tanh(5 * Math.sin(19 * bed + rough * 9));
      const k = 1 + 0.115 * Math.sin(6 * x + 4 * z) + ledge + rough - 0.095 * cleft;
      const top = 0.735 + edge * (rough - 0.07 * cleft - 0.045 + 0.04 * Math.sin(8 * x - 3 * z));
      p.setXYZ(i, x * k, Math.min(top, y + edge * (rough - 0.05 * cleft)), z * k);
    }
    rock.computeVertexNormals();
    const stone = new THREE.Mesh(rock, basalt);
    stone.scale.set(1.48, 1.25, 1.14);
    stone.position.set(0, 0.085, 0);
    // What his boots stand on (core/contact.ts).
    stone.userData['ground'] = true;
    group.add(stone);
    const motes = driftingLight(reduced ? 0 : mobile ? 360 : 840);
    group.add(motes.field);
    return {
      group,
      update(f) {
        portal.update(f);
        if (!reduced) exposureLens(f, lens).toArray(optics);
        if (!found) {
          shoulder = scene.getObjectByName('mixamorigRightArm');
          elbow = scene.getObjectByName('mixamorigRightForeArm');
          found = shoulder !== undefined;
        }
        // Both portraits, the first and the one at the end.
        const phase = Math.min(f.k, home - f.k);
        // Turn the flag patch towards the lens after the animation.
        // Counter-rotate at the elbow to keep the glove where it was.
        if (shoulder && elbow && phase < 1) {
          const weight = 1 - THREE.MathUtils.smoothstep(phase, 0.05, 0.7);
          twist.setFromAxisAngle(axis.copy(elbow.position).normalize(), -0.49 * weight);
          shoulder.quaternion.multiply(twist);
          elbow.quaternion.premultiply(twist.invert());
          shoulder.updateMatrixWorld(true);
        }
        motes.update(f);
        // Not from far away either (the middle third, hundreds of metres off): it is only ever
        // in frame from a few metres.
        stone.visible =
          (f.camera.position.y < 60 || f.mood.water > 0.5) &&
          f.camera.position.distanceTo(stone.position) < STONE_FAR;
      },
    };
  },
};
