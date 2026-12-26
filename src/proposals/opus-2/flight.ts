/**
 * The flight as curves: where he is, how he is turned, where the camera is and what it looks at,
 * all as pure functions of the knot position `k`. Pure, so the light trail can be drawn ahead of
 * time from the very poses he will take.
 */
import * as THREE from 'three';
import { KNOTS, moodAt } from './journey';

export interface Pose {
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
  cam: THREE.Vector3;
  look: THREE.Vector3;
}

const N = KNOTS.length;
const Y = new THREE.Vector3(0, 1, 0);

const body = new THREE.CatmullRomCurve3(
  KNOTS.map((k) => new THREE.Vector3(...k.at)),
  false,
  'centripetal',
);
const curve = (pick: (k: (typeof KNOTS)[number]) => readonly [number, number, number]) =>
  new THREE.CatmullRomCurve3(
    KNOTS.map((k) => new THREE.Vector3(...k.at).add(new THREE.Vector3(...pick(k)))),
    false,
    'centripetal',
  );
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

/** The direction he is heading at `k`. */
function heading(k: number, out: THREE.Vector3): THREE.Vector3 {
  const e = 0.02;
  body.getPoint(t(k - e), a);
  body.getPoint(t(k + e), b);
  return out.subVectors(b, a).normalize();
}

/** Pose at knot position `k`; `tall` picks the portrait framing. */
export function poseAt(k: number, out: Pose, tall = false): Pose {
  body.getPoint(t(k), out.pos);
  (tall ? camTall : cam).getPoint(t(k), out.cam);
  (tall ? lookTall : look).getPoint(t(k), out.look);
  const fly = moodAt(k).fly;
  heading(k, tan);
  // Leaning into the flight: his up tips towards where he goes, as far as he flies.
  up.copy(Y)
    .lerp(tan, 0.62 * fly)
    .normalize();
  fwd.copy(tan).addScaledVector(up, -tan.dot(up));
  if (fwd.lengthSq() < 1e-4) fwd.set(0, 0, -1);
  fwd.normalize();
  side.crossVectors(up, fwd).normalize();
  m.makeBasis(side, up, fwd);
  out.quat.setFromRotationMatrix(m);
  // Banking into turns.
  heading(k + 0.15, tan2);
  const lateral = tan2.sub(tan).dot(side);
  roll.setFromAxisAngle(fwd, THREE.MathUtils.clamp(-lateral * 4, -0.45, 0.45) * fly);
  out.quat.premultiply(roll);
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
