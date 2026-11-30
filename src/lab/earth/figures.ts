/**
 * The traveller and the ship, built from primitives as stand-ins for real models.
 *
 * The traveller: a generic white suit, helmet off and held at the hip, a thin cyan light at
 * the collar and the wrists (the style of the miniature spaceman films, no name, no logo).
 * Facing the visitor, waiting for them. The ship: an original lander resting on four legs,
 * hatch open and lit, ready to leave.
 */
import * as THREE from 'three';

const suit = new THREE.MeshStandardMaterial({ color: 0xe9e6df, roughness: 0.78 });
const joint = new THREE.MeshStandardMaterial({ color: 0xa6a39d, roughness: 0.85 });
const dark = new THREE.MeshStandardMaterial({ color: 0x5b5753, roughness: 0.7 });
const skin = new THREE.MeshStandardMaterial({ color: 0xb08a72, roughness: 0.55 });
const hair = new THREE.MeshStandardMaterial({ color: 0x17120f, roughness: 0.9 });
const glow = new THREE.MeshStandardMaterial({
  color: 0x0a2a30,
  emissive: 0x7fe6ff,
  emissiveIntensity: 3,
});
const visor = new THREE.MeshPhysicalMaterial({
  color: 0x0c0c10,
  metalness: 1,
  roughness: 0.06,
  clearcoat: 1,
});

const up = new THREE.Vector3(0, 1, 0);

/** A capsule from a to b. */
function limb(a: THREE.Vector3, b: THREE.Vector3, r: number, mat: THREE.Material): THREE.Mesh {
  const len = a.distanceTo(b);
  const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(0.001, len), 6, 14), mat);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize());
  return mesh;
}

function ball(at: THREE.Vector3, r: number, mat: THREE.Material, s = [1, 1, 1]): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), mat);
  mesh.position.copy(at);
  mesh.scale.set(s[0] ?? 1, s[1] ?? 1, s[2] ?? 1);
  return mesh;
}

const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

export interface Traveller {
  group: THREE.Group;
  update(t: number): void;
}

export function createTraveller(): Traveller {
  const group = new THREE.Group();
  const body = new THREE.Group();
  const chest = new THREE.Group();
  group.add(body);

  // Legs and boots.
  for (const [sx, fz] of [
    [-1, 0.02],
    [1, -0.04],
  ] as const) {
    const hip = v(sx * 0.11, 0.95, 0);
    const knee = v(sx * 0.125, 0.52, fz + 0.03);
    const ankle = v(sx * 0.13, 0.12, fz);
    body.add(limb(hip, knee, 0.1, suit));
    body.add(limb(knee, ankle, 0.088, suit));
    body.add(ball(knee.clone().add(v(0, 0, 0.06)), 0.07, joint));
    const boot = limb(v(sx * 0.13, 0.08, fz - 0.06), v(sx * 0.13, 0.07, fz + 0.12), 0.075, dark);
    body.add(boot);
  }
  body.add(limb(v(-0.12, 0.98, 0), v(0.12, 0.98, 0), 0.14, suit));

  // Torso, chest unit, backpack.
  const torso = ball(v(0, 1.3, 0), 0.23, suit, [1, 1.35, 0.78]);
  chest.add(torso);
  const panel = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.13, 0.05), joint);
  panel.position.set(0, 1.3, 0.17);
  chest.add(panel);
  for (let i = 0; i < 3; i++) {
    const led = ball(v(-0.05 + i * 0.05, 1.33, 0.197), 0.009, glow);
    chest.add(led);
  }
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.52, 0.2), suit);
  pack.position.set(0, 1.32, -0.21);
  chest.add(pack);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.028, 10, 32), joint);
  ring.rotation.x = Math.PI / 2;
  ring.position.set(0, 1.58, 0);
  chest.add(ring);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.007, 8, 40), glow);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 1.6, 0);
  chest.add(collar);

  // Head, no helmet: face in the shadow of the dusk behind him.
  chest.add(limb(v(0, 1.58, 0), v(0, 1.66, 0.005), 0.05, skin));
  chest.add(ball(v(0, 1.74, 0.01), 0.098, skin, [0.88, 1.08, 1]));
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.103, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.42),
    hair,
  );
  cap.position.set(0, 1.755, -0.005);
  cap.scale.set(0.9, 1.05, 1.02);
  cap.rotation.x = -0.55;
  chest.add(cap);

  // Arms: the left hangs, the right holds the helmet at the hip.
  const shoulderL = v(-0.25, 1.48, 0);
  const elbowL = v(-0.31, 1.18, 0.02);
  const wristL = v(-0.3, 0.92, 0.07);
  const shoulderR = v(0.25, 1.48, 0);
  const elbowR = v(0.33, 1.2, -0.01);
  const wristR = v(0.36, 1.0, 0.1);
  for (const [s, e, w] of [
    [shoulderL, elbowL, wristL],
    [shoulderR, elbowR, wristR],
  ] as const) {
    chest.add(ball(s, 0.1, suit));
    chest.add(limb(s, e, 0.072, suit));
    chest.add(ball(e, 0.066, joint));
    chest.add(limb(e, w, 0.064, suit));
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.064, 0.006, 8, 24), glow);
    cuff.position.copy(w).lerp(e, 0.15);
    cuff.quaternion.setFromUnitVectors(v(0, 0, 1), w.clone().sub(e).normalize());
    chest.add(cuff);
    chest.add(ball(w.clone().add(v(0, -0.06, 0.01)), 0.055, dark, [0.85, 1.25, 0.9]));
  }

  // The helmet, held by its neck ring against the hip.
  const helmet = new THREE.Group();
  helmet.add(ball(v(0, 0, 0), 0.165, suit));
  const face = new THREE.Mesh(
    new THREE.SphereGeometry(
      0.168,
      32,
      16,
      -Math.PI * 0.42,
      Math.PI * 0.84,
      Math.PI * 0.24,
      Math.PI * 0.42,
    ),
    visor,
  );
  helmet.add(face);
  const hring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 10, 32), joint);
  hring.rotation.x = Math.PI / 2;
  hring.position.y = -0.14;
  helmet.add(hring);
  const hglow = new THREE.Mesh(new THREE.TorusGeometry(0.118, 0.006, 8, 32), glow);
  hglow.rotation.x = Math.PI / 2;
  hglow.position.y = -0.12;
  helmet.add(hglow);
  helmet.position.set(0.42, 0.95, 0.16);
  helmet.rotation.set(0.1, 0.9, -0.35);
  chest.add(helmet);

  body.add(chest);
  group.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  return {
    group,
    update(t) {
      // Breathing and a slow shift of weight.
      const breath = Math.sin(t * 1.35);
      chest.position.y = breath * 0.004;
      torso.scale.set(1 + breath * 0.008, 1.35, 0.78 + breath * 0.012);
      body.rotation.z = Math.sin(t * 0.21) * 0.012;
      helmet.rotation.z = -0.35 + Math.sin(t * 0.8 + 1) * 0.02;
    },
  };
}

