/**
 * The portrait: the flat stone he stands on in the mirror. The face, the helmet and the light on
 * him are elsewhere (image/face.ts, image/look.ts); the sea and the sky are environment layers.
 *
 * Owner: Astra (the image). Wet basalt and spray on the way out.
 */
import * as THREE from 'three';
import { knotIndex } from '../core/journey';
import { driftingLight } from '../image/flecks';
import { exposureLens, optics } from '../image/lens';
import { launchGate } from '../image/gate';
import { HelmetGesture } from '../image/gesture';
import type { StageModule } from '../core/stage';

export const portrait: StageModule = {
  id: 'portrait',
  owner: 'astra',
  create({ scene, mobile, reduced }) {
    let gesture: HelmetGesture | null | undefined;
    const home = knotIndex('home');
    const lens = new THREE.Vector3();
    const twist = new THREE.Quaternion();
    const axis = new THREE.Vector3();
    let shoulder: THREE.Object3D | undefined;
    let elbow: THREE.Object3D | undefined;
    const group = new THREE.Group();
    const portal = launchGate(reduced);
    group.add(portal.gate);
    const basalt = new THREE.MeshStandardMaterial({
      color: 0x212937,
      roughness: 0.38,
      flatShading: true,
    });
    // A level centre under the boots, a broken edge that catches the rim light.
    const rock = new THREE.IcosahedronGeometry(1, 6);
    const p = rock.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i);
      const k = 1 + 0.12 * Math.sin(x * 6 + z * 4) + 0.038 * Math.cos(y * 16 + z * 17);
      p.setXYZ(i, x * k, Math.min(0.735, y * k), z * k);
    }
    rock.computeVertexNormals();
    const stone = new THREE.Mesh(rock, basalt);
    stone.scale.set(1.48, 1.25, 1.14);
    stone.position.set(0, 0.085, 0);
    group.add(stone);
    const motes = driftingLight(reduced ? 0 : mobile ? 360 : 840);
    group.add(motes.field);
    return {
      group,
      update(f) {
        portal.update(f);
        if (!reduced) exposureLens(f, lens).toArray(optics);
        if (gesture === undefined) {
          shoulder = scene.getObjectByName('mixamorigRightArm');
          elbow = scene.getObjectByName('mixamorigRightForeArm');
          const grip = scene.getObjectByName('PortraitGrip');
          gesture = grip instanceof HelmetGesture ? grip : null;
        }
        // Mirror the same two-handed pose at the closing shutter. The midpoint
        // (0.425 knots) is also the shell swap in helmetAt, in either direction.
        const phase = Math.min(f.k, home - f.k);
        gesture?.pose(phase, f.camera);
        // Turn the patch towards the lens after the animation and glove IK.
        // Counter-rotate at the elbow to keep the wrist on the helmet.
        if (shoulder && elbow && phase < 1) {
          const weight = 1 - THREE.MathUtils.smoothstep(phase, 0.05, 0.7);
          twist.setFromAxisAngle(axis.copy(elbow.position).normalize(), -0.49 * weight);
          shoulder.quaternion.multiply(twist);
          elbow.quaternion.premultiply(twist.invert());
          shoulder.updateMatrixWorld(true);
        }
        motes.update(f);
        stone.visible = f.camera.position.y < 60 || f.mood.water > 0.5;
      },
    };
  },
};
