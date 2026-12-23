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
import { Z1 } from '../stages/church-plan';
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
  /** Knot position of the moment (core/journey.ts, knotAt). */
  k?: number;
  /** 0 to 1: a stop's words or a caption are on screen (bottom left; across the bottom on a phone). */
  words?: number;
  /** The scroll position, 0 to 1: the opening's own camera hands over to the route by OPENING.until. */
  s?: number;
}

/**
 * The first view, before he is in it (Neon, primeira vista r2): low over the waves, the circle
 * standing open in the right third of the water, the eclipse high on the left, him out of frame on
 * his stone to the right. One plane: as the scroll starts the camera runs in low over the water and
 * turns right until it finds him on the stone (the portrait knot, flight/route.ts), at about 3% of
 * the trip. World metres, sea level at y = 0. Recorded for the sea's calibration in
 * reference/handoff/2026-12-21-primeira-vista/codigo/CAMERA.md: keep the two in step.
 */
export const OPENING = {
  /** Scroll where the route's camera has taken over (the meeting on the stone). */
  until: 0.03,
  wide: { cam: [-2.8, 2.3, 11.5], look: [-9.51, 1.81, -7.34], fov: 28 },
  tall: { cam: [-12, 2.2, 17], look: [-11.06, 1.95, -2.98], fov: 64 },
} as const;
const openCam = new THREE.Vector3();
const openLook = new THREE.Vector3();
const openQ = new THREE.Quaternion();
const routeQ = new THREE.Quaternion();
const openM = new THREE.Matrix4();

const Y_AXIS = new THREE.Vector3(0, 1, 0);
const pointerS = new THREE.Vector2();
const lastLook = new THREE.Vector3();
const lastCam = new THREE.Vector3();
const aim = new THREE.Vector3();
const chasePose = newPose();
const chaseDir = new THREE.Vector3();
let speedS = 0;
let rollS = 0;
let chaseS = 0;
let primed = false;

const kBridge = knotIndex('descend');
const kScale = knotIndex('scale');
const kDawnIn = knotIndex('dawnIn');
const kDawn = knotIndex('dawn');
const kReturn = knotIndex('return');
const kDescent = knotIndex('descent');
const zScale = KNOTS[kScale]?.at[2] ?? -332;
const zDawnIn = KNOTS[kDawnIn]?.at[2] ?? -340;
const zDawn = KNOTS[kDawn]?.at[2] ?? -372;
const zReturn = KNOTS[kReturn]?.at[2] ?? -48;
const zDescent = KNOTS[kDescent]?.at[2] ?? -0.55;
const returnAim = new THREE.Vector3();
const kDoor = knotIndex('door');
const kNave = knotIndex('nave');
const churchEye = new THREE.Vector3();
const churchAim = new THREE.Vector3();
const kApse = knotIndex('apse');
const kLoop2 = knotIndex('loop2');
const openPose = newPose();
const openHead = new THREE.Vector3();
const openOff = new THREE.Vector3();
/**
 * Over the bay the camera rode almost straight behind him, and from there the pack hides his
 * whole helmet: he read as looking down at the water. It never sits closer to his back than this
 * (radians), always on the same side, so his helmet shows in profile, looking ahead.
 */
const OPEN_MIN = 1.1;
/** A wide frame has room for more of his profile. */
const OPEN_MIN_WIDE = 1.2;
/** How much of that turn the sightline follows (the rest keeps it on where he goes). */
const OPEN_AIM = 1;
const kLoop3 = knotIndex('loop3');
/**
 * His extent in his own frame (metres: +x his left, +y up, +z his front), in flight or hanging,
 * measured on the skinned suit: the pack's corners, the helmet, hands, hips and the pointed feet.
 */