export interface Ship {
  group: THREE.Group;
  update(t: number): void;
}

export function createShip(): Ship {
  const group = new THREE.Group();
  const hull = new THREE.MeshStandardMaterial({ color: 0xc9ccd0, roughness: 0.45, metalness: 0.5 });
  const under = new THREE.MeshStandardMaterial({ color: 0x45484e, roughness: 0.7, metalness: 0.4 });
  const lamp = new THREE.MeshStandardMaterial({
    color: 0x221100,
    emissive: 0xffb36b,
    emissiveIntensity: 6,
  });
  const red = new THREE.MeshStandardMaterial({
    color: 0x220000,
    emissive: 0xff3030,
    emissiveIntensity: 8,
  });
  const window = new THREE.MeshStandardMaterial({
    color: 0x0a1418,
    emissive: 0x9fd8ff,
    emissiveIntensity: 1.6,
  });

  // A long lifting body: rounded nose, flat belly, a tail fin.
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), hull);
  body.scale.set(3.2, 1.05, 8.5);
  body.position.y = 3.2;
  group.add(body);
  const belly = new THREE.Mesh(
    new THREE.SphereGeometry(1, 48, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
    under,
  );
  belly.scale.set(3.15, 0.7, 8.4);
  belly.position.y = 3.15;
  group.add(belly);
  for (const sx of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.18, 4.5), hull);
    wing.position.set(sx * 4.2, 2.9, -2.2);
    wing.rotation.set(0, sx * -0.35, sx * -0.08);
    group.add(wing);
  }
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3, 3.4), hull);
  fin.position.set(0, 5, -6);
  fin.rotation.x = -0.45;
  group.add(fin);
  const cockpit = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 12, -0.9, 1.8, 0.9, 0.5), window);
  cockpit.scale.set(2.5, 1.0, 6.2);
  cockpit.position.set(0, 3.4, 1.6);
  group.add(cockpit);

  // Legs.
  for (const [x, z] of [
    [-2.2, 4.5],
    [2.2, 4.5],
    [-2.6, -4],
    [2.6, -4],
  ] as const) {
    const leg = limb(v(x * 0.8, 2.8, z * 0.8), v(x, 0.2, z), 0.12, under);
    group.add(leg);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 0.15, 16), under);
    foot.position.set(x, 0.1, z);
    group.add(foot);
  }

  // The open hatch and its ramp, the warm light spilling onto the sand.
  const ramp = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 3.2), under);
  ramp.position.set(2.6, 1.3, 1.5);
  ramp.rotation.set(0, Math.PI / 2, 0.62);
  group.add(ramp);
  const hatch = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.4), lamp);
  hatch.position.set(3.05, 2.7, 1.5);
  hatch.rotation.y = Math.PI / 2;
  group.add(hatch);
  const spill = new THREE.PointLight(0xffa860, 40, 14, 2);
  spill.position.set(4, 2.2, 1.5);
  group.add(spill);

  // Landing lights under the belly, a red beacon on the fin.
  for (const [x, z] of [
    [-1.6, 3],
    [1.6, 3],
    [0, -3.5],
  ] as const) {
    const l = ball(v(x, 2.55, z), 0.12, lamp);
    group.add(l);
  }
  const beacon = ball(v(0, 6.55, -7.1), 0.13, red);
  group.add(beacon);
  const glowLight = new THREE.PointLight(0xffb070, 25, 12, 2);
  glowLight.position.set(0, 1.5, 0);
  group.add(glowLight);

  group.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  return {
    group,
    update(t) {
      const on = Math.sin(t * 2.4) > 0.75 ? 1 : 0.05;
      red.emissiveIntensity = 8 * on;
    },
  };
}
