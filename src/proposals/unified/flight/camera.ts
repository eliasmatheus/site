/**
 * How the camera behaves on top of the route: portrait lens widening, velocity-driven field of
 * view pulse (up to +9.5 deg), gentle banking roll in open turns (at most 4 deg, zeroed on
 * photographic stops so the sea horizon stays level), subtle handheld drift and mouse parallax.
 *
 * Owner: Neon (the flight).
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
const lastCam = new THREE.Vector3();
const aim = new THREE.Vector3();
let speedS = 0;
let rollS = 0;
let primed = false;

export function applyCamera(camera: THREE.PerspectiveCamera, pose: Pose, c: CameraInput): void {
  const tall = camera.aspect < 1;
  const dt = Math.min(0.05, Math.max(0.001, c.dt));

  // Suppress handheld drift & roll on the stationary photographic extremes (standing portrait/home
  // on the basalt stone at y ~ 1.95, and the distant full exposure print) while keeping full
  // dynamic flight roll & FOV pulse during close over-the-shoulder flying (lift & In circles).
  const camDist = pose.cam.distanceTo(pose.pos);
  const standingPortrait = camDist < 2.85 && pose.pos.y < 2.22;
  const photographic = standingPortrait || camDist > 120;
  const lockedRail =
    !photographic &&
    Math.abs(pose.cam.x - pose.pos.x) < 0.2 &&
    Math.abs(pose.look.x - pose.pos.x) < 0.2;
  const calm = photographic || lockedRail ? 0 : 1;

  camera.position.copy(pose.cam);

  // Smooth flight velocity into a responsive optical lens kick.
  const v = Math.min(1, Math.abs(c.speed) * 6.5);
  const speedRate = v > speedS ? 5.2 : 2.6;
  speedS += (v - speedS) * (1 - Math.exp(-dt * speedRate));

  if (!c.reduced) {
    pointerS.lerp(c.pointer, 1 - Math.exp(-dt * 2.6));
    const driftScale = photographic ? 0.25 : lockedRail ? 0.16 : 1;
    camera.position.x += (Math.sin(c.time * 0.31) * 0.055 + pointerS.x * 0.24) * driftScale;
    camera.position.y += (Math.sin(c.time * 0.23 + 1.0) * 0.045 - pointerS.y * 0.14) * driftScale;
  }

  // Portrait: gently favour the astronaut so narrow frames never lose his shoulders or flag.
  aim.copy(pose.look);
  if (tall && !photographic) {
    aim.lerp(pose.pos, 0.22 * (1 - camera.aspect));
  }

  camera.up.set(0, 1, 0);
  camera.lookAt(aim);

  // Compute curvature-based open-turn roll from lateral look/camera motion, capped at 4 deg (0.07 rad).
  let targetRoll = 0;
  if (!c.reduced && primed && !photographic && !lockedRail) {
    const dxLook = aim.x - lastLook.x;
    const dxCam = pose.cam.x - lastCam.x;
    const turnSignal = (dxLook - dxCam * 0.45) * 0.032;
    targetRoll = THREE.MathUtils.clamp(-turnSignal, -0.07, 0.07) * calm;
  }
  lastLook.copy(aim);
  lastCam.copy(pose.cam);
  primed = true;

  rollS += (targetRoll - rollS) * (1 - Math.exp(-dt * 2.8));
  if (Math.abs(rollS) > 1e-4) camera.rotateZ(rollS);

  // Portrait FOV widening + velocity FOV kick (up to +9.5 deg at full flight speed).
  const widen = tall ? Math.min(1.85, (1.15 / Math.max(0.35, camera.aspect)) ** 0.62) : 1;
  const fovKick = c.reduced || photographic ? 0 : 9.5 * speedS;
  const fov = c.fov + fovKick;
  camera.fov = (2 * Math.atan(Math.tan((fov * Math.PI) / 360) * widen) * 180) / Math.PI;
  camera.updateProjectionMatrix();
}
