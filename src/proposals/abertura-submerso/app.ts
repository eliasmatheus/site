/**
 * Under the surface: the opening that starts below the sea, beside the rock the church stands on,
 * and climbs through the waterline to the journey's drawing of the church.
 *
 * The journey is not changed. Its own sky, sea, church, rock and rig are used here held still at
 * the moment the opening lands on (`END`), so the last frame is the journey's own; only the
 * camera, the man and the water below are this opening's.
 */
import * as THREE from 'three';
import { applyCamera } from '../unified/flight/camera';
import { createAstronaut } from '../unified/core/astronaut';
import { bandAt } from '../unified/core/bands';
import { newPose, poseAt, stanceAt } from '../unified/core/flight';
import { knotAt, moodAt } from '../unified/core/journey';
import { createLens } from '../unified/core/lens';
import { createParticles } from '../unified/core/particles';
import { createPointer } from '../unified/core/pointer';
import { createPost } from '../unified/core/post';
import type { Sound } from '../unified/core/sound';
import type { Frame, StageInstance } from '../unified/core/stage';
import { createTrail } from '../unified/core/trail';
import { rig } from '../unified/image/look';
import { PALETTE } from '../unified/image/palette';
import { sky } from '../unified/image/sky';
import { water } from '../unified/image/water';
import { portrait } from '../unified/stages/portrait';
import { structures } from '../unified/stages/structures';
import { createDeep } from './deep';
import { waterFields } from './fields';
import { createDrips, patchSea } from './sea';
import { createFooting } from './footing';
import { createClimb } from './scroll';
import { CLEAR, SPLIT, pathAt, type Key } from './path';
import { DROPS, GLASS, SplitPass } from './split';

/** The journey's scroll where the church is only drawn (its frame 07). */
const END = 0.112;
/** How bright the journey keeps its sparks when the flight stands still. */
const SPARKS = 0.56;
const RAD = Math.PI / 180;
const smooth = (a: number, b: number, x: number): number => THREE.MathUtils.smoothstep(x, a, b);

