/**
 * How the camera behaves on top of the route: the portrait lens, the pulse of the field of view
 * with speed, a slight roll in open turns, the hand-held drift and the mouse parallax.
 *
 * Owner: Neon (the flight). First version by Opus, with the readings' numbers: field of view up to
 * +9 degrees at full speed, roll at most 4 degrees.
 */
import * as THREE from 'three';
import type { Pose } from '../core/flight';

export interface CameraInput {
  /** Field of view of the moment (degrees, landscape), from the mood. */
  fov: number;
  /** Speed of the scroll, per second (signed). */
  speed: number;
  time: number;
  dt: number;
  /** Mouse position, -1 to 1 (0 on touch screens). */
  pointer: THREE.Vector2;
  reduced: boolean;
}

const pointerS = new THREE.Vector2();
const lastLook = new THREE.Vector3();
let speedS = 0;
let rollS = 0;

export function applyCamera(camera: THREE.PerspectiveCamera, pose: Pose, c: CameraInput): void {
  const tall = camera.aspect < 1;
  camera.position.copy(pose.cam);
  // Speed, smoothed: the lens opens a little as he accelerates.
  const v = Math.min(1, Math.abs(c.speed) * 6);
  speedS += (v - speedS) * (1 - Math.exp(-c.dt * 3));
  if (!c.reduced) {
    pointerS.lerp(c.pointer, 1 - Math.exp(-c.dt * 2));
    camera.position.x += Math.sin(c.time * 0.31) * 0.06 + pointerS.x * 0.25;
    camera.position.y += Math.sin(c.time * 0.23 + 1) * 0.05 - pointerS.y * 0.15;
  }
  // Portrait: aim a little closer to him, so a narrow frame keeps him in it.
  if (tall) pose.look.lerp(pose.pos, 0.25 * (1 - camera.aspect));
  camera.up.set(0, 1, 0);
  camera.lookAt(pose.look);
  // Roll into the turn the look point makes, never more than 4 degrees.
  const turning = c.reduced ? 0 : lastLook.lengthSq() ? (pose.look.x - lastLook.x) * 0.02 : 0;
  lastLook.copy(pose.look);
  rollS += (THREE.MathUtils.clamp(-turning, -0.07, 0.07) - rollS) * (1 - Math.exp(-c.dt * 2));
  camera.rotateZ(rollS);
  const widen = tall ? Math.min(1.85, (1.15 / camera.aspect) ** 0.62) : 1;
  const fov = c.fov + (c.reduced ? 0 : 9 * speedS);
  camera.fov = (2 * Math.atan(Math.tan((fov * Math.PI) / 360) * widen) * 180) / Math.PI;
  camera.updateProjectionMatrix();
}
