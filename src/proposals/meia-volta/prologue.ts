/**
 * Half turn, played before the trip: the prologue of the trip's own app (unified/core/prologue.ts).
 * One renderer, one scene, one scroll. The suit, the sky, the church on its rock, the lights and
 * the film are the trip's, alive and held at frame 07; the dawn, the door, this water and the path
 * are added here. From frame 07 on none of it is drawn, and the trip is as it is on its own.
 */
import * as THREE from 'three';
import { air, daylight, weather } from './weather';
import { newPose, poseAt } from '../unified/core/flight';
import { knotAt, moodAt } from '../unified/core/journey';
import type { Prologue, PrologueKit, PrologueShot, PrologueStage } from '../unified/core/prologue';
import type { Frame } from '../unified/core/stage';
import { applyCamera } from '../unified/flight/camera';
import { SUN_DIR, createDawn, placeSun } from './dawn';
import { DOOR, neon, createDoor, closingDoor, lightSuit } from './door';
import { createRain } from './rain';
import { createHang } from './hang';
import { K07, S07, azimuth, createPath, type Shot } from './path';
import { warmRock } from './shore';
import { FROM, JOIN, MARKS, pace, seconds, uAt } from './span';
import { ONLY_MIRROR, NO_MIRROR, createSea } from './water';
import { createRipples } from './waves';

const DEG = Math.PI / 180;
const CHURCH = new THREE.Vector3(0, 0, -52);
const { smoothstep, lerp, clamp } = THREE.MathUtils;

/** Where in the shot this water gives way to the trip's. */
const WATER = [0.82, 1] as const;

export const halfTurn: Prologue = {
  from: FROM,
  until: JOIN,
  marks: MARKS,
  pace,
  seconds,
  create,
};

