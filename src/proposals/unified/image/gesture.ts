import * as T from 'three';
import { helmetAt } from '../core/journey';

const smooth = T.MathUtils.smoothstep;
const center = new T.Vector3(0, 1.69, 0.103);

/** Reuse the shell's original vertices in bind space while it is in his hands. */
export function carryPart(shell: T.Group, source: T.SkinnedMesh, indices: number[]) {
  const geometry = new T.BufferGeometry();
  for (const name of ['position', 'normal', 'uv', 'tangent']) {
    const attr = source.geometry.getAttribute(name);
    if (attr) geometry.setAttribute(name, attr);
  }
  geometry.setIndex(indices);
  const part = new T.Mesh(geometry, source.material);
  part.position.copy(center).negate();
  part.frustumCulled = false;
  shell.add(part);
}

function arm(model: T.Object3D, side: number) {
  const prefix = 'mixamorig' + (side > 0 ? 'Left' : 'Right');
  const upper = model.getObjectByName(prefix + 'Arm');
  const lower = model.getObjectByName(prefix + 'ForeArm');
  const glove = model.getObjectByName(prefix + 'Hand');
  if (!upper || !lower || !glove) return null;
  const shoulder = new T.Vector3(),
    elbow = new T.Vector3(),
    wrist = new T.Vector3();
  const axis = new T.Vector3(),
    pole = new T.Vector3(),
    direction = new T.Vector3();
  const world = new T.Quaternion(),
    parent = new T.Quaternion(),
    swing = new T.Quaternion();
  const a = upper.getWorldPosition(shoulder).distanceTo(lower.getWorldPosition(elbow));
  const b = elbow.distanceTo(glove.getWorldPosition(wrist));
  function aim(bone: T.Object3D, child: T.Object3D, goal: T.Vector3, amount: number) {
    const start = bone.getWorldPosition(direction);
    const from = child.getWorldPosition(axis).sub(start).normalize();
    const to = direction.subVectors(goal, start).normalize();
    swing.setFromUnitVectors(from, to);
    bone.getWorldQuaternion(world).premultiply(swing);
    bone.parent?.getWorldQuaternion(parent);
    bone.quaternion.slerp(parent.invert().multiply(world), amount);
    bone.updateMatrixWorld(true);
  }
  // The elbow moves in the plane containing the wrist, the shoulder and an
  // outward pole. Solve the triangle again on the way back, without inertia.
  return (shell: T.Group, amount: number) => {
    upper.getWorldPosition(shoulder);
    shell.localToWorld(wrist.set(side * 0.188, -0.092, -0.06));
    const distance = T.MathUtils.clamp(
      shoulder.distanceTo(wrist),
      Math.abs(a - b) + 0.001,
      a + b - 0.001,
    );
    axis.subVectors(wrist, shoulder).normalize();
    pole.set(side, -0.94, -0.34).transformDirection(model.matrixWorld);
    pole.addScaledVector(axis, -pole.dot(axis)).normalize();
    const along = (distance * distance + a * a - b * b) / (2 * distance);
    elbow
      .copy(shoulder)
      .addScaledVector(axis, along)
      .addScaledVector(pole, Math.sqrt(Math.max(0, a * a - along * along)));
    aim(upper, lower, elbow, amount);
    aim(lower, glove, wrist, amount);
  };
}

/** The stage samples this after the breathing pose and before the reflection pass. */
export class HelmetGesture extends T.Group {
  readonly shell = new T.Group();
  private readonly arms;
  private readonly gaze = new T.Vector3();
  private readonly rest = new T.Quaternion();
  private face?: T.Group;
  watch(face: T.Group) {
    this.face = face;
    this.rest.copy(face.quaternion);
  }
  constructor(model: T.Object3D) {
    super();
    this.name = 'PortraitGrip';
    this.arms = [arm(model, -1), arm(model, 1)];
    this.position.copy(center);
    this.add(this.shell);
    model.add(this);
    model.updateMatrixWorld(true);
    model.getObjectByName('mixamorigSpine2')?.attach(this);
  }
  pose(k: number, camera: T.Camera) {
    // Turn within the collar, then face forward so the shell clears the nose.
    const head = this.face;
    if (head?.visible) {
      head.quaternion.copy(this.rest);
      const eye = head.worldToLocal(this.gaze.copy(camera.position));
      const yaw = T.MathUtils.clamp(Math.atan2(eye.x, eye.z), -0.53, 0.53);
      // Duck under the pressure seal as it clears the crown.
      head.rotateX(0.21 * smooth(k, 0.17, 0.32));
      head.rotateY(yaw * 0.88 * (1 - smooth(k, 0.07, 0.27)));
    }
    const seated = helmetAt(k) >= 0.5;
    this.shell.visible = !seated;
    if (k >= 0.82) return;
    const rise = smooth(k, 0.015, 0.29),
      back = smooth(k, 0.21, 0.37),
      seat = smooth(k, 0.32, 0.425);
    this.shell.position.set(
      0,
      -0.45 + 0.735 * rise - 0.285 * seat,
      0.345 + 0.06 * Math.sin(Math.PI * rise) - 0.345 * back,
    );
    this.shell.rotation.x = -0.35 * (1 - back) + 0.18 * Math.sin(Math.PI * back);
    this.shell.updateWorldMatrix(true, false);
    for (const solve of this.arms) solve?.(this.shell, 1 - smooth(k, 0.43, 0.82));
  }
}
