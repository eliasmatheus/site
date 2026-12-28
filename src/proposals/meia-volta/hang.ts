/**
 * Half turn, how he hangs before the door: knees soft, one heel over the other, toes down, as
 * someone the ground does not hold. The suit's own module (core/astronaut.ts) keeps breathing and
 * flying him; this only turns the legs afterwards, as far as he is not flying yet.
 */
import * as THREE from 'three';

/** Each bone, the next joint, and where it points in his own frame (+x his left, +z his front). */
const LEGS: readonly (readonly [string, string, readonly [number, number, number]])[] = [
  ['LeftUpLeg', 'LeftLeg', [0.05, -0.94, 0.3]],
  ['LeftLeg', 'LeftFoot', [0.02, -0.82, -0.57]],
  ['LeftFoot', 'LeftToeBase', [0.06, -0.8, 0.6]],
  ['RightUpLeg', 'RightLeg', [-0.04, -0.98, 0.12]],
  ['RightLeg', 'RightFoot', [-0.03, -0.96, -0.26]],
  ['RightFoot', 'RightToeBase', [-0.1, -0.72, 0.69]],
];

export function createHang(root: THREE.Object3D): (weight: number, time: number) => void {
  const joints = LEGS.flatMap(([a, b, dir]) => {
    const bone = root.getObjectByName(`mixamorig${a}`);
    const child = root.getObjectByName(`mixamorig${b}`);
    return bone && child ? [{ bone, child, dir: new THREE.Vector3(...dir).normalize() }] : [];
  });
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const world = new THREE.Quaternion();
  const parent = new THREE.Quaternion();
  const own = new THREE.Quaternion();
  const none = new THREE.Quaternion();
  return (weight, time) => {
    if (weight < 0.01) return;
    root.updateMatrixWorld(true);
    root.getWorldQuaternion(own);
    for (const [i, j] of joints.entries()) {
      j.bone.getWorldPosition(from);
      j.child.getWorldPosition(to);
      from.subVectors(to, from).normalize();
      // The two legs drift out of step, a little.
      to.copy(j.dir);
      to.z += Math.sin(time * 0.7 + (i < 3 ? 0 : 1.9)) * 0.035;
      to.normalize().applyQuaternion(own);
      turn.setFromUnitVectors(from, to).slerp(none, 1 - weight);
      j.bone.getWorldQuaternion(world).premultiply(turn);
      (j.bone.parent ?? root).getWorldQuaternion(parent);
      j.bone.quaternion.copy(parent.invert().multiply(world));
      j.bone.updateMatrixWorld(true);
    }
  };
}