const BODY: readonly (readonly [number, number, number])[] = [
  // The pack's corners, in flight and hanging (it rides higher when he is upright).
  [0.28, 0.62, -0.56],
  [-0.24, 0.62, -0.56],
  [0.28, 0.85, -0.37],
  [-0.24, 0.85, -0.37],
  [0.28, 0.04, -0.56],
  [-0.24, 0.04, -0.56],
  // The helmet: top, visor, sides.
  [0, 0.97, 0.02],
  [0, 0.76, 0.32],
  [0.17, 0.86, 0.1],
  [-0.17, 0.86, 0.1],
  // Hands, hips and the pointed feet.
  [0.62, 0.12, 0.1],
  [-0.62, 0.12, 0.1],
  [0, 0, 0.05],
  [0.36, -0.92, 0],
  [-0.36, -0.92, 0],
  [0.2, -0.9, 0.22],
  [-0.2, -0.9, 0.22],
];
/**
 * The bay's four portals (stages/circles.ts, PORTALS: XZ, the knot where he faces each most, and
 * the middle of its light above the water). Copied, so the camera does not load the stage.
 */
const BAY_PORTALS: readonly { at: readonly [number, number, number]; k: number }[] = [
  { at: [14.5, 5, -133.5], k: knotIndex('bay') + 0.45 },
  { at: [4.5, 5, -158.5], k: knotIndex('loop1') + 0.35 },
  { at: [-14.5, 4.5, -156.5], k: knotIndex('loop2') + 0.35 },
  { at: [-27.5, 4.5, -145], k: knotIndex('loop3') + 0.25 },
];
const fitPt = new THREE.Vector3();
const fitFwd = new THREE.Vector3();
const fitRight = new THREE.Vector3();
const fitUp = new THREE.Vector3();
const kCloud = knotIndex('cloud');
const kClick = knotIndex('click');
const crossPose = newPose();
const crossDir = new THREE.Vector3();
const crossCam = new THREE.Vector3();
const crossAim = new THREE.Vector3();
const crossSide = new THREE.Vector3();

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
  // (y in [3.2, 8.2], z in [-92, -42]), and along the locked rigor axial rail.
  const camDist = pose.cam.distanceTo(pose.pos);
  // (The phone's portrait stands back 3.5 m, to show the stone, the water and the circle.)
  const standingPortrait = camDist < 3.6 && pose.pos.y < 2.22;
  const photographic = standingPortrait || camDist > 120;
  const churchNave =
    !photographic && pose.pos.y > 3.2 && pose.pos.y < 8.2 && pose.pos.z < -42 && pose.pos.z > -92;
  const adHover = !photographic && pose.pos.y < 2.5 && pose.pos.z < -139 && pose.pos.z > -150;
  const lockedRail =
    !photographic &&
    Math.abs(pose.cam.x - pose.pos.x) < 0.2 &&
    Math.abs(pose.look.x - pose.pos.x) < 0.2;
  const calm = photographic || lockedRail || churchNave || adHover ? 0 : 1;

  // Runaway chase: when his helmet lamp goes out on the last AI beat and the trail shoots ahead,
  // lean forward in pursuit and pull the sightline toward the fleeing spark until he rejoins it.
  let chaseTarget = 0;
  let headK = 0;
  if (!c.reduced) {
    const estK = c.k ?? pursuitKnot(pose.pos);
    if (estK !== null) {
      const out = lampOutAt(estK);
      if (out > 0.005) {
        chaseTarget = out * THREE.MathUtils.smoothstep(estK, kDawnIn - 0.15, kDawnIn + 0.25);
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

  // Over the bay, open the chase to three quarters from his left (see OPEN_MIN).
  const kNow = c.k ?? -10;
  let openTurn = 0;
  const open =
    THREE.MathUtils.smoothstep(kNow, kApse + 0.12, kApse + 0.5) *
    (1 - THREE.MathUtils.smoothstep(kNow, kLoop2 + 0.15, kLoop2 + 0.6));
  if (open > 0.001 && !c.reduced) {
    poseAt(kNow + 0.15, openPose, tall);
    openHead.subVectors(openPose.pos, pose.pos).setY(0);
    openOff.subVectors(camera.position, pose.pos);
    const flat = Math.hypot(openOff.x, openOff.z);
    if (openHead.lengthSq() > 1e-4 && flat > 0.5) {
      openHead.normalize();
      // Signed angle of the camera from straight behind him (negative: his left).
      const phi = Math.atan2(
        openHead.x * openOff.z - openHead.z * openOff.x,
        -(openHead.x * openOff.x + openHead.z * openOff.z),
      );
      openTurn = Math.max(0, phi + (tall ? OPEN_MIN : OPEN_MIN_WIDE)) * open;
      if (openTurn > 1e-4) {
        openOff.applyAxisAngle(Y_AXIS, -openTurn);
        openOff.y += 0.3 * open;
        camera.position.copy(pose.pos).add(openOff);
      }
    }
  }

  // Portrait: gently favour the astronaut so narrow frames never lose his shoulders or flag.
  aim.copy(pose.look);
  // The opened chase turns its sightline only partly with it: it keeps looking where he goes,
  // the portal ahead in frame, and fitBody keeps him whole beside it.
  if (openTurn > 1e-4) {
    aim
      .sub(pose.pos)
      .applyAxisAngle(Y_AXIS, -openTurn * OPEN_AIM)
      .add(pose.pos);
    // And it keeps him higher in the frame, clear of the stop's words.
    aim.lerp(pose.pos, Math.min(1, openTurn / OPEN_MIN) * (tall ? 0.15 : 0.3));
  }
  if (tall && !photographic) {
    aim.lerp(pose.pos, 0.22 * (1 - camera.aspect));
  }

  // Final descent orbit (return -> descent): keep Elias continuously inside the frame as the
  // camera swings from behind his shoulder over the reflected sea around to the frontal portrait.
  if (
    pose.pos.x < -1.5 &&
    pose.pos.y > 2.2 &&
    pose.pos.y < 32 &&
    pose.pos.z > zReturn - 2 &&
    pose.pos.z < zDescent - 0.1
  ) {
    const rf = THREE.MathUtils.clamp(
      (pose.pos.z - zReturn) / Math.max(0.5, zDescent - zReturn),
      0,
      1,
    );
    const rSwing = Math.sin(rf * Math.PI);
    camera.position.x += rSwing * (tall ? 1.15 : 1.35);
    camera.position.y += rSwing * 0.35;
    returnAim.copy(pose.pos);
    returnAim.y += 0.35;
    aim.lerp(returnAim, rSwing * 0.94);
  }

  // After the circle, lead the turn towards the facade. Return to the measured
  // route before reaching the jambs. Keep the field of view unchanged.
  const approach =
    THREE.MathUtils.smoothstep(kNow, kDoor - 0.84, kDoor - 0.51) *
    (1 - THREE.MathUtils.smoothstep(kNow, kDoor - 0.28, kDoor + 0.1));
  if (approach > 0) {
    churchEye.copy(pose.pos);
    churchEye.x += tall ? 0.85 : 2.3;
    churchEye.y += 0.47;
    churchEye.z += 7.4;
    camera.position.lerp(churchEye, approach);
    churchAim.set(-0.55, 5.55, Z1);
    aim.lerp(churchAim, approach);
  }
  // Give the lit ridge headroom as we pass under the lintel.
  if (!tall) {
    aim.y +=
      1.65 *
      THREE.MathUtils.smoothstep(kNow, kDoor, kDoor + 0.65) *
      (1 - THREE.MathUtils.smoothstep(kNow, kNave - 0.2, kNave + 0.6));
  }

  // Through the ad's portal: once he leans into flight the camera flies beside him, a
  // little above, looking ahead past him, so he crosses it in frame instead of dropping out
  // of the bottom; it lets go as he slows to hang by the line of It ran.
  const k = c.k ?? -10;
  const cross =
    THREE.MathUtils.smoothstep(k, kCloud + 0.05, kCloud + 0.3) *
    (1 - THREE.MathUtils.smoothstep(k, kClick - 0.4, kClick - 0.02));
  if (cross > 0.001) {
    poseAt(Math.min(kClick, k + 0.12), crossPose, tall);
    crossDir.subVectors(crossPose.pos, pose.pos).setY(0);
    if (crossDir.lengthSq() > 1e-4) {
      crossDir.normalize();
      // Three quarters from his left: straight behind, a body leaning into
      // flight foreshortens into one standing; from the side the lean and the pointed feet read.
      crossSide.set(crossDir.z, 0, -crossDir.x);
      crossCam
        .copy(pose.pos)
        .addScaledVector(crossDir, tall ? -3.4 : -3.0)
        .addScaledVector(crossSide, tall ? 2.2 : 3.1);
      // Level with him: from above, the doorway's foot on the water, metres ahead, lined up
      // with his boots on screen as if he were stepping on it.
      crossCam.y += tall ? -0.05 : 0.05;
      camera.position.lerp(crossCam, cross);
      crossAim.copy(pose.pos).addScaledVector(crossDir, tall ? 0.6 : 1.6);
      crossAim.y += 0.1;
      aim.lerp(crossAim, cross);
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
  // Keep FOV steady during the opening approach to the ring (y < 5.5, z > -22) so no dolly-zoom
  // makes the stationary ring appear to move toward the camera; around In time (dawn) cap portrait
  // widening so Elias holds commanding scale on narrow mobile screens (~62 deg instead of 73.5 deg).
  const openingApproach =
    pose.pos.y < 5.5 ? 1 - THREE.MathUtils.smoothstep(-pose.pos.z, 16, 26) : 0;
  const dawnZone =
    THREE.MathUtils.smoothstep(pose.pos.y, 230, 242) *
    THREE.MathUtils.smoothstep(-pose.pos.z, 338, 360);
  const maxWiden = THREE.MathUtils.lerp(1.85, 1.44, dawnZone);
  const widen = tall ? Math.min(maxWiden, (1.15 / Math.max(0.35, camera.aspect)) ** 0.62) : 1;
  const fovKick =
    c.reduced || photographic ? 0 : 9.5 * speedS * (1 - openingApproach) + 7.0 * chaseS;
  const fov = c.fov + fovKick;
  camera.fov = (2 * Math.atan(Math.tan((fov * Math.PI) / 360) * widen) * 180) / Math.PI;
  camera.updateProjectionMatrix();

  // Hold all of him in frame, clear of the words, where it is asked (fitWeight).
  const fw = c.reduced ? 0 : fitWeight(kNow);
  if (fw > 0.001) {
    fitBody(camera, pose, aim, tall, c.words ?? 0, fw, rollS);
    if (kNow < kBridge) keepPortal(camera, pose, aim, kNow, tall, fw, rollS);
  }

  // The opening's own camera, eased into the route's by OPENING.until (zero slope at both ends).
  const u = THREE.MathUtils.clamp((c.s ?? 1) / OPENING.until, 0, 1);
  const hand = u * u * u * (u * (u * 6 - 15) + 10);
  if (hand < 1) {
    const o = tall ? OPENING.tall : OPENING.wide;
    openCam.fromArray(o.cam);
    openLook.fromArray(o.look);
    if (!c.reduced) {
      // The same breath and pointer parallax as the route's camera, a little softer.
      openCam.x += Math.sin(c.time * 0.31) * 0.05 + pointerS.x * 0.3;
      openCam.y += Math.sin(c.time * 0.23 + 1.0) * 0.04 - pointerS.y * 0.12;
    }
    openM.lookAt(openCam, openLook, Y_AXIS);
    openQ.setFromRotationMatrix(openM);
    routeQ.copy(camera.quaternion);
    // Low over the water all the way in: the height eases on its own, later than the rest, so the
    // run in stays close to the waves until it rises to meet him.
    const lift = hand * hand;
    const y = THREE.MathUtils.lerp(openCam.y, camera.position.y, lift);
    camera.position.lerp(openCam, 1 - hand);
    camera.position.y = y;
    camera.quaternion.slerpQuaternions(openQ, routeQ, hand);
    const routeFov = camera.fov;
    camera.fov = THREE.MathUtils.lerp(o.fov, routeFov, hand);
    camera.updateProjectionMatrix();
  }
}

/**
 * Where a frame must hold all of him (0 to 1): over the bay (Elias: never cut by the edge, nor
 * behind the words), and from leaving In time down to the water, where the dive took the top of
 * his helmet and the pack out.
 */
function fitWeight(k: number): number {
  const sm = THREE.MathUtils.smoothstep;
  const bay = sm(k, kApse + 0.02, kApse + 0.3) * (1 - sm(k, kLoop3 + 0.55, kLoop3 + 0.95));
  // ...and on the dive back down to the water, until the landing's own portrait takes over.
  const dive = sm(k, kDawn + 0.3, kDawn + 0.55) * (1 - sm(k, kDescent - 0.15, kDescent + 0.25));
  const bridge = sm(k, kBridge - 0.55, kBridge) * (1 - sm(k, kDawnIn, kDawnIn + 0.4));
  return Math.max(bay, dive, bridge);
}

/** His extent on screen (NDC), with the camera as it is. */
function bodyBox(camera: THREE.PerspectiveCamera, pose: Pose, out: number[]): boolean {
  camera.updateMatrixWorld();
  const tanV = Math.tan((camera.fov * Math.PI) / 360);
  const tanH = tanV * camera.aspect;
  out[0] = out[2] = Infinity;
  out[1] = out[3] = -Infinity;
  for (const b of BODY) {
    fitPt.set(b[0], b[1], b[2]).applyQuaternion(pose.quat).add(pose.pos);
    fitPt.applyMatrix4(camera.matrixWorldInverse);
    if (fitPt.z > -0.2) return false;
    const x = fitPt.x / -fitPt.z / tanH;
    const y = fitPt.y / -fitPt.z / tanV;
    out[0] = Math.min(out[0], x);
    out[1] = Math.max(out[1], x);
    out[2] = Math.min(out[2], y);
    out[3] = Math.max(out[3], y);
  }
  return true;
}
const box = [0, 0, 0, 0];

/**
 * Keeps all of him inside the frame and above the words: backs the camera off along its own
 * sightline as far as he needs, then turns it just enough to bring him inside. Nothing moves
 * when he already fits.
 */
function fitBody(
  camera: THREE.PerspectiveCamera,
  pose: Pose,
  aim: THREE.Vector3,
  tall: boolean,
  words: number,
  w: number,
  roll: number,
): void {
  // The safe frame (NDC): clear of the edges and the header, and of the words' band below.
  const x0 = tall ? -0.8 : -0.86;
  const x1 = tall ? 0.8 : 0.86;
  const y0 = THREE.MathUtils.lerp(tall ? -0.8 : -0.84, tall ? -0.3 : -0.34, words);
  // Below the header (his name, Sound, Work), with air.
  const y1 = tall ? 0.66 : 0.72;
  if (!bodyBox(camera, pose, box)) return;
  const scale = Math.max(
    ((box[1] ?? 0) - (box[0] ?? 0)) / (x1 - x0),
    ((box[3] ?? 0) - (box[2] ?? 0)) / (y1 - y0),
  );
  if (scale > 1) {
    camera.getWorldDirection(fitFwd);
    const d = camera.position.distanceTo(pose.pos);
    camera.position.addScaledVector(fitFwd, -d * (scale - 1) * w);
    camera.lookAt(aim);
    if (Math.abs(roll) > 1e-4) camera.rotateZ(roll);
    if (!bodyBox(camera, pose, box)) return;
  }
  // Turning the camera by an angle moves him the other way on screen; twice, as it is not linear.
  const tanV = Math.tan((camera.fov * Math.PI) / 360);
  const tanH = tanV * camera.aspect;
  for (let pass = 0; pass < 2; pass++) {
    if (pass > 0 && !bodyBox(camera, pose, box)) return;
    const dx = Math.max(0, x0 - (box[0] ?? 0)) + Math.min(0, x1 - (box[1] ?? 0));
    const dy = Math.max(0, y0 - (box[2] ?? 0)) + Math.min(0, y1 - (box[3] ?? 0));
    if (Math.abs(dx) + Math.abs(dy) < 1e-3) return;
    const reach = camera.position.distanceTo(aim);
    camera.updateMatrixWorld();
    fitRight.setFromMatrixColumn(camera.matrixWorld, 0);
    fitUp.setFromMatrixColumn(camera.matrixWorld, 1);
    aim
      .addScaledVector(fitRight, -dx * tanH * reach * w)
      .addScaledVector(fitUp, -dy * tanV * reach * w);
    camera.lookAt(aim);
    if (Math.abs(roll) > 1e-4) camera.rotateZ(roll);
  }
}

/**
 * Over the bay, the portal he is flying to stays in frame too, as far as his own place in the
 * frame allows (he comes first): the view turns towards it only while his body stays inside.
 */
function keepPortal(
  camera: THREE.PerspectiveCamera,
  pose: Pose,
  aim: THREE.Vector3,
  k: number,
  tall: boolean,
  w: number,
  roll: number,
): void {
  const x0 = tall ? -0.8 : -0.86;
  const x1 = tall ? 0.8 : 0.86;
  const edge = tall ? 0.72 : 0.8;
  const tanV = Math.tan((camera.fov * Math.PI) / 360);
  const tanH = tanV * camera.aspect;
  const start = camera.position.distanceTo(pose.pos);
  for (let pass = 0; pass < 3; pass++) {
    if (!bodyBox(camera, pose, box)) return;
    // How far each portal he is near would have the frame turn, weighted; the strongest one
    // decides how much room he must leave it.
    let want = 0;
    let sum = 0;
    let px = 0;
    let top = 0;
    for (const p of BAY_PORTALS) {
      const near = Math.max(0, 1 - Math.abs(k - p.k) / 1.1);
      if (near <= 0) continue;
      fitPt.set(p.at[0], p.at[1], p.at[2]).applyMatrix4(camera.matrixWorldInverse);
      // A portal going behind him leaves the frame's care gradually.
      const weight = near * THREE.MathUtils.smoothstep(-fitPt.z, 2, 9);
      if (weight <= 0) continue;
      const x = fitPt.x / -fitPt.z / tanH;
      want += (Math.max(0, -edge - x) + Math.min(0, edge - x)) * weight;
      sum += weight;
      if (weight > top) {
        top = weight;
        px = x;
      }
    }
    if (sum <= 0.05) return;
    want /= sum;
    const strength = Math.min(1, sum) * w;
    const b0 = box[0] ?? 0;
    const b1 = box[1] ?? 0;
    if (Math.abs(want) < 1e-3) return;
    // If he and the portal cannot share the frame, back off until they can (he gets smaller).
    const centre = (b0 + b1) / 2;
    const half = (b1 - b0) / 2;
    const room = (px < 0 ? x1 + edge : edge - x0) - Math.abs(centre - px);
    const d = camera.position.distanceTo(pose.pos);
    const far = start * 1.3 - d;
    if (half > room && far > 0.01) {
      const f = room > 0.05 ? half / room : 1.3;
      camera.getWorldDirection(fitFwd);
      camera.position.addScaledVector(fitFwd, -Math.min(far, d * (f - 1)) * strength);
      camera.lookAt(aim);
      if (Math.abs(roll) > 1e-4) camera.rotateZ(roll);
      continue;
    }
    // Turn towards it, but not so far that he leaves his own frame.
    const shift = THREE.MathUtils.clamp(want, x0 - b0, x1 - b1);
    if (Math.abs(shift) < 1e-3) return;
    const reach = camera.position.distanceTo(aim);
    fitRight.setFromMatrixColumn(camera.matrixWorld, 0);
    aim.addScaledVector(fitRight, -shift * tanH * reach * strength);
    camera.lookAt(aim);
    if (Math.abs(roll) > 1e-4) camera.rotateZ(roll);
  }
}
