/**
 * How the camera behaves on top of the route: portrait lens widening, velocity-driven field of
 * view pulse (up to +9.5 deg), gentle banking roll in open turns (at most 4 deg, zeroed on
 * photographic stops, church nave, and locked rigor rail), runaway trail pursuit when the lamp
 * goes out (core/bands.ts lampOutAt / trailHeadAt), subtle handheld drift and mouse parallax.
 *
 * Owner: Neon (the flight).
 */
import * as THREE from 'three';
import { lampOutAt, trailHeadAt } from '../core/bands';
import { newPose, poseAt, type Pose } from '../core/flight';
import { knotIndex } from '../core/journey';
import { KNOTS } from './route';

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
const chasePose = newPose();
const chaseDir = new THREE.Vector3();
const backCam = new THREE.Vector3();
const backAim = new THREE.Vector3();
let speedS = 0;
let rollS = 0;
let chaseS = 0;
let primed = false;

const kNave = knotIndex('nave');
const kNave2 = knotIndex('nave2');
const navePos = new THREE.Vector3(...(KNOTS[kNave]?.at ?? [0, 6.6, -64]));
const zNave = navePos.z;
const zNave2 = KNOTS[kNave2]?.at[2] ?? -76.5;

const kScale = knotIndex('scale');
const kDawnIn = knotIndex('dawnIn');
const kDawn = knotIndex('dawn');
const zScale = KNOTS[kScale]?.at[2] ?? -332;
const zDawnIn = KNOTS[kDawnIn]?.at[2] ?? -340;
const zDawn = KNOTS[kDawn]?.at[2] ?? -372;

/** Estimates knot `k` along the strictly monotonic nave -> nave2 church leg. */
function naveLegKnot(pos: THREE.Vector3): number | null {
  if (
    pos.y < 5.0 ||
    pos.y > 8.5 ||
    Math.abs(pos.x) > 4.0 ||
    pos.z > zNave - 0.3 ||
    pos.z < zNave2 + 0.2
  ) {
    return null;
  }
  const f = THREE.MathUtils.clamp((pos.z - zNave) / Math.min(-0.1, zNave2 - zNave), 0, 1);
  return kNave + (kNave2 - kNave) * f;
}

/** Estimates knot `k` along the strictly monotonic scale -> dawnIn -> dawn pursuit leg. */
function pursuitKnot(pos: THREE.Vector3): number | null {
  if (pos.y < 226 || pos.z > zScale - 0.5 || pos.z < zDawn + 0.5) return null;
  if (pos.z >= zDawnIn) {
    const f = THREE.MathUtils.clamp((pos.z - zScale) / Math.min(-0.1, zDawnIn - zScale), 0, 1);
    return kScale + (kDawnIn - kScale) * f;
  }
  const f = THREE.MathUtils.clamp((pos.z - zDawnIn) / Math.min(-0.1, zDawn - zDawnIn), 0, 1);
  return kDawnIn + (kDawn - kDawnIn) * f;
}

