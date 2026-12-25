/**
 * The flight as curves: where he is, how he is turned, where the camera is and what it looks at,
 * all as pure functions of the knot position `k`. Pure, so the light trail can be drawn ahead of
 * time from the very poses he will take, and so the way back is the way out, reversed.
 *
 * How he holds himself is decided here too, in one place (`stanceAt`): standing on the stone,
 * hanging mid-step (the ad, above the clouds, the conductor), or flying. In flight he looks where
 * he goes: the body follows the route (up and down with it, banking into turns), carried a little
 * chest up, and the helmet (fixed to his chest, as in a real suit) is brought level by arching the
 * back (core/astronaut.ts, `arch`), never facing the water.
 *
 * Owner: the flight (pose and motion). The route (knots) and the camera's behaviour on top of
 * these curves are in flight/.
 */
import * as THREE from 'three';
import { KNOTS, type Vec3 } from '../flight/route';

export interface Pose {
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
  cam: THREE.Vector3;
  look: THREE.Vector3;
  /** Where his helmet should face (world, unit). */
  gaze: THREE.Vector3;
  /** How far he arches his back to bring the helmet up to `gaze` (radians). */
  arch: number;
  /** The rest of the way, lifting his head on the neck (radians). */
  lift: number;
  /** Bank into the turn (radians, + to his left). */
  bank: number;
  /** How far his legs trail up behind him, towards his back (0 to 1, see core/astronaut.ts). */
  legs: number;
}

