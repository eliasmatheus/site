/**
 * Half turn, the path: one shot from the dawn door to frame 07 of the trip. He hangs before the
 * door, leans into flight, turns away from the sun and crosses the water to the rock; the camera
 * goes with him. Everything is a pure function of `u` (0 to 1), so the way back is the way out,
 * reversed. At u = 1 the body and the camera are, to the digit, the trip's own at s = 0.112.
 *
 * Angles: an azimuth is measured from -Z (where the church is) towards -X. The sun is on the left,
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

export interface Shot {
  pose: Pose;
  /** 0 hanging before the door, 1 flying. */
  fly: number;
  /** How far the night has him, 0 at the door to 1 at the rock (light on the suit, fog). */
  night: number;
}

export interface Path {
  at(u: number, camera: THREE.PerspectiveCamera): Shot;
  /** Rebuild the approach for a new screen shape. */
  resize(aspect: number): void;
  /** Azimuth of the sun on this shape of screen (radians). */
  readonly sun: number;
}

const clamp = THREE.MathUtils.clamp;
const ease = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
};

const Y = new THREE.Vector3(0, 1, 0);
const mix = THREE.MathUtils.lerp;
// The last handle spans one third of the incoming trip velocity in opening units.
const TRIP_SPAN = 0.03;

export function createPath(aspect: number): Path {
  const pose = newPose();
  const route = newPose();
  const eye = new THREE.PerspectiveCamera();
  const pointer = new THREE.Vector2();
  const head = new THREE.Vector3();
  const flat = new THREE.Vector3();
  const face = new THREE.Vector3();
  const side = new THREE.Vector3();
  const up = new THREE.Vector3();
  const front = new THREE.Vector3();
  const basis = new THREE.Matrix4();
  const tilt = new THREE.Quaternion();
  const bank = new THREE.Quaternion();
  const open = new THREE.Euler();
  const ray = new THREE.Vector3();
  const aim = new THREE.Vector3();
  const shot: Shot = { pose, fly: 0, night: 0 };
  const curve = new THREE.CubicBezierCurve3();
  let tall = false;
  let sun = 0;
  const resize = (a: number): void => {
    tall = a < 1;
    eye.aspect = a;
    sun = (tall ? 62 : 91) * DEG;
    poseAt(K07, route, tall);
    curve.v0.set(tall ? -7 : -5, 1.42, tall ? 9 : 8);
    curve.v1.set(tall ? -8.7 : -8, 3.6, -5);
    const before = newPose();
    const ds = 0.0001;
    poseAt(knotAt(S07 - ds), before, tall);
    curve.v2.copy(route.pos).lerp(before.pos, TRIP_SPAN / (3 * ds));
    curve.v3.copy(route.pos);
  };
  resize(aspect);

  return {
    get sun() {
      return sun;
    },
    resize,
    at(x, camera) {
      const u = clamp(x, 0, 1);
      const t = u * u * (2 - u);
      curve.getPoint(t, pose.pos);
      curve.getTangent(t, head);
      flat.copy(head).setY(0).normalize();
      const fly = ease(0.09, 0.36, u);
      const bearing = Math.atan2(-flat.x, -flat.z);
      azimuth(mix(sun + 14 * DEG, bearing, ease(0.015, 0.25, u)), face);
      side.crossVectors(Y, face).normalize();
      pose.quat.setFromRotationMatrix(basis.makeBasis(side, Y, face));
      const attack = 0.25 + 0.4 * Math.asin(head.y) + 0.07 * Math.cos(10 * u);
      up.copy(flat).multiplyScalar(Math.cos(attack)).addScaledVector(Y, Math.sin(attack));
      front.copy(flat).multiplyScalar(Math.sin(attack)).addScaledVector(Y, -Math.cos(attack));
      side.crossVectors(up, front).normalize();
      tilt.setFromRotationMatrix(basis.makeBasis(side, up, front));
      pose.bank = -0.32 * Math.sin(Math.PI * u) * fly;
      tilt.premultiply(bank.setFromAxisAngle(head, -pose.bank));
      pose.quat.slerp(tilt, fly);
      pose.gaze
        .copy(face)
        .lerp(head, fly)
        .addScaledVector(Y, -0.09 * fly)
        .normalize();
      pose.arch = 0.4 * fly;
      pose.lift = 0.32 * fly;
      pose.legs = 0.28 * fly;
      // Follow the bend one shoulder behind him. The opening ray is fixed by the poster.
      const follow = THREE.MathUtils.smoothstep(u + 0.82 * u * (1 - u), 0.065, 0.87);
      const fov = tall ? 58 : 40;
      const tan = Math.tan((fov * DEG) / 2);
      ray
        .set((tall ? 0.42 : 0.35) * tan * camera.aspect, (tall ? -0.06 : -0.1) * tan, -1)
        .normalize()
        .applyEuler(open.set((tall ? -2 : 0) * DEG, (tall ? 60 : 88) * DEG, 0, 'YXZ'));
      const start = Math.atan2(-ray.x, -ray.z);
      const shoulder = mix(tall ? 18 : 31, tall ? 21 : 36, ease(0.45, 0.85, u));
      const boom = mix(start, bearing + shoulder * DEG, follow);
      const radius = tall ? 7.6 : 7.2;
      const height = -radius * ray.y;
      const distance = mix(Math.sqrt(radius * radius - height * height), tall ? 6.4 : 5.7, follow);
      camera.position.copy(pose.pos).addScaledVector(azimuth(boom, ray), -distance);
      camera.position.y += mix(height, 0.62, follow);
      // Looking one boom length down his tangent bisects the angle at the shoulder.
      const pan = boom + mix((tall ? 60 : 88) * DEG - start, -shoulder * 0.5 * DEG, follow);
      camera.rotation.set(mix(tall ? -2 : 0, 1, follow) * DEG, pan, 0, 'YXZ');
      camera.fov = mix(fov, tall ? 79 : 48, follow);
      // Sample the actual incoming flight, including its changing lens and body attitude.
      const join = ease(0.64, 0.98, u);
      if (join > 0) {
        const s = S07 + (u - 1) * TRIP_SPAN;
        const k = knotAt(s);
        const mood = moodAt(k);
        poseAt(k, route, tall);
        applyCamera(eye, route, {
          fov: tall ? mood.fovTall : mood.fov,
          speed: 0,
          time: 0,
          dt: 0.016,
          pointer,
          reduced: true,
          k,
          words: 0,
          s,
        });
        pose.pos.lerp(route.pos, join);
        pose.quat.slerp(route.quat, join);
        pose.gaze.lerp(route.gaze, join).normalize();
        pose.arch = mix(pose.arch, route.arch, join);
        pose.lift = mix(pose.lift, route.lift, join);
        pose.legs = mix(pose.legs, route.legs, join);
        pose.bank = mix(pose.bank, route.bank, join);
        camera.position.lerp(eye.position, join);
        eye.getWorldDirection(aim);
        camera.rotation.set(
          mix(camera.rotation.x, Math.asin(aim.y), join),
          mix(camera.rotation.y, Math.atan2(-aim.x, -aim.z), join),
          0,
          'YXZ',
        );
        camera.fov = mix(camera.fov, eye.fov, join);
      }
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      shot.fly = fly;
      shot.night = THREE.MathUtils.smoothstep(u, 0.38, 0.9);
      return shot;
    },
  };
}
