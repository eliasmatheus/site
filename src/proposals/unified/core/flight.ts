/**
 * The flight as curves: where he is, how he is turned, where the camera is and what it looks at,
 * all as pure functions of the knot position `k`. Pure, so the light trail can be drawn ahead of
 * time from the very poses he will take, and so the way back is the way out, reversed.
 *
 * Owner: Opus (the engine). The route (knots) is Neon's; the camera's behaviour on top of these
 * curves (speed, roll, pointer) is Neon's too, in flight/camera.ts.
 */
import * as THREE from 'three';
import { KNOTS, type Vec3 } from '../flight/route';
import { moodAt } from './journey';

export interface Pose {
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
  cam: THREE.Vector3;
  look: THREE.Vector3;
}

const N = KNOTS.length;
const Y = new THREE.Vector3(0, 1, 0);

const curve = (pick: (k: (typeof KNOTS)[number]) => Vec3): THREE.CatmullRomCurve3 =>
  new THREE.CatmullRomCurve3(
    KNOTS.map((k) => new THREE.Vector3(...k.at).add(new THREE.Vector3(...pick(k)))),
    false,
    'centripetal',
  );

const body = curve(() => [0, 0, 0]);
const cam = curve((k) => k.cam);
const look = curve((k) => k.look);
const camTall = curve((k) => k.camTall ?? k.cam);
const lookTall = curve((k) => k.lookTall ?? k.look);

const t = (k: number): number => Math.min(1, Math.max(0, k / (N - 1)));

const a = new THREE.Vector3();
const b = new THREE.Vector3();
const tan = new THREE.Vector3();
const tan2 = new THREE.Vector3();
const up = new THREE.Vector3();
const fwd = new THREE.Vector3();
const side = new THREE.Vector3();
const m = new THREE.Matrix4();
const roll = new THREE.Quaternion();
const climbQ = new THREE.Quaternion();
const away = new THREE.Vector3();
const cUp = new THREE.Vector3();
const cFwd = new THREE.Vector3();
const cSide = new THREE.Vector3();
const m2 = new THREE.Matrix4();
const yaw = new THREE.Quaternion();

/** The direction he is heading at `k`. */
function heading(k: number, out: THREE.Vector3): THREE.Vector3 {
  const e = 0.02;
  body.getPoint(t(k - e), a);
  body.getPoint(t(k + e), b);
  return out.subVectors(b, a).normalize();
}

/** The extra standing turn at `k` (knot `turn`, eased between knots). */
function turnAt(k: number): number {
  const i = Math.min(N - 2, Math.max(0, Math.floor(k)));
  const f = Math.min(1, Math.max(0, k - i));
  const e = f * f * (3 - 2 * f);
  const ta = KNOTS[i]?.turn ?? 0;
  const tb = KNOTS[i + 1]?.turn ?? 0;
  return ta + (tb - ta) * e;
}

/** Pose at knot position `k`; `tall` picks the portrait framing. */
export function poseAt(k: number, out: Pose, tall = false): Pose {
  body.getPoint(t(k), out.pos);
  (tall ? camTall : cam).getPoint(t(k), out.cam);
  (tall ? lookTall : look).getPoint(t(k), out.look);
  const fly = moodAt(k).fly;
  heading(k, tan);
  // Standing, or flying along where he goes, head first: never the half-lean in between (the
  // moods keep `fly` at 0 or 1; the turn from one to the other is short).
  up.copy(Y)
    .lerp(tan, 0.92 * THREE.MathUtils.smoothstep(fly, 0.15, 0.85))
    .normalize();
  fwd.copy(tan).addScaledVector(up, -tan.dot(up));
  if (fwd.lengthSq() < 1e-4) fwd.set(0, 0, -1);
  fwd.normalize();
  side.crossVectors(up, fwd).normalize();
  m.makeBasis(side, up, fwd);
  out.quat.setFromRotationMatrix(m);
  // Climbing straight up he would stand: instead he flies diagonally, head forward and up, away
  // from the camera, belly down, the way one flies, not stands (Elias, 20/12).
  const steep = THREE.MathUtils.smoothstep(Math.abs(tan.y), 0.55, 0.85) * fly;
  if (steep > 0.001) {
    away.subVectors(out.pos, out.cam).setY(0);
    if (away.lengthSq() < 1e-4) away.set(0, 0, -1);
    away.normalize();
    cUp
      .copy(Y)
      .multiplyScalar(Math.sign(tan.y) * 0.62)
      .addScaledVector(away, 0.78)
      .normalize();
    cFwd.copy(away).addScaledVector(cUp, -away.dot(cUp)).normalize();
    // Belly down: the front of the suit (+z) faces away and down from his head.
    cFwd.addScaledVector(Y, -0.9).addScaledVector(cUp, -cFwd.dot(cUp)).normalize();
    cSide.crossVectors(cUp, cFwd).normalize();
    m2.makeBasis(cSide, cUp, cFwd);
    climbQ.setFromRotationMatrix(m2);
    out.quat.slerp(climbQ, steep);
  }
  // Banking into turns.
  heading(k + 0.15, tan2);
  const lateral = tan2.sub(tan).dot(side);
  roll.setFromAxisAngle(fwd, THREE.MathUtils.clamp(-lateral * 4, -0.45, 0.45) * fly);
  out.quat.premultiply(roll);
  const turn = turnAt(k);
  if (turn !== 0) out.quat.premultiply(yaw.setFromAxisAngle(Y, turn));
  return out;
}

export function newPose(): Pose {
  return {
    pos: new THREE.Vector3(),
    quat: new THREE.Quaternion(),
    cam: new THREE.Vector3(),
    look: new THREE.Vector3(),
  };
}

export const KNOT_COUNT = N;