export interface Stance {
  /** 0 upright (standing or hanging) to 1 flying. */
  fly: number;
  /** 0 to 1: hanging in the air, mid-step (only while upright). */
  hover: number;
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
/**
 * The same offsets in body space, without his position: see `poseAt`, the hairpins. Uniform
 * Catmull-Rom, so the speed is continuous through each knot in `k` itself.
 */
const offsets = (pick: (k: (typeof KNOTS)[number]) => Vec3): THREE.CatmullRomCurve3 =>
  new THREE.CatmullRomCurve3(
    KNOTS.map((k) => new THREE.Vector3(...pick(k))),
    false,
    'catmullrom',
    0.5,
  );
const camOff = offsets((k) => k.cam);
const lookOff = offsets((k) => k.look);
const camOffTall = offsets((k) => k.camTall ?? k.cam);
const lookOffTall = offsets((k) => k.lookTall ?? k.look);

const t = (k: number): number => Math.min(1, Math.max(0, k / (N - 1)));
const at = (id: string): number => {
  const i = KNOTS.findIndex((k) => k.id === id);
  if (i < 0) throw new Error(`No knot "${id}" in flight/route.ts`);
  return i;
};
const clamp = THREE.MathUtils.clamp;
/** Smoothstep with zero slope and zero curvature at both ends: a change with a start and an end. */
const ease = (a: number, b: number, x: number): number => {
  const u = clamp((x - a) / (b - a), 0, 1);
  return u * u * u * (u * (u * 6 - 15) + 10);
};

// The stance, knot by knot (Elias: standing on the stone, hanging mid-step at the ad, above the
// clouds and before the black hole, flying everywhere else). Each change takes about half a knot,
// eased at both ends, and the camera's own smoothing (core/app.ts) keeps it from snapping at speed.
const K = {
  turn: at('turn'),
  approach: at('approach'),
  shore: at('shore'),
  roof: at('roof'),
  cloud: at('cloud'),
  click: at('click'),
  above: at('above'),
  gate3: at('gate3'),
  dawn: at('dawn'),
  lift: at('lift'),
  door: at('door'),
  nave2: at('nave2'),
  apse: at('apse'),
  photograph: at('photograph'),
  descent: at('descent'),
  home: at('home'),
  test: at('test'),
  arrival: at('rebuildIn'),
  scale: at('scale'),
};

/**
 * The bridge (terço do meio, código): from the dive to the tunnel he flies prone, close to the
 * line of flight, the way the frames have him (Elias: in flight, a flying pose, feet pointed,
 * looking where he goes; never standing and leaning). 0 outside, 1 over the bridge.
 */
function proneAt(k: number): number {
  return ease(K.test + 0.25, K.test + 0.7, k) * (1 - ease(K.scale + 0.45, K.scale + 0.8, k));
}
/** Windows where he is upright: [up from, up by, down from, down by] (knots). */
const UPRIGHT: readonly (readonly [number, number, number, number, boolean])[] = [
  // The stone at the start: standing, lifting off into the gorge.
  [-1, 0, K.turn + 0.2, K.approach - 0.05, false],
  // The ad's place: he stops before the portal, upright, taking it in (Elias liked it); when he
  // moves again he leans back into flight and crosses it flying (Elias, 20/12).
  [K.shore + 0.15, K.roof - 0.1, K.cloud + 0.06, K.cloud + 0.3, true],
  // It ran: past the portal he slows and hangs again by the line, until the climb.
  [K.cloud + 0.7, K.click - 0.06, K.click + 0.08, K.click + 0.62, true],
  // Above the clouds, among the arcs.
  [K.above - 0.75, K.above - 0.1, K.gate3 + 0.05, K.gate3 + 0.65, true],
  // Before the black hole, facing it.
  [K.dawn - 0.75, K.dawn - 0.2, K.photograph - 0.65, K.photograph - 0.1, true],
  // Home, on the stone.
  // He comes upright as he nears the stone, before the camera closes in for the last portrait.
  [K.descent - 0.3, K.descent + 0.4, N + 1, N + 2, false],
];

export function stanceAt(k: number, out: Stance = { fly: 0, hover: 0 }): Stance {
  let upright = 0;
  let hover = 0;
  for (const [a, b, c, d, hangs] of UPRIGHT) {
    const w = ease(a, b, k) * (1 - ease(c, d, k));
    if (w > upright) upright = w;
    if (hangs && w > hover) hover = w;
  }
  out.fly = 1 - upright;
  out.hover = hover;
  return out;
}

const a = new THREE.Vector3();
const b = new THREE.Vector3();
const head = new THREE.Vector3();
const ahead = new THREE.Vector3();
const behind = new THREE.Vector3();
const flat = new THREE.Vector3();
const face = new THREE.Vector3();
const U = new THREE.Vector3();
const F = new THREE.Vector3();
const S = new THREE.Vector3();
const m = new THREE.Matrix4();
const qUp = new THREE.Quaternion();
const qFly = new THREE.Quaternion();
const qBank = new THREE.Quaternion();
const yaw = new THREE.Quaternion();
const stance: Stance = { fly: 0, hover: 0 };

/** Direction of the chord from `k0` to `k1` on his path. */
function chord(k0: number, k1: number, out: THREE.Vector3): THREE.Vector3 {
  body.getPoint(t(k0), a);
  body.getPoint(t(k1), b);
  out.subVectors(b, a);
  const l = out.length();
  return l > 1e-5 ? out.divideScalar(l) : out.set(0, 0, -1);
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

/**
 * How much he faces a knot's `face` point at `k` (eased between knots), and the level direction to
 * it from `pos` in `out`.
 */
function faceAt(k: number, pos: THREE.Vector3, out: THREE.Vector3): number {
  const i = Math.min(N - 2, Math.max(0, Math.floor(k)));
  const f = Math.min(1, Math.max(0, k - i));
  const e = f * f * (3 - 2 * f);
  const fa = KNOTS[i]?.face;
  const fb = KNOTS[i + 1]?.face;
  const w = (fa ? 1 - e : 0) + (fb ? e : 0);
  const target = fa && (!fb || e < 0.5) ? fa : fb;
  if (!target || w <= 0) return 0;
  out.set(target[0] - pos.x, 0, target[2] - pos.z);
  if (out.lengthSq() < 1e-6) return 0;
  out.normalize();
  return w;
}

/**
 * Through the ad's portal the route dips towards the water; he rises over the dip instead, so
 * his boots clear the doorway's foot plainly, on screen too (Elias: never touch without a reason).
 * Metres, 0 outside the crossing.
 */
const CROSS_LIFT = 0.9;
function crossLift(k: number): number {
  const a = K.cloud + 0.06;
  const m = K.cloud + 0.45;
  const b = K.click - 0.06;
  return CROSS_LIFT * ease(a, m, k) * (1 - ease(m, b, k));
}

/** How far the body is carried above the line of flight, chest up (radians). */
const ATTACK = 0.42;
/**
 * Through the church (Elias, 24/12: never upright there, as if standing): the camera follows close
 * behind him at about his height, so a chest carried high and a back fully arched read as a man
 * standing with his legs hanging. There he flies lower and straighter, rolled a little about his
 * own line of flight so the camera sees him gliding on the diagonal, the legs trailing a little
 * higher, toes pointed. Eased in through the door and out before the apse.
 */
const CHURCH = { attack: 0.3, arch: 0.3, roll: 0.55, legs: 0.2 };
function churchAt(k: number): number {
  return ease(K.lift + 0.3, K.door, k) * (1 - ease(K.nave2 + 0.3, K.apse, k));
}
/** Most the back arches to bring the helmet up (radians, spread over the spine). */
const ARCH_MAX = 0.55;
/** Most he lifts his head on the neck (radians). */
const LIFT_MAX = 0.32;
/** The visor looks a little below the front of his chest (the suit's model). */
const VISOR_DIP = 0.17;
/** He looks a little below the line ahead, where he is going, not at the sky. */
const GAZE_DIP = 0.1;

/**
 * Pose at knot position `k`; `tall` picks the portrait framing. `flyNow` replaces the stance's own
 * `fly` (core/app.ts eases it in time, so a change of stance never snaps at any scroll speed).
 */
export function poseAt(k: number, out: Pose, tall = false, flyNow?: number): Pose {
  body.getPoint(t(k), out.pos);
  out.pos.y += crossLift(k);
  (tall ? camTall : cam).getPoint(t(k), out.cam);
  (tall ? lookTall : look).getPoint(t(k), out.look);
  // Interpolate the boom in body space on the hairpins. Independent world-space
  // splines otherwise cut inside the turn and overtake the traveller. A spline of the offsets
  // keeps the camera's speed continuous through every knot, and it takes over from the world
  // splines (and hands back to them) over a third of a knot, never in one frame: done by `test`
  // and begun after `dawnIn`, so the world splines' own kinks at those knots never show.
  const boom = ease(K.test - 0.35, K.test, k) * (1 - ease(K.scale + 2, K.scale + 2.35, k));
  if (boom > 0) {
    (tall ? camOffTall : camOff).getPoint(t(k), a).add(out.pos);
    (tall ? lookOffTall : lookOff).getPoint(t(k), b).add(out.pos);
    out.cam.lerp(a, boom);
    out.look.lerp(b, boom);
  }
  stanceAt(k, stance);
  const fly = flyNow ?? stance.fly;

  // Where he is going: a chord a little ahead (he anticipates).
  chord(k - 0.06, k + 0.24, head);
  // Upright he faces the route right where he is (the stands Elias approved were framed on it).
  chord(k - 0.02, k + 0.02, face);

  // Upright: facing where the route takes him, level, or the point a knot names.
  flat.set(face.x, 0, face.z);
  if (flat.lengthSq() < 1e-6) flat.set(0, 0, -1);
  flat.normalize();
  const fw = faceAt(k, out.pos, b);
  if (fw > 0) flat.lerp(b, fw);
  if (flat.lengthSq() < 1e-6) flat.set(0, 0, -1);
  flat.normalize();
  S.crossVectors(Y, flat).normalize();
  m.makeBasis(S, Y, flat);
  qUp.setFromRotationMatrix(m);

  // Flying: the body along the route, chest up by ATTACK, belly towards the way down-ahead.
  const elev = Math.asin(clamp(head.y, -1, 1));
  const church = churchAt(k);
  flat.set(head.x, 0, head.z);
  if (flat.lengthSq() < 1e-3) {
    // Straight up or down: away from the camera.
    flat.subVectors(out.pos, out.cam).setY(0);
    if (flat.lengthSq() < 1e-4) flat.set(0, 0, -1);
  }
  flat.normalize();
  // On a gentle slope the body stays near level, chest up; on a steep climb it leans well into the
  // route, body straight, the head no longer craned back.
  const steep = THREE.MathUtils.smoothstep(elev, 0.45, 1.0);
  const prone = proneAt(k);
  const bodyElev = THREE.MathUtils.lerp(
    clamp(
      THREE.MathUtils.lerp(
        elev * 0.4 + THREE.MathUtils.lerp(ATTACK, CHURCH.attack, church),
        Math.min(elev - 0.2, 0.95),
        steep,
      ),
      -0.35,
      1.2,
    ),
    // Prone: along the line of flight, a little chest up, diving head first on the way down.
    clamp(elev * 0.67 + 0.04 - 0.28 * (1 - ease(K.arrival, K.arrival + 0.68, k)), -0.9, 0.9),
    prone,
  );
  U.copy(flat).multiplyScalar(Math.cos(bodyElev)).addScaledVector(Y, Math.sin(bodyElev));
  F.copy(flat).multiplyScalar(Math.sin(bodyElev)).addScaledVector(Y, -Math.cos(bodyElev));
  S.crossVectors(U, F).normalize();
  m.makeBasis(S, U, F);
  qFly.setFromRotationMatrix(m);

  // Banking into turns: how much the heading swings sideways over the next stretch.
  chord(k + 0.05, k + 0.4, ahead);
  chord(k - 0.35, k - 0.0, behind);
  const swing = ahead.sub(behind).dot(S);
  out.bank = clamp(swing * 1.1, -0.32, 0.32) * fly * (1 - 0.88 * prone);
  // + is to his left (S): the left side goes down, a negative turn about where he heads.
  qBank.setFromAxisAngle(head, -out.bank);
  qFly.premultiply(qBank);
  // In the church, the roll about his own line of flight (CHURCH).
  if (church > 0) qFly.premultiply(qBank.setFromAxisAngle(head, CHURCH.roll * church));

  // He looks where he goes, a little below the line ahead.
  out.gaze.copy(head).addScaledVector(Y, -GAZE_DIP).normalize();
  // What brings the visor (his chest's front, F, and the visor's own dip) up to the gaze, in his
  // own plane: mostly from the back, the rest from the neck (more would open the collar).
  const need = Math.atan2(out.gaze.dot(U), out.gaze.dot(F)) + VISOR_DIP;
  const arch = clamp(need * 0.62, 0, THREE.MathUtils.lerp(ARCH_MAX, CHURCH.arch, church));
  const straight = 1 - 0.4 * steep;
  out.arch = arch * fly * straight;
  out.lift = clamp(need - arch, 0, LIFT_MAX) * fly * straight;
  out.legs = CHURCH.legs * church * fly;

  out.quat.slerpQuaternions(qUp, qFly, fly);
  // The knots' standing turns (the portraits, the conductor) belong to him upright.
  const turn = turnAt(k) * (1 - fly);
  if (turn !== 0) out.quat.premultiply(yaw.setFromAxisAngle(Y, turn));
  return out;
}

export function newPose(): Pose {
  return {
    pos: new THREE.Vector3(),
    quat: new THREE.Quaternion(),
    cam: new THREE.Vector3(),
    look: new THREE.Vector3(),
    gaze: new THREE.Vector3(0, 0, -1),
    arch: 0,
    lift: 0,
    bank: 0,
    legs: 0,
  };
}

export const KNOT_COUNT = N;
