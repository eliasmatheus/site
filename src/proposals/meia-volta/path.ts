/**
 * Half turn, the path: one shot from the dawn door to frame 07 of the trip. He hangs before the
 * door, leans into flight, turns away from the sun and crosses the water to the rock; the camera
 * goes with him. Everything is a pure function of `u` (0 to 1), so the way back is the way out,
 * reversed. At u = 1 the body and the camera are, to the digit, the trip's own at s = 0.112.
 *
 * Angles: an azimuth is measured from -Z (where the church is) towards -X. The sun is at SUN_AZ,
 * the church near 0, so turning right brings the night in.
 */
import * as THREE from 'three';
import { newPose, poseAt, type Pose } from '../unified/core/flight';
import { knotAt, moodAt } from '../unified/core/journey';
import { applyCamera } from '../unified/flight/camera';

/** Frame 07 of the trip, and its knot. */
export const S07 = 0.112;
export const K07 = knotAt(S07);

const DEG = Math.PI / 180;

/** Level direction of an azimuth. */
export function azimuth(a: number, out = new THREE.Vector3()): THREE.Vector3 {
  return out.set(-Math.sin(a), 0, -Math.cos(a));
}

/** A camera key: where it looks, its lens, and where he sits in the frame. */
interface Key {
  u: number;
  /** Azimuth and pitch of the sightline (degrees), vertical field of view (degrees). */
  az: number;
  pitch: number;
  fov: number;
  /** Distance to his waist (metres) and his waist on screen (-1 to 1, y up). */
  dist: number;
  x: number;
  y: number;
}

/**
 * One way over the water for each shape of screen. A narrow screen holds half the horizon of a
 * wide one: for the sun and the church to share a frame, its sun stands nearer the church.
 */
interface Way {
  /** Azimuth of the sun (degrees). */
  sun: number;
  /** Where he starts: the bearing of the church from there (degrees) and how far it is (metres). */
  bearing: number;
  far: number;
  /** Where he is with the church a third of a turn away (x, y, z). */
  near: readonly [number, number, number];
  keys: readonly Key[];
}
const WIDE: Way = {
  sun: 91,
  bearing: 35,
  far: 196,
  near: [23, 2.4, -24],
  keys: [
    { u: 0, az: 88, pitch: 0, fov: 40, dist: 7.2, x: 0.35, y: -0.1 },
    { u: 0.3, az: 62, pitch: 1, fov: 51, dist: 6.6, x: -0.02, y: -0.14 },
    { u: 0.56, az: 49, pitch: 1.8, fov: 49, dist: 6.2, x: -0.3, y: -0.16 },
    { u: 0.8, az: 39, pitch: 3, fov: 46, dist: 6.6, x: -0.62, y: -0.2 },
  ],
};
const TALL: Way = {
  sun: 62,
  bearing: 35,
  far: 240,
  near: [24, 2.3, -4],
  keys: [
    { u: 0, az: 60, pitch: -2, fov: 58, dist: 7.6, x: 0.42, y: -0.06 },
    { u: 0.3, az: 47, pitch: 0, fov: 70, dist: 7.2, x: -0.1, y: -0.24 },
    { u: 0.56, az: 36, pitch: 1, fov: 68, dist: 7.4, x: -0.36, y: -0.26 },
    { u: 0.8, az: 24, pitch: 1.6, fov: 66, dist: 8.4, x: -0.62, y: -0.36 },
  ],
};
/** The middle of the church (x, z). */
const CHURCH = [0, -70] as const;

export interface Shot {
  pose: Pose;
  /** 0 hanging before the door, 1 flying. */
  fly: number;
  /** How far the night has him, 0 at the door to 1 at the rock (light on the suit, fog). */
  night: number;
}

export interface Path {
  at(u: number, camera: THREE.PerspectiveCamera): Shot;
  /** Recomputes the last key, the trip's own camera, for a new screen shape. */
  resize(aspect: number): void;
  /** Azimuth of the sun on this shape of screen (radians). */
  readonly sun: number;
}

const clamp = THREE.MathUtils.clamp;
const ease = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
};