async function create(kit: PrologueKit): Promise<PrologueStage> {
  const { scene, camera, renderer, mobile, reduced, astronaut, post } = kit;
  const need = (id: string): NonNullable<ReturnType<typeof kit.stage>> => {
    const found = kit.stage(id);
    if (!found) throw new Error(`half turn: no ${id}`);
    return found;
  };
  const night = need('env:sky');
  const lights = need('env:rig');
  const tripSea = need('env:water');
  const portrait = need('portrait');
  const church = need('structures');
  const breathe = (): Promise<void> => new Promise((done) => setTimeout(done, 0));

  camera.layers.enable(NO_MIRROR);
  const mood = moodAt(K07);
  /** The shot's own camera: the trip's is set from it, with the hand and the lens on top. */
  const guide = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 2200);
  const path = createPath(guide.aspect);
  const warmth = warmRock(church.group);

  const dawn = createDawn();
  scene.add(dawn.mesh);
  const door = createDoor();
  const placeDoor = (): void => {
    // On the left of the first frame, over the same water; closer to him on a narrow screen.
    const tall = guide.aspect < 1;
    path.at(0, guide);
    const dir = azimuth(path.sun + (tall ? 5.0 : 10.8) * DEG);
    door.position.copy(guide.position).addScaledVector(dir, tall ? 29 : 20);
    door.position.y = 0;
    door.lookAt(guide.position.x, 0, guide.position.z);
    door.rotateY(0.04);
    neon.uAxis.value.copy(dir);
    neon.uSide.value.set(1, 0, 0).applyQuaternion(door.quaternion);
  };
  placeDoor();
  scene.add(door);
  const rain = weather.rain ? createRain(mobile, door.position, astronaut.root) : null;
  if (rain) scene.add(rain.mesh);
  // It stays in the scene, dark, for the whole trip: the count of lights is part of every shader.
  const doorLight = new THREE.PointLight(neon.uRight.value, 0, 35, 1.6);
  scene.add(doorLight);
  const suitLight = lightSuit(astronaut.root);
  const closing = closingDoor(tripSea.group);
  const updateTripSea = tripSea.update.bind(tripSea);
  tripSea.update = (f) => {
    updateTripSea(f);
    const frame = closing.parent;
    suitLight.strength.value = 0;
    if (!frame.visible) return;
    if (f.camera.aspect < 1) {
      const span = (f.camera.position.z - frame.position.z) / f.camera.projectionMatrix.elements[0];
      frame.position.x = -0.87 * span;
      frame.scale.setScalar(Math.min(1.42, 0.098 * span));
    } else {
      frame.position.x -= 5.8;
      frame.scale.setScalar(1.38);
    }
    frame.lookAt(f.camera.position.x, 0, f.camera.position.z);
    suitLight.source.subVectors(frame.position, f.body).normalize();
    suitLight.strength.value = closing.power.value;
  };
  // Light has no depth of its own: two plain shapes, seen only by the mirror and drawn after
  // everything, tell the water how far the door and the church stand.
  const solid = (w: number, h: number, d: number, x: number, z: number): THREE.Mesh => {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d).translate(x, h / 2, z),
      new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, fog: false }),
    );
    m.renderOrder = 10;
    m.layers.set(ONLY_MIRROR);
    return m;
  };
  door.add(solid(DOOR.width + 1.2, DOOR.height + 0.8, 0.02, 0, 0));
  church.group.add(solid(15, 12.6, 37, 0, -70));
  // The trip hides the drawing's lines from its own mirror; this calmer one can hold them, dimmed
  // with distance as they crowd together.
  const ink = { uGain: { value: 1 } };
  const echoes: THREE.Object3D[] = [];
  church.group.traverse((x) => {
    if (!(x instanceof THREE.LineSegments)) return;
    const lines = x.geometry as THREE.BufferGeometry;
    if (!lines.getAttribute('aPad')) return;
    const echo = new THREE.LineSegments(
      lines,
      new THREE.ShaderMaterial({
        uniforms: ink,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `
attribute float aPad;
varying float vPad;
void main() {
  vPad = aPad;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`,
        fragmentShader: `
uniform float uGain;
varying float vPad;
void main() {
  gl_FragColor = vec4(mix(vec3(0.42, 0.62, 0.86) * uGain, vec3(5.0, 1.1, 0.035), step(0.999, vPad)), 1.0);
}`,
      }),
    );
    echo.frustumCulled = false;
    echo.layers.set(ONLY_MIRROR);
    scene.add(echo);
    echoes.push(echo);
  });

  // The stars go behind the dawn.
  night.group.traverse((x) => {
    if (x instanceof THREE.Points) x.renderOrder = -3;
  });

  await dawn.ready;
  const hang = createHang(astronaut.root);
  // With reduced motion his clock stands still, and the clip no longer writes the bones each
  // frame: the pose would add up on itself. They go back to rest before every pose instead.
  const rest: { bone: THREE.Object3D; turn: THREE.Quaternion }[] = [];
  if (reduced)
    astronaut.root.traverse((x) => {
      if (x.name.startsWith('mixamorig')) rest.push({ bone: x, turn: x.quaternion.clone() });
    });
  await breathe();

  // The dome for the water to read, with the dawn and without it: drawn once, and again only if
  // the screen turns, because the sun moves with its shape.
  const cubeOf = (): THREE.WebGLCubeRenderTarget =>
    new THREE.WebGLCubeRenderTarget(mobile ? 256 : 512, {
      type: THREE.HalfFloatType,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
    });
  const lit = cubeOf();
  const dark = cubeOf();
  let bakedFor = NaN;
  const bake = (): void => {
    placeSun(path.sun);
    dawn.uniforms.uSpan.value = guide.aspect < 1 ? 1.55 : 1;
    if (bakedFor === path.sun) return;
    bakedFor = path.sun;
    path.at(1, guide);
    // Frame 07, as far as the sky is told.
    night.update({
      s: S07,
      k: K07,
      time: 0,
      dt: 0,
      speed: 0,
      mood,
      colour: mood.colour,
      camera: guide,
      fog: mood.fog,
      fogColor: new THREE.Color(...mood.fogColor),
      lampOut: 0,
      half: 0,
      flash: 0,
      click: 0,
    } as Frame);
    const dome = new THREE.Scene();
    night.group.position.set(0, 0, 0);
    dawn.mesh.position.set(0, 0, 0);
    const visible = dawn.mesh.visible;
    dawn.mesh.visible = true;
    dawn.uniforms.uDisc.value = 0;
    dawn.uniforms.uKeep.value = 1;
    dome.add(night.group);
    for (const target of [dark, lit]) {
      if (target === lit) dome.add(dawn.mesh);
      const eye = new THREE.CubeCamera(0.1, 2000, target);
      dome.add(eye);
      eye.update(renderer, dome);
    }
    dawn.mesh.visible = visible;
    dawn.uniforms.uDisc.value = 1;
    scene.add(night.group, dawn.mesh);
  };
  bake();

  const ripples = reduced ? null : createRipples(renderer, mobile ? 144 : 256, mobile ? 17 : 27);
  const sea = createSea(renderer, {
    sky: lit.texture,
    dark: dark.texture,
    ripples,
    mobile,
    door: door.position,
    body: astronaut.root.position,
  });
  scene.add(sea.mesh);
  // Direct links to the trip can start after the prologue.
  for (const object of [door, dawn.mesh, sea.mesh, rain?.mesh]) if (object) object.visible = false;
  /** What this water mirrors; everything else in the scene is left out of it. */
  const mirrored = new Set<THREE.Object3D>([lights.group, church.group, astronaut.root, door]);
  for (const x of [doorLight, ...echoes]) mirrored.add(x);

  // The trip's vignette is for the night: over a dawn it greys the sun at the edge. This page's
  // own copy of the grade opens it by day and has it whole again at frame 07.
  const vignette = { value: 1 };
  for (const pass of post.composer.passes) {
    const m = (pass as { material?: unknown }).material;
    const line = 'col *= mix(1.0, 0.61,';
    if (!(m instanceof THREE.ShaderMaterial) || !m.fragmentShader.includes(line)) continue;
    m.uniforms['uVignette'] = vignette;
    m.fragmentShader = m.fragmentShader
      .replace('void main() {', 'uniform float uVignette;\nvoid main() {')
      .replace(line, 'col *= mix(1.0, 1.0 - 0.39 * uVignette,');
    m.needsUpdate = true;
  }

  // Light that adds to the picture must not count as a solid thing in the mirror.
  for (const root of mirrored)
    root.traverse((x) => {
      const m = (x as Partial<THREE.Mesh>).material;
      for (const mat of m === undefined ? [] : [m].flat()) {
        if (mat.blending !== THREE.AdditiveBlending) continue;
        mat.blending = THREE.CustomBlending;
        mat.blendSrc = THREE.SrcAlphaFactor;
        mat.blendDst = THREE.OneFactor;
        mat.blendSrcAlpha = THREE.ZeroFactor;
        mat.blendDstAlpha = THREE.OneFactor;
      }
    });

  // The rig's lights, by kind: [rim, moon, bounce] and the sky.
  const suns = lights.group.children.filter((x) => x instanceof THREE.DirectionalLight);
  const domeLight = lights.group.children.find((x) => x instanceof THREE.HemisphereLight);
  const [rim, moon, bounce] = suns;
  if (!rim || !moon || !bounce || !domeLight) throw new Error('half turn: the rig changed');
  const warm = air.uTint.value;
  const shade = new THREE.Color(0.74, 0.73, 0.84);
  const peach = new THREE.Color(0.92, 0.64, 0.46);
  const skyDay = new THREE.Color(0.86, 0.79, 0.76).lerp(air.uTint.value, weather.blend * 0.5);
  const seaDay = new THREE.Color(0.5, 0.38, 0.3);
  if (daylight) {
    skyDay.set(0xb0d6ff);
    seaDay.set(0x356488);
    peach.set(0x68bfdf);
  }
  if (rain) {
    peach.set(0x7b96c9);
    seaDay.set(0x283747);
  }
  const to = new THREE.Vector3();
  const bounceNight = bounce.color.clone();
  const skyNight = domeLight.color.clone();
  const seaNight = domeLight.groundColor.clone();
  /** The rig as the trip has just set it, turned towards the dawn by how far he is from the night. */
  const light = (nightness: number, body: THREE.Vector3): void => {
    const d = 1 - nightness;
    rim.color.lerp(warm, d);
    to.copy(SUN_DIR).multiplyScalar(6).setY(2.7);
    if (daylight) to.z -= 2.4;
    rim.position.lerp(to.add(body), d);
    rim.intensity += (7.8 * weather.light + air.uFlash.value * 6 - rim.intensity) * d;
    moon.color.lerp(shade, d);
    moon.position.lerp(to.copy(SUN_DIR).multiplyScalar(-4).setY(5).add(body), d);
    moon.intensity += (1.15 * weather.light + 0.27 * air.uWet.value - moon.intensity) * d;
    bounce.color.copy(bounceNight).lerp(peach, d);
    bounce.intensity += (0.86 - bounce.intensity) * d;
    domeLight.color.copy(skyNight).lerp(skyDay, d);
    domeLight.groundColor.copy(seaNight).lerp(seaDay, d);
    domeLight.intensity += (1.35 * weather.light - domeLight.intensity) * d;
  };

  const hand = new THREE.Vector3();
  const handBefore = new THREE.Vector3();
  let handSeen = false;
  const touchWater = (f: Frame, dt: number): void => {
    if (!ripples) return;
    const ray = f.pointer.ray;
    camera.getWorldDirection(to);
    const reach = mobile ? 7.2 : 11;
    const cx = camera.position.x + to.x * reach;
    const cz = camera.position.z + to.z * reach;
    if (f.pointer.active > 0.02 && ray.direction.y < -0.02) {
      const far = Math.min(-ray.origin.y / ray.direction.y, mobile ? 14 : 22);
      hand.copy(ray.origin).addScaledVector(ray.direction, far);
      const moved = handSeen ? hand.distanceTo(handBefore) : 0;
      if (moved > 0.015 || !handSeen) {
        const n = moved > 0.5 ? 3 : 1;
        for (let i = 1; i <= n; i++) {
          to.lerpVectors(handBefore, hand, handSeen ? i / n : 1);
          ripples.press(
            to.x,
            to.z,
            0.24 + far * 0.012,
            (Math.min(1, 0.35 + moved * 2.2) * 0.021) / n,
          );
        }
      }
      handBefore.copy(hand);
      handSeen = true;
    } else handSeen = false;
    // His boots just over the water: a slow breath on it while he hangs there.
    const low = 1 - THREE.MathUtils.smoothstep(f.body.y, 1.4, 2);
    if (low > 0.01 && Math.sin(f.time * 1.9) > 0.97)
      ripples.press(f.body.x, f.body.z, 0.3, 0.006 * low);
    ripples.update(dt, cx, cz);
  };

  /** Things of the trip put out for a frame, and lit again before the next. */
  const out: THREE.Object3D[] = [];
  const hide = (x: THREE.Object3D): void => {
    if (!x.visible) return;
    x.visible = false;
    out.push(x);
  };
  const show = (): void => {
    for (const x of out) x.visible = true;
    out.length = 0;
  };

  let u = 0;
  let arrival = 0;
  let shot: Shot = path.at(0, guide);
  const route = newPose();
  const calm = guide.clone();
  const live = guide.clone();
  const turn = new THREE.Quaternion();
  const none = new THREE.Quaternion();
  const parallax = new THREE.Vector2();
  const moment: PrologueShot = {
    pose: shot.pose,
    fly: 0,
    hover: 0,
    rise: 0,
    sway: 0,
    lamp: 0,
    trail: 0,
    fog: 0,
    words: true,
    awake: false,
  };

  return {
    at(s, time) {
      show();
      u = uAt(s);
      shot = path.at(u, guide);
      arrival = smoothstep(u, 0.64, 0.98);
      moment.fly = shot.fly;
      moment.hover = 0.55 * (1 - shot.fly);
      // He rides the air: a small rise and fall, and by frame 07 the trip's own.
      moment.rise = Math.sin(time * 0.9) * (0.035 + 0.005 * shot.fly);
      moment.sway = lerp(
        Math.sin(time * 0.47) * 0.05 * (1 - 0.5 * shot.fly),
        Math.sin(time * 0.53 + 0.7) * 0.035,
        arrival,
      );
      moment.lamp = smoothstep(u, 0.55, 0.95);
      moment.trail = smoothstep(u, 0.8, 1);
      moment.fog = lerp(0.0012, mood.fog, smoothstep(u, 0.45, 1));
      moment.words = u < 0.05;
      moment.awake = u > 0.72;
      return moment;
    },

    camera(cam, eye) {
      cam.position.copy(guide.position);
      cam.quaternion.copy(guide.quaternion);
      cam.fov = guide.fov;
      if (!eye.reduced) {
        parallax.lerp(eye.pointer, 1 - Math.exp(-eye.dt * 2.4));
        to.set(1, 0, 0).applyQuaternion(cam.quaternion);
        const hold = 1 - arrival;
        const x = parallax.x * 0.22 + Math.sin(eye.time * 0.31) * 0.05;
        const y = -parallax.y * 0.1 + Math.sin(eye.time * 0.23 + 1) * 0.03;
        cam.position.addScaledVector(to, x * hold);
        cam.position.y = Math.max(0.7, cam.position.y + y * hold);
        if (arrival > 0) {
          // What the trip's camera adds to its own rail (the hand, the lens kick, the words it
          // keeps clear of) comes in with the arrival, so nothing is left to add at frame 07.
          const s = JOIN + (u - 1) * 0.03;
          const k = knotAt(s);
          const look = moodAt(k);
          const tall = cam.aspect < 1;
          poseAt(k, route, tall);
          const at = { ...eye, fov: tall ? look.fovTall : look.fov, k, s };
          applyCamera(calm, route, {
            ...at,
            speed: 0,
            time: 0,
            dt: 0.001,
            reduced: true,
            words: 0,
          });
          applyCamera(live, route, at);
          cam.position.addScaledVector(to.subVectors(live.position, calm.position), arrival);
          turn.copy(live.quaternion).multiply(calm.quaternion.invert());
          cam.quaternion.premultiply(turn.slerp(none, 1 - arrival));
          cam.fov += (live.fov - calm.fov) * arrival;
        }
      }
      cam.updateProjectionMatrix();
    },

    rest() {
      for (const r of rest) r.bone.quaternion.copy(r.turn);
    },

    body(f) {
      hang(1 - smoothstep(shot.fly, 0, 0.7), f.time);
    },

    world(f) {
      const tall = camera.aspect < 1;
      // The church grows out of the haze as he comes, facade first on its mark.
      const scale = lerp(tall ? 0.42 : 0.48, 1, smoothstep(u, 0.38, 0.97));
      church.group.scale.setScalar(scale);
      church.group.position.z = -52 * (1 - scale);
      // The trip stops drawing it from this far away; here it is where he is going.
      church.group.visible = true;
      rain?.update(reduced ? 0 : f.time, 1 - smoothstep(u, 0.25, 0.78));
      const phase = (f.time % 11.7) - 2.65;
      air.uFlash.value =
        (reduced ? 0 : weather.lightning) * 0.68 * Math.exp(-phase * phase * 12) * (1 - shot.night);
      light(shot.night, f.body);
      doorLight.position
        .copy(door.position)
        .addScaledVector(neon.uSide.value, DOOR.width / 2)
        .setY(2.6);
      const spill = 1 - smoothstep(u, 0.15, 0.54);
      doorLight.intensity = (tall ? 265 : 100) * spill;
      suitLight.source.subVectors(doorLight.position, f.body).normalize();
      suitLight.strength.value = spill;
      door.visible = true;

      // The trip's stone and circle are not in this sea yet; its drifting lights wake with the
      // night, and what waits past the church once he heads for it.
      for (const x of portrait.group.children) {
        if (!(x instanceof THREE.Points)) hide(x);
        else {
          const glow = (x.material as THREE.ShaderMaterial).uniforms['strength'];
          if (glow) glow.value *= smoothstep(u, 0.5, 0.95);
        }
      }
      if (u < 0.6)
        for (const id of ['circles', 'distance']) {
          const stage = kit.stage(id);
          if (stage) hide(stage.group);
        }

      const keep = 1 - smoothstep(u, 0.83, 0.97);
      dawn.mesh.visible = keep > 0;
      dawn.mesh.position.copy(camera.position);
      dawn.uniforms.uTime.value = f.time;
      // The sun is 2.6 % of the height of the picture, whatever the lens.
      dawn.uniforms.uSize.value = 0.026 * Math.tan((camera.fov * DEG) / 2);
      dawn.uniforms.uKeep.value = keep;
      vignette.value = 1 - 0.7 * keep * (1 - smoothstep(u, 0.6, 0.97));
      warmth.value = weather.light * 0.85 * smoothstep(u, 0.45, 0.75) * keep;

      // The water: this one, then both for a moment, then the trip's own alone.
      const here = 1 - smoothstep(u, WATER[0], WATER[1]);
      if (here === 1) hide(tripSea.group);
      sea.mesh.visible = here > 0;
      if (here === 0) return;
      touchWater(f, f.dt);
      ink.uGain.value = clamp((17 * scale) / camera.position.distanceTo(CHURCH), 0.12, 0.62);
      // On a phone the mirrored lines would be a second church: they go down as he arrives.
      if (mobile) ink.uGain.value *= 1 - 0.7 * smoothstep(u, 0.85, 1);
      sea.update({ time: f.time + 40, camera, night: shot.night, keep, here });
      const left = scene.children.filter((x) => x.visible && !mirrored.has(x) && x !== camera);
      for (const x of left) x.visible = false;
      // Bring the hovering boots close to their echo while the camera is low.
      const lift = astronaut.root.position.y;
      astronaut.root.position.y -= 1.12 * (1 - smoothstep(u, 0.08, 0.42));
      sea.reflect(scene, camera);
      astronaut.root.position.y = lift;
      for (const x of left) x.visible = true;
    },

    leave() {
      show();
      sea.mesh.visible = false;
      dawn.mesh.visible = false;
      rain?.update(0, 0);
      door.visible = false;
      doorLight.intensity = 0;
      suitLight.strength.value = 0;
      vignette.value = 1;
      warmth.value = 0;
      church.group.scale.setScalar(1);
      church.group.position.z = 0;
      bounce.color.copy(bounceNight);
      domeLight.color.copy(skyNight);
      domeLight.groundColor.copy(seaNight);
    },

    resize(w, h, dpr) {
      const m = mobile ? 0.5 : 0.62;
      sea.setSize(w * dpr * m, h * dpr * m);
      for (const c of [guide, calm, live]) c.aspect = w / h;
      path.resize(guide.aspect);
      bake();
      placeDoor();
    },
  };
}