export function applyCamera(camera: THREE.PerspectiveCamera, pose: Pose, c: CameraInput): void {
  const tall = camera.aspect < 1;
  const dt = Math.min(0.05, Math.max(0.001, c.dt));

  // Suppress handheld drift & roll on stationary portraits, inside the straight church nave
  // (y in [4.2, 8.2], z in [-86, -42]), and along the locked rigor axial rail.
  const camDist = pose.cam.distanceTo(pose.pos);
  const standingPortrait = camDist < 2.85 && pose.pos.y < 2.22;
  const photographic = standingPortrait || camDist > 120;
  const churchNave =
    !photographic && pose.pos.y > 4.2 && pose.pos.y < 8.2 && pose.pos.z < -42 && pose.pos.z > -86;
  const lockedRail =
    !photographic &&
    Math.abs(pose.cam.x - pose.pos.x) < 0.2 &&
    Math.abs(pose.look.x - pose.pos.x) < 0.2;
  const calm = photographic || lockedRail || churchNave ? 0 : 1;

  // Runaway chase: when his helmet lamp goes out on the last AI beat and the trail shoots ahead,
  // lean forward in pursuit and pull the sightline toward the fleeing spark until he rejoins it.
  let chaseTarget = 0;
  let headK = 0;
  if (!c.reduced) {
    const estK = pursuitKnot(pose.pos);
    if (estK !== null) {
      const out = lampOutAt(estK);
      if (out > 0.005) {
        chaseTarget = out;
        headK = trailHeadAt(estK);
      }
    }
  }
  chaseS += (chaseTarget - chaseS) * (1 - Math.exp(-dt * 4.5));

  camera.position.copy(pose.cam);

  // Smooth flight velocity into a responsive optical lens kick.
  const v = Math.min(1, Math.abs(c.speed) * 6.5);
  const speedRate = v > speedS ? 5.2 : 2.6;
  speedS += (v - speedS) * (1 - Math.exp(-dt * speedRate));

  if (!c.reduced) {
    pointerS.lerp(c.pointer, 1 - Math.exp(-dt * 2.6));
    const driftScale = photographic ? 0.25 : lockedRail ? 0.16 : churchNave ? 0.35 : 1;
    camera.position.x += (Math.sin(c.time * 0.31) * 0.055 + pointerS.x * 0.24) * driftScale;
    camera.position.y += (Math.sin(c.time * 0.23 + 1.0) * 0.045 - pointerS.y * 0.14) * driftScale;
  }

  // Portrait: gently favour the astronaut so narrow frames never lose his shoulders or flag.
  aim.copy(pose.look);
  if (tall && !photographic) {
    aim.lerp(pose.pos, 0.22 * (1 - camera.aspect));
  }

  // First lingering shadow in the church (nave + 0.12..0.60): orbit around his left shoulder
  // while keeping him anchored in sight, peaking ahead-left at nave + 0.30..0.44 so both Elias
  // and his shadow standing at nave ([0, 6.6, -64]) share the frame cleanly.
  const nk = naveLegKnot(pose.pos);
  if (nk !== null) {
    const backIn = THREE.MathUtils.smoothstep(nk, kNave + 0.1, kNave + 0.28);
    const backOut = 1 - THREE.MathUtils.smoothstep(nk, kNave + 0.44, kNave + 0.62);
    const backW = backIn * backOut;
    if (backW > 0.002) {
      const swing = Math.sin(backW * Math.PI);
      backCam.set(
        pose.pos.x + (tall ? -1.45 : -1.55),
        pose.pos.y + (tall ? 0.62 : 0.55),
        pose.pos.z + (tall ? -3.55 : -3.05),
      );
      backAim.copy(navePos).lerp(pose.pos, 0.42);
      backAim.y += 0.22;
      camera.position.lerp(backCam, backW);
      camera.position.x -= swing * (tall ? 1.55 : 1.75);
      aim.lerp(backAim, backW);
      aim.lerp(pose.pos, swing * 0.82);
    }
  }

  // Active chase toward the runaway trail head: tighten camera behind him and lock eyes ahead.
  if (chaseS > 0.005 && headK > 0) {
    poseAt(headK, chasePose, tall);
    chaseDir.subVectors(chasePose.pos, camera.position);
    const len = chaseDir.length();
    if (len > 0.5) {
      chaseDir.divideScalar(len);
      camera.position.addScaledVector(chaseDir, 0.52 * chaseS);
      camera.position.x += Math.sin(c.time * 19.0) * 0.025 * chaseS;
      camera.position.y += Math.cos(c.time * 15.0) * 0.02 * chaseS;
      aim.lerp(chasePose.pos, 0.42 * chaseS);
    }
  }

  camera.up.set(0, 1, 0);
  camera.lookAt(aim);

  // Compute curvature-based open-turn roll from lateral look/camera motion, capped at 4 deg (0.07 rad).
  let targetRoll = 0;
  if (!c.reduced && primed && !photographic && !lockedRail && !churchNave) {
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

  // Portrait FOV widening + velocity FOV kick (up to +9.5 deg) + runaway pursuit surge (+7 deg).
  const widen = tall ? Math.min(1.85, (1.15 / Math.max(0.35, camera.aspect)) ** 0.62) : 1;
  const fovKick = c.reduced || photographic ? 0 : 9.5 * speedS + 7.0 * chaseS;
  const fov = c.fov + fovKick;
  camera.fov = (2 * Math.atan(Math.tan((fov * Math.PI) / 360) * widen) * 180) / Math.PI;
  camera.updateProjectionMatrix();
}