/** Cubic Hermite through the keys, tangents limited so a value never overshoots (Fritsch-Carlson). */
function track(us: readonly number[], vs: readonly number[]): (u: number) => number {
  const n = us.length;
  const U = (i: number): number => us[i] ?? 0;
  const V = (i: number): number => vs[i] ?? 0;
  const d = us.slice(1).map((x, i) => (V(i + 1) - V(i)) / (x - U(i)));
  const m = us.map((_, i) => {
    if (i === 0) return 0;
    if (i === n - 1) return (d[n - 2] ?? 0) * 0.35;
    const a = d[i - 1] ?? 0;
    const b = d[i] ?? 0;
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  return (u) => {
    let i = 0;
    while (i < n - 2 && u > U(i + 1)) i++;
    const h = U(i + 1) - U(i);
    const t = clamp((u - U(i)) / h, 0, 1);
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      V(i) * (2 * t3 - 3 * t2 + 1) +
      (m[i] ?? 0) * h * (t3 - 2 * t2 + t) +
      V(i + 1) * (3 * t2 - 2 * t3) +
      (m[i + 1] ?? 0) * h * (t3 - t2)
    );
  };
}

const Y = new THREE.Vector3(0, 1, 0);

export function createPath(aspect: number): Path {
  const pose = newPose();
  const end = newPose();
  const endCam = new THREE.PerspectiveCamera(40, aspect, 0.1, 2200);
  const mood = moodAt(K07);

  const head = new THREE.Vector3();
  const flat = new THREE.Vector3();
  const face = new THREE.Vector3();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const S = new THREE.Vector3();
  const U = new THREE.Vector3();
  const F = new THREE.Vector3();
  const m = new THREE.Matrix4();
  const qUp = new THREE.Quaternion();
  const qFly = new THREE.Quaternion();
  const qBank = new THREE.Quaternion();
  const ray = new THREE.Vector3();
  const shot: Shot = { pose, fly: 0, night: 0 };

  let way = WIDE;
  let curve = new THREE.CatmullRomCurve3();
  // His way over the water. He turns in the air before he leaves, so the door is still there
  // when the church first shows; then he crosses and comes round to the front of it.
  const lay = (tall: boolean): void => {
    way = tall ? TALL : WIDE;
    const before = newPose();
    poseAt(K07 - 0.12, before, tall);
    const arrive = end.pos.clone().sub(before.pos).normalize();
    const b = way.bearing * DEG;
    const start = new THREE.Vector3(
      CHURCH[0] + Math.sin(b) * way.far,
      1.42,
      CHURCH[1] + Math.cos(b) * way.far,
    );
    const near = new THREE.Vector3(...way.near);
    curve = new THREE.CatmullRomCurve3(
      [
        start,
        start.clone().lerp(near, 0.02).setY(1.55),
        start.clone().lerp(near, 0.34).setY(2.2),
        start.clone().lerp(near, 0.7).setY(2.4),
        near,
        end.pos
          .clone()
          .addScaledVector(arrive, -9)
          .add(new THREE.Vector3(3.4, 0, 0)),
        end.pos.clone(),
      ],
      false,
      'centripetal',
    );
    curve.arcLengthDivisions = 800;
    const all = curve.getLength();
    const part = curve.getLengths(800);
    // Share of the way at which he passes `near`.
    let best = 0;
    let least = Infinity;
    for (let i = 0; i <= 800; i++) {
      const gap = curve.getPoint(i / 800, a).distanceTo(near);
      if (gap < least) {
        least = gap;
        best = (part[i] ?? 0) / all;
      }
    }
    // He hangs, leaves slowly, crosses fast and eases in: the church grows evenly to the eye.
    along = track([0, 0.07, 0.3, 0.56, 0.8, 1], [0, 0.001, 0.0086, best * 0.6, best, 1]);
  };
  let along = track([0, 1], [0, 1]);

  let tracks: ((u: number) => number)[] = [];
  const resize = (a: number): void => {
    const tall = a < 1;
    poseAt(K07, end, tall);
    lay(tall);
    endCam.aspect = a;
    applyCamera(endCam, end, {
      fov: tall ? mood.fovTall : mood.fov,
      speed: 0,
      time: 0,
      dt: 0.016,
      pointer: new THREE.Vector2(),
      reduced: true,
      k: K07,
      words: 0,
      s: S07,
    });
    endCam.updateMatrixWorld();
    const f = endCam.getWorldDirection(new THREE.Vector3());
    const p = end.pos.clone().project(endCam);
    const last: Key = {
      u: 1,
      az: Math.atan2(-f.x, -f.z) / DEG,
      pitch: Math.asin(f.y) / DEG,
      fov: endCam.fov,
      dist: endCam.position.distanceTo(end.pos),
      x: p.x,
      y: p.y,
    };
    const keys = [...way.keys, last];
    const us = keys.map((k) => k.u);
    tracks = (['az', 'pitch', 'fov', 'dist', 'x', 'y'] as const).map((n) =>
      track(
        us,
        keys.map((k) => k[n]),
      ),
    );
  };
  resize(aspect);

  const heading = (t: number, out: THREE.Vector3): THREE.Vector3 =>
    out
      .subVectors(
        curve.getPointAt(clamp(t + 0.035, 0, 1), a),
        curve.getPointAt(clamp(t - 0.005, 0, 1), b),
      )
      .normalize();

  return {
    get sun() {
      return way.sun * DEG;
    },
    resize,
    at(x, camera) {
      const u = clamp(x, 0, 1);
      const t = along(u);
      curve.getPointAt(t, pose.pos);
      const fly = ease(0.045, 0.25, u);
      // Where he goes; at the very end, the trip's own pose takes over.
      heading(t, head);
      // He looks at the church, not down the curve: his body points there and the camera, still
      // coming round, sees him from the side.
      a.set(-1, pose.pos.y, -58).sub(pose.pos).normalize();
      head.lerp(a, ease(0.08, 0.26, u) * 0.85).normalize();
      flat.set(head.x, 0, head.z).normalize();
      // Upright he faces the door; as he leans he turns to where he goes.
      azimuth((way.sun + 14) * DEG, face)
        .lerp(flat, ease(0.03, 0.2, u))
        .normalize();
      S.crossVectors(Y, face).normalize();
      m.makeBasis(S, Y, face);
      qUp.setFromRotationMatrix(m);

      // Flying: chest up a little, along his way (more upright than core/flight.ts: the way is short).
      const elev = Math.asin(clamp(head.y, -1, 1));
      const bodyElev = elev * 0.4 + THREE.MathUtils.lerp(0.86, 0.68, ease(0.22, 0.6, u));
      U.copy(flat).multiplyScalar(Math.cos(bodyElev)).addScaledVector(Y, Math.sin(bodyElev));
      F.copy(flat).multiplyScalar(Math.sin(bodyElev)).addScaledVector(Y, -Math.cos(bodyElev));
      S.crossVectors(U, F).normalize();
      m.makeBasis(S, U, F);
      qFly.setFromRotationMatrix(m);
      // Into the turn: he leans to his right as the camera comes round.
      const lean = 0.3 * ease(0.06, 0.2, u) + 0.24 * ease(0.4, 0.75, u);
      pose.bank = -0.3 * ease(0.06, 0.2, u) * fly;
      qFly.premultiply(qBank.setFromAxisAngle(head, lean));
      pose.gaze.copy(head).addScaledVector(Y, -0.1).normalize();
      const need = Math.atan2(pose.gaze.dot(U), pose.gaze.dot(F)) + 0.17;
      const arch = clamp(need * 0.62, 0, 0.5);
      pose.arch = arch * fly;
      pose.lift = clamp(need - arch, 0, 0.32) * fly;
      pose.legs = 0.18 * fly;
      pose.quat.slerpQuaternions(qUp, qFly, fly);

      const own = ease(0.7, 0.985, u);
      if (own > 0) {
        pose.quat.slerp(end.quat, own);
        pose.arch += (end.arch - pose.arch) * own;
        pose.lift += (end.lift - pose.lift) * own;
        pose.bank += (end.bank - pose.bank) * own;
        pose.legs += (end.legs - pose.legs) * own;
      }

      const [az = 0, pitch = 0, fov = 40, dist = 6, sx = 0, sy = 0] = tracks.map((f) => f(u));
      camera.fov = fov;
      camera.rotation.set(pitch * DEG, az * DEG, 0, 'YXZ');
      camera.updateProjectionMatrix();
      const tan = Math.tan((fov * DEG) / 2);
      ray
        .set(sx * tan * camera.aspect, sy * tan, -1)
        .normalize()
        .applyQuaternion(camera.quaternion);
      camera.position.copy(pose.pos).addScaledVector(ray, -dist);
      camera.updateMatrixWorld();
      shot.fly = fly;
      shot.night = THREE.MathUtils.smoothstep(u, 0.56, 0.98);
      return shot;
    },
  };
}