export async function createApp(o: {
  root: HTMLElement;
  sound: Sound;
  reduced: boolean;
  shot: number | null;
}): Promise<void> {
  const { root, sound, reduced, shot } = o;
  const canvas = root.querySelector<HTMLCanvasElement>('[data-gl]');
  if (!canvas) throw new Error('canvas');
  const params = new URLSearchParams(location.search);
  const probe = shot !== null || params.has('rec');
  const mobile = matchMedia(
    '(max-width: 767px), (pointer: coarse) and (max-width: 1024px)',
  ).matches;
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: 'high-performance',
    stencil: false,
    preserveDrawingBuffer: probe,
  });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  let dpr = Math.min(devicePixelRatio || 1, mobile ? 1.6 : 1.5);

  const scene = new THREE.Scene();
  const fog = new THREE.FogExp2(0x08101a, 0.006);
  scene.fog = fog;
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 2200);
  scene.add(camera);
  const ctx = { scene, camera, renderer, mobile, reduced };
  const breathe = (): Promise<void> => new Promise((done) => setTimeout(done, 0));

  const astronaut = createAstronaut(renderer);
  const fields = waterFields(mobile ? 256 : 512);
  await breathe();
  const deepReady = createDeep({ mobile, reduced, caustic: fields.caustic });
  const made: StageInstance[] = [];
  for (const m of [sky, rig, water, portrait, structures]) {
    const inst = await m.create(ctx);
    scene.add(inst.group);
    made.push(inst);
    await breathe();
  }
  const [skyLayer, , seaLayer] = made;
  if (!skyLayer || !seaLayer) throw new Error('layers');
  const seaRings = patchSea(seaLayer.group, mobile);
  const footing = createFooting(made[4]?.group ?? scene);
  scene.add(footing.glow);
  const drips = createDrips(reduced ? 0 : 34);
  scene.add(drips.points);
  // The loose sparks of the journey's flight (its stages/circles.ts), there when it takes over.
  const sparks = createParticles(ctx, {
    count: 2600,
    center: new THREE.Vector3(0, 4, -45),
    size: new THREE.Vector3(32, 14, 40),
    colors: [PALETTE.coral, PALETTE.silver],
    px: 2.9,
    drift: 0.5,
    twinkle: 0.62,
    pointer: 1.05,
    follow: true,
    gain: 1.12,
  });
  scene.add(sparks.points);
  const deep = await deepReady;
  await astronaut.ready;
  astronaut.setSeal(1);
  // His breathing clip puts the spine back each frame before he arches it. With the clock held
  // (reduced motion) the clip writes nothing, and the arch would add up: put it back here.
  const spine = ['Spine', 'Spine1', 'Spine2'].flatMap((id) => {
    const bone = astronaut.root.getObjectByName(`mixamorig${id}`);
    return bone ? [{ bone, rest: bone.quaternion.clone() }] : [];
  });
  scene.add(astronaut.root);
  const trail = createTrail(astronaut.lampLocal, mobile);
  scene.add(trail.object);

  const k = knotAt(END);
  const mood = moodAt(k);
  const pose = newPose();
  const stance = stanceAt(k);
  const pointer = createPointer({ reduced, canvas });
  const lens = createLens();
  const post = createPost(renderer, scene, camera, mobile);
  const tags: THREE.Sprite[] = [];
  made[4]?.group.traverse((x) => {
    if (x instanceof THREE.Sprite) tags.push(x);
  });
  const drops = Array.from({ length: DROPS }, () => ({ x: 0, z: 0, t: -99 }));
  let dropAt = 0;

  /** The camera that draws the sky may not be the one that looks at the church. */
  const aimSky = (c: THREE.PerspectiveCamera): void => {
    skyLayer.group.position.copy(c.position);
  };
  const split = new SplitPass({
    scene,
    camera,
    deep: deep.scene,
    mobile,
    waves: fields.waves,
    caustic: fields.caustic,
    him: astronaut.root,
    sea: seaLayer.group,
    aimSky,
  });
  post.composer.passes[0] = split;

  const fogColor = new THREE.Color().setRGB(...mood.fogColor);
  const lampColor = new THREE.Color(0.82, 0.88, 1).lerp(bandAt(k, new THREE.Color()), 0.3);
  // The journey's lamp reveals the drawing: here it stays where it will be, so the church is
  // already whole above the water and nothing in it changes on the way up.
  const lampPos = new THREE.Vector3();
  const lampDir = new THREE.Vector3();
  const body = new THREE.Vector3();
  const frame: Frame = {
    s: END,
    k,
    time: 0,
    dt: 0,
    speed: 0,
    mood,
    colour: 0,
    flash: 0,
    click: 0,
    body,
    lampPos,
    lampDir,
    lampColor,
    lamp: mood.lamp,
    camera,
    fog: mood.fog,
    fogColor,
    pointer: pointer.field,
    lens,
    half: 0,
    hold: 0,
    hand: astronaut.handPos,
    lampOut: 0,
    trailHead: k,
    exposure: trail.exposure,
  };
  fog.color.copy(fogColor);
  fog.density = mood.fog;
  renderer.toneMappingExposure = mood.exposure;

  const mouse = new THREE.Vector2();
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    mouse.set((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
  });
  const still = new THREE.Vector2();
  const home = new THREE.PerspectiveCamera(40, 1, 0.1, 2200);
  const v = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const tilt = new THREE.Vector3();
  const end: Key = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, fov: 40, bx: 0, by: 0, far: 7, up: 0 };
  const at: Key = { ...end };

  const suit = (dt: number, time: number, lamp: number, legs: number): void => {
    if (reduced || dt === 0) for (const s of spine) s.bone.quaternion.copy(s.rest);
    astronaut.update({
      dt: reduced ? 0 : dt,
      fly: stance.fly,
      hover: stance.hover,
      arch: pose.arch,
      lift: pose.lift,
      bank: pose.bank,
      legs,
      lamp,
      color: lampColor,
      fog: mood.fog,
      time: reduced ? 0 : time,
      eye: camera.position,
    });
  };

  /** The journey's own camera and pose at END, this frame. */
  const measure = (time: number, dt: number): void => {
    poseAt(k, pose, camera.aspect < 1, stance.fly);
    home.aspect = camera.aspect;
    applyCamera(home, pose, {
      fov: camera.aspect < 1 ? mood.fovTall : mood.fov,
      speed: 0,
      time,
      dt,
      pointer: reduced ? still : mouse,
      reduced,
      k,
      words: 0,
      s: END,
    });
    home.updateMatrixWorld();
    euler.setFromQuaternion(home.quaternion);
    v.copy(pose.pos);
    if (!reduced) v.y += Math.sin(time * 0.9) * 0.04 * stance.fly;
    end.far = v.distanceTo(home.position);
    v.project(home);
    Object.assign(end, {
      x: home.position.x,
      y: home.position.y,
      z: home.position.z,
      yaw: -euler.y / RAD,
      pitch: euler.x / RAD,
      fov: home.fov,
      bx: v.x,
      by: v.y,
      up: 0,
    });
  };

  const place = (p: number, time: number): void => {
    pathAt(p, camera.aspect < 1, end, at);
    camera.position.set(at.x, at.y, at.z);
    camera.quaternion.setFromEuler(euler.set(at.pitch * RAD, -at.yaw * RAD, 0));
    camera.fov = at.fov;
    if (p < 1 && !reduced) {
      // A breath of drift, and the pointer's parallax, both gone by the landing.
      const free = 1 - smooth(0.85, 1, p);
      camera.position.x += (Math.sin(time * 0.31) * 0.05 + mouse.x * 0.2) * free;
      camera.position.y += Math.sin(time * 0.43) * 0.03 * free * (1 - smooth(0.2, 0.4, p));
    }
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    // Him, held by his place in the frame: he climbs with the camera and grows without a jump.
    v.set(at.bx, at.by, 0.5).unproject(camera).sub(camera.position).normalize();
    body.copy(camera.position).addScaledVector(v, at.far);
    if (p < 1 && !reduced) body.y += Math.sin(time * 0.7) * 0.05 * (1 - smooth(0.85, 1, p));
    tilt.set(1, 0, 0).applyQuaternion(camera.quaternion);
    q.setFromAxisAngle(tilt, at.up * RAD);
    astronaut.root.position.copy(body);
    astronaut.root.quaternion.copy(q).multiply(pose.quat);
    if (!reduced) astronaut.root.rotateY(Math.sin(time * 0.53 + 0.7) * 0.035 * stance.fly);
  };

  const resize = (): void => {
    renderer.setPixelRatio(dpr);
    renderer.setSize(innerWidth, innerHeight, false);
    post.setSize(innerWidth, innerHeight, dpr);
    camera.aspect = innerWidth / innerHeight;
    // Where the journey's lamp is at END: read once from the suit standing there.
    measure(0, 0);
    astronaut.root.position.copy(pose.pos);
    astronaut.root.quaternion.copy(pose.quat);
    suit(0, 0, 0, pose.legs);
    lampPos.copy(astronaut.lampPos);
    lampDir.copy(astronaut.lampDir);
  };
  resize();
  addEventListener('resize', resize);

  const climb = createClimb({
    reduced,
    stops: reduced ? [0, SPLIT, 1] : [0, SPLIT, CLEAR, 1],
    onStep: () => {
      canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, easing: 'ease-out' });
    },
  });
  if (shot !== null) climb.jump(shot);

  const opening = root.querySelector<HTMLElement>('[data-opening]');
  const lastTouch = new THREE.Vector2(9, 9);
  let time = shot === null ? 0 : 12;
  const stats = { passes: '', calls: 0 };

  const step = (dt: number, p: number): void => {
    time += dt;
    measure(time, dt);
    place(p, time);
    const under = 1 - smooth(SPLIT, SPLIT + 0.1, p);
    // His lamp barely carries under water.
    suit(dt, time, mood.lamp * (1 - 0.55 * under), pose.legs + 0.22 * at.up * 0.02);
    pointer.update(camera, body, dt);
    lens.begin(k, pointer.field.uv);

    frame.time = reduced ? 0 : time;
    frame.dt = dt;
    for (const m of made) m.update(frame);
    // The names of the pieces belong to the landing: they come on with it.
    const named = smooth(0.88, 1, p);
    for (const t of tags) t.material.opacity *= named;
    trail.update({
      k,
      body,
      dt: 0,
      head: k,
      spark: 0,
      colour: 0,
      fogDensity: mood.fog,
      fogColor,
      gain: 0.9 * smooth(0.86, 1, p),
      time: frame.time,
      wide: 0,
    });

    sparks.update(frame, SPARKS * smooth(0.84, 1, p));
    drips.update(
      astronaut.root,
      smooth(SPLIT + 0.04, SPLIT + 0.1, p) * (1 - smooth(0.76, 0.94, p)),
      frame.time,
      renderer.domElement.height,
    );

    // The pointer on the water: a ring where it moves, on whichever side of the sea is in view.
    const f = pointer.field;
    const side = camera.position.y;
    const reach = -side / f.ray.direction.y;
    if (f.active > 0.3 && lastTouch.distanceTo(f.ndc) > 0.09 && reach > 0.4 && reach < 60) {
      lastTouch.copy(f.ndc);
      drops[dropAt % DROPS] = {
        x: f.ray.origin.x + f.ray.direction.x * reach,
        z: f.ray.origin.z + f.ray.direction.z * reach,
        t: time,
      };
      dropAt++;
    }
    drops.forEach((d, i) => {
      const age = time - d.t;
      split.drops[i]?.set(d.x, d.z, age, reduced ? 0 : Math.min(1, age * 6) * Math.exp(-age * 0.9));
    });
    // The rings he leaves as he comes out grow with the climb, so they close again on the way back.
    const out = smooth(SPLIT - 0.04, 1, p);
    const mirror = smooth(0.42, SPLIT, p) * (1 - smooth(0.84, 0.94, p));
    footing.update(1 - smooth(0.84, 0.95, p), camera);
    seaRings.update(split.drops, body, p > SPLIT - 0.04 ? out : 0, frame.time, mirror);

    // Which side of the sea each corner of the glass is on.
    const half = at.fov / 2;
    const glass = camera.aspect < 1 ? GLASS.tall : GLASS.wide;
    const top = camera.position.y + glass * Math.tan((at.pitch + half) * RAD) + 0.12;
    const low = camera.position.y + glass * Math.tan((at.pitch - half) * RAD) - 0.45;
    split.hasAir = top > 0;
    split.hasDeep = low < 0;
    split.state.time = frame.time;
    split.state.wet = smooth(0.4, SPLIT, p) * (1 - smooth(SPLIT + 0.02, 0.72, p));
    deep.update({
      time: frame.time,
      p,
      eye: camera.position,
      body,
      gold: 0.25 + 0.75 * smooth(0.3, 0.46, p),
      bubbles: 0.35 + 0.65 * smooth(0.25, 0.45, p),
      pixels: renderer.domElement.height,
    });

    post.update({
      sat: mood.sat,
      grain: reduced ? 0 : mood.grain,
      time: frame.time,
      flash: 0,
      bloom: mood.bloom,
      fade: 0,
      lens: { amount: 0, chroma: 0, center: v2, radius: 1 },
      pointer: pointer.field,
    });
    post.render();
    sound.update({
      sea: mood.water * (1 - 0.65 * under),
      speed: climb.speed * 0.2,
      dark: 0.5 + 0.4 * under,
      colour: 0,
      height: Math.max(0.5, camera.position.y),
      half: 0.7 * under,
      beat: 0,
    });
    opening?.classList.toggle('on', p < 0.07);
    root.toggleAttribute('data-awake', p > 0.9);
    stats.passes = `${split.hasDeep ? 'deep ' : ''}${split.hasAir ? 'air' : ''}`;
    root.dataset['p'] = p.toFixed(4);
  };
  const v2 = new THREE.Vector2(0.5, 0.5);

  // Every program and texture is made ready behind the still image: one frame of each kind.
  for (const p of [SPLIT, 1, 0]) {
    if (probe) break;
    step(0, p);
    await breathe();
  }

  let last = performance.now();
  let slow = 0;
  const loop = (): void => {
    const now = performance.now();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    // Keep the frame rate: give up resolution while frames run long.
    slow = dt > 0.024 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 40 && dpr > 0.8 && !probe) {
      dpr = Math.max(0.8, dpr - 0.15);
      slow = 0;
      resize();
    }
    if (shot === null) climb.update(dt);
    step(dt, climb.p);
    requestAnimationFrame(loop);
  };
  if (probe) {
    (window as unknown as Record<string, unknown>)['__sub'] = {
      renderer,
      scene,
      camera,
      split,
      stats,
      step,
      body,
      end,
      at,
      /** Renders one frame at \`p\` and waits for the GPU: what a frame costs, in milliseconds. */
      cost(p: number, n = 30): number {
        const gl = renderer.getContext();
        const px = new Uint8Array(4);
        const t0 = performance.now();
        for (let i = 0; i < n; i++) step(1 / 60, p);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        return (performance.now() - t0) / n;
      },
    };
  }
  if (params.has('rec')) step(0, 0);
  else loop();
  root.dataset['state'] = 'live';
  if (shot !== null || params.has('rec')) root.setAttribute('data-shot', '');
}
