/**
 * The app: one renderer, one scene, one loop, every module of stages/index.ts plugged in, all
 * driven by one number (the scroll, `s`). The interface is updated here too.
 *
 * Owner: Opus (the spine). Stages never import this file; they get a Frame (core/stage.ts).
 */
import * as THREE from 'three';
import { MODULES, WINDOWS } from '../stages';
import { applyCamera } from '../flight/camera';
import { createAstronaut } from './astronaut';
import { disposeObject } from './dispose';
import { silhouette } from './shadow';
import { engraveShadow } from '../stages/structures';
import { REJOIN_K, bandAt, lampOutAt, trailHeadAt } from './bands';
import { captions, copyB, stretches, years } from './copy';
import { newPose, poseAt } from './flight';
import { createScroll } from './input';
import {
  CLICK_FIXED_S,
  STOPS,
  STOP_KNOT,
  clickPhase,
  visorAt,
  knotAt,
  knotIndex,
  moodAt,
  stopNear,
  type StopId,
} from './journey';
import { createLens } from './lens';
import { createPointer } from './pointer';
import { createPost } from './post';
import type { Sound } from './sound';
import type { Frame, StageInstance, StageModule } from './stage';
import { createTrail } from './trail';
import { isInsideOutsideActive } from '../stages/inside-outside';

interface Options {
  root: HTMLElement;
  sound: Sound;
  reduced: boolean;
  /** Capture mode: go straight to this scroll position, no gate, no intro. */
  shot: number | null;
  onProgress(p: number): void;
}

const smooth = (a: number, b: number, x: number): number => THREE.MathUtils.smoothstep(x, a, b);

export async function createApp(o: Options): Promise<{ start(withSound: boolean): void }> {
  const { root, sound, reduced } = o;
  const canvas = root.querySelector<HTMLCanvasElement>('[data-gl]');
  if (!canvas) throw new Error('canvas');
  const mobile = matchMedia(
    '(max-width: 767px), (pointer: coarse) and (max-width: 1024px)',
  ).matches;
  const params = new URLSearchParams(location.search);

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: 'high-performance',
    stencil: false,
    // Capture and recording modes read the canvas back.
    preserveDrawingBuffer: o.shot !== null || params.has('rec'),
  });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  let dpr = Math.min(devicePixelRatio || 1, mobile ? 1.6 : 1.5);
  renderer.setPixelRatio(dpr);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x08101a, 0.006);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 2200);
  scene.add(camera);

  const ctx = { scene, camera, renderer, mobile, reduced };
  // Stages that live the whole trip are made now; the others (stages/index.ts WINDOWS) as the
  // flight comes near them, and freed when it is far: at most three of those at once.
  interface Slot {
    module: StageModule;
    inst: StageInstance | null;
    /** Where it can be seen, in knots; null: always. */
    from: number;
    to: number;
    lazy: boolean;
    loading: boolean;
    /** Made but not yet shown, and the steps left before it is (one per frame). */
    pending: StageInstance | null;
    steps: (() => void)[];
  }
  const slots: Slot[] = [];
  for (const m of MODULES) {
    const w = WINDOWS[m.id];
    const slot: Slot = {
      module: m,
      inst: null,
      from: w ? knotIndex(w[0]) + w[1] : -Infinity,
      to: w ? knotIndex(w[2]) + w[3] : Infinity,
      lazy: !!w,
      loading: false,
      pending: null,
      steps: [],
    };
    // Every stage is made once at the gate so its shaders compile there, never in flight.
    slot.inst = await m.create(ctx);
    scene.add(slot.inst.group);
    slots.push(slot);
  }
  o.onProgress(0.25);

  /**
   * Shaders are compiled for where they will be drawn: into the post chain's half float target
   * (core/post.ts), where three.js leaves tone mapping and colour space to the output pass. Compiled
   * for the canvas instead, every program would be built again on its first real frame.
   */
  const compileTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  const compileFor = (object: THREE.Object3D): Promise<unknown> => {
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(compileTarget);
    // The programs are chosen now, synchronously; only the wait for them is asynchronous.
    const done = renderer.compileAsync(object, camera, scene).catch(() => undefined);
    renderer.setRenderTarget(before);
    return done;
  };
  /** How far `k` is from where a stage can be seen (0 inside), in knots. */
  const reach = (sl: Slot, k: number): number => Math.max(0, sl.from - k, k - sl.to);
  /** Ahead in the way he is flying: knots until the window begins (Infinity if behind). */
  const ahead = (sl: Slot, k: number, dir: number): number =>
    dir >= 0 ? (sl.from >= k ? sl.from - k : Infinity) : sl.to <= k ? k - sl.to : Infinity;
  const MAX_LAZY = 3;
  /** Within this many knots a stage must be ready: built now, whatever the moment. */
  const MUST = 0.6;
  /** Within this many knots ahead it is built early, but only in a quiet moment. */
  const EARLY = 2;
  const KEEP = 1.1;
  /** Materials kept from the gate, so their compiled programs stay (core/dispose.ts). */
  const warm: THREE.Material[] = [];
  const free = (sl: Slot, keep?: THREE.Material[]): void => {
    for (const x of [sl.inst, sl.pending]) {
      if (!x) continue;
      x.dispose?.();
      scene.remove(x.group);
      disposeObject(x.group, keep);
    }
    sl.inst = null;
    sl.pending = null;
    sl.steps = [];
  };
  /**
   * Compiles every program a stage will use, including the parts it keeps hidden until their
   * moment: one update so its materials take their real state, everything shown for the compile,
   * then put back as it was.
   */
  const compileAll = async (inst: StageInstance): Promise<void> => {
    inst.update(frame);
    const hidden: THREE.Object3D[] = [];
    inst.group.traverse((o) => {
      if (!o.visible) {
        hidden.push(o);
        o.visible = true;
      }
    });
    const done = compileFor(inst.group);
    for (const o of hidden) o.visible = false;
    await done;
  };
  /**
   * Sends geometry to the GPU ahead of its first real frame: the scene drawn once into the 1 by 1
   * compile target with `objects` (and their parents) shown and never culled, everything else of
   * `root` hidden. three.js has no call for that; drawing is how it uploads. Same lights and
   * target as a real frame, so no program is built for it.
   */
  const upload = (root: THREE.Object3D, objects: THREE.Object3D[]): void => {
    const changed: [THREE.Object3D, boolean, boolean][] = [];
    const keep = new Set<THREE.Object3D>();
    for (const o of objects) {
      let x: THREE.Object3D | null = o;
      while (x && x !== scene) {
        keep.add(x);
        x = x.parent;
      }
    }
    root.traverse((o) => {
      changed.push([o, o.visible, o.frustumCulled]);
      // Lights stay as they are: the count of lights is part of every program.
      if ((o as Partial<THREE.Light>).isLight) return;
      o.visible = keep.has(o) || o === root;
      if (keep.has(o)) o.frustumCulled = false;
    });
    const attached = root !== scene && root.parent === null;
    if (attached) scene.add(root);
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(compileTarget);
    renderer.render(scene, camera);
    renderer.setRenderTarget(before);
    if (attached) scene.remove(root);
    for (const [o, v, c] of changed) {
      o.visible = v;
      o.frustumCulled = c;
    }
  };
  /** The things that draw, in a group: what `upload` takes, a few per frame. */
  const drawables = (root: THREE.Object3D): THREE.Object3D[] => {
    const out: THREE.Object3D[] = [];
    root.traverse((o) => {
      if ((o as Partial<THREE.Mesh>).geometry) out.push(o);
    });
    return out;
  };
  /**
   * Making a stage is split into steps, one per frame: create it, compile it (programs are warm
   * from the gate, so this is quick), send its textures and its geometry to the GPU a few at a
   * time, then show it.
   */
  const plan = (sl: Slot): void => {
    sl.steps = [
      () => {
        const made = sl.module.create(ctx);
        if (made instanceof Promise) {
          sl.loading = true;
          void made.then((inst) => {
            sl.pending = inst;
            sl.loading = false;
          });
        } else sl.pending = made;
      },
      () => {
        if (!sl.pending) return;
        sl.loading = true;
        void compileAll(sl.pending).finally(() => {
          sl.loading = false;
        });
        // Then the textures, a few per frame.
        const textures = new Set<THREE.Texture>();
        sl.pending.group.traverse((o) => {
          const m = (o as Partial<THREE.Mesh>).material;
          for (const mat of m === undefined ? [] : [m].flat()) {
            for (const v of Object.values(mat)) if (v instanceof THREE.Texture) textures.add(v);
            if (mat instanceof THREE.ShaderMaterial) {
              for (const u of Object.values(mat.uniforms)) {
                const v: unknown = (u as { value?: unknown }).value;
                if (v instanceof THREE.Texture) textures.add(v);
              }
            }
          }
        });
        const list = [...textures];
        const uploads: (() => void)[] = [];
        for (let i = 0; i < list.length; i += 3) {
          const batch = list.slice(i, i + 3);
          uploads.push(() => {
            for (const t of batch) renderer.initTexture(t);
          });
        }
        // And the geometry, a few objects per frame (core: upload).
        const group = sl.pending.group;
        const parts = drawables(group);
        for (let i = 0; i < parts.length; i += 4) {
          const batch = parts.slice(i, i + 4);
          uploads.push(() => upload(group, batch));
        }
        sl.steps.splice(0, 0, ...uploads);
      },
      () => {
        if (!sl.pending) return;
        sl.inst = sl.pending;
        sl.pending = null;
        scene.add(sl.inst.group);
      },
    ];
  };
  const lifecycle = (k: number, dir: number, quiet: boolean, eager: boolean): void => {
    const lazy = slots.filter((sl) => sl.lazy);
    const busy = (x: Slot): boolean => !!(x.inst || x.pending || x.steps.length || x.loading);
    // Free what is far behind.
    for (const sl of lazy) {
      if (busy(sl) && reach(sl, k) > KEEP && ahead(sl, k, dir) > EARLY) free(sl);
    }
    // What should exist: what must be ready now, then what comes next, nearest first.
    const must = lazy.filter((sl) => reach(sl, k) <= MUST);
    const early = lazy
      .filter((sl) => !must.includes(sl) && ahead(sl, k, dir) <= EARLY)
      .sort((a, b) => ahead(a, k, dir) - ahead(b, k, dir));
    const want = [...must, ...early].slice(0, MAX_LAZY);
    for (const sl of lazy) {
      if (busy(sl) && !want.includes(sl) && reach(sl, k) > MUST) {
        // Over the limit: the one not wanted goes, unless it is still in sight.
        if (lazy.filter(busy).length > MAX_LAZY) free(sl);
      }
    }
    // One step of one stage per frame (all at once when capturing).
    for (const sl of want) {
      if (sl.inst || sl.loading) continue;
      const urgent = must.includes(sl);
      if (!urgent && !quiet && !eager) return;
      if (!sl.pending && !sl.steps.length) {
        if (lazy.filter(busy).length >= MAX_LAZY) continue;
        plan(sl);
      }
      do sl.steps.shift()?.();
      while (eager && sl.steps.length && !sl.loading);
      return;
    }
  };

  const astronaut = createAstronaut(renderer);
  scene.add(astronaut.root);
  const post = createPost(renderer, scene, camera, mobile);

  const resize = (): void => {
    const w = innerWidth;
    const h = innerHeight;
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    post.setSize(w, h, dpr);
    camera.aspect = w / h;
  };
  resize();
  addEventListener('resize', resize);

  const scroll = createScroll({ reduced });

  let progressT = 0.25;
  const tick = setInterval(() => {
    progressT = Math.min(0.9, progressT + 0.04);
    o.onProgress(progressT);
  }, 120);
  await astronaut.ready.finally(() => clearInterval(tick));
  const trail = createTrail(astronaut.lampLocal, mobile);
  // His shadow from the first pass through the nave, printed on the beam of the second.
  engraveShadow(silhouette(renderer, astronaut.root));
  scene.add(trail.object);
  // Compile everything, the parts kept hidden until their moment included.
  const hiddenAtGate: THREE.Object3D[] = [];
  scene.traverse((o) => {
    if (!o.visible) {
      hiddenAtGate.push(o);
      o.visible = true;
    }
  });
  const compiled = compileFor(scene);
  for (const x of hiddenAtGate) x.visible = false;
  await compiled;
  post.warm();
  // Compiled: now the stages that live only near the flight let go of the rest until needed.
  for (const sl of slots) if (sl.lazy) free(sl, warm);
  // Geometry too, of everything that stays, the parts kept hidden until their moment included:
  // otherwise each one is sent to the GPU in the frame it first shows (a long frame in the
  // opening).
  upload(scene, drawables(scene));
  o.onProgress(1);

  // Interface.
  const q = <T extends Element>(s: string): T | null => root.querySelector<T>(s);
  const articles = new Map<StopId, HTMLElement>();
  for (const a of root.querySelectorAll<HTMLElement>('[data-stop]')) {
    articles.set(a.dataset['stop'] as StopId, a);
  }
  // ?copy=b: the other version of every stop's words, to read both in the preview.
  if (params.get('copy') === 'b') {
    for (const [id, el] of articles) {
      const b = copyB[id];
      const h = el.querySelector('h1');
      if (!h) continue;
      // Trusted text from core/copy.ts, whose only markup is <em>.
      h.innerHTML = b.title;
      for (const p of el.querySelectorAll('p.body')) p.remove();
      for (const text of b.body) {
        const p = document.createElement('p');
        p.className = 'body';
        p.textContent = text;
        el.append(p);
      }
    }
  }
  const chapterButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-chapter]')];
  const frameEl = q<HTMLElement>('[data-frame]');
  const stampEl = q<HTMLElement>('[data-stamp]');
  const captionEl = q<HTMLElement>('[data-caption]');
  const captionAt = captions.map((c) => knotIndex(c.knot) + c.offset);
  let captionShown = -1;
  const stretchAt = stretches.map((st) => ({
    from: knotIndex(st.from[0]) + st.from[1],
    to: REJOIN_K,
    stamp: st.stamp,
  }));
  const hintEl = q<HTMLElement>('[data-hint]');
  const fixEl = q<HTMLButtonElement>('[data-fix]');
  const againEl = q<HTMLElement>('[data-again]');
  const shutterEl = q<HTMLElement>('[data-shutter]');
  const soundBtn = q<HTMLButtonElement>('[data-sound]');
  const soundState = q<HTMLElement>('[data-sound-state]');

  const syncSound = (): void => {
    soundBtn?.setAttribute('aria-pressed', String(sound.on));
    if (soundState) soundState.textContent = sound.on ? 'on' : 'off';
  };
  soundBtn?.addEventListener('click', () => {
    sound.start(!sound.on);
    syncSound();
  });
  for (const b of chapterButtons) {
    b.addEventListener('click', () => {
      const st = STOPS.find((x) => x.id === b.dataset['chapter']);
      if (st) scroll.fly(st.s, 1.5 + Math.abs(st.s - scroll.s) * 6);
    });
  }
  fixEl?.addEventListener('click', () => scroll.fly(CLICK_FIXED_S, 1.6));
  q<HTMLButtonElement>('[data-again-fly]')?.addEventListener('click', () => scroll.fly(0, 7));

  const today = new Date();
  const pad2 = (n: number): string => String(n).padStart(2, '0');
  const todayStamp = `'${pad2(today.getFullYear() % 100)} ${pad2(today.getMonth() + 1)} ${pad2(today.getDate())}`;

  // The shutter: a blink of black, when the photograph is taken.
  const blink = (): void => {
    if (!shutterEl || reduced) return;
    shutterEl.classList.remove('blink');
    void shutterEl.offsetWidth;
    shutterEl.classList.add('blink');
  };

  const pose = newPose();
  const lampColor = new THREE.Color();
  const cold = new THREE.Color(0.82, 0.88, 1.0);
  const band = new THREE.Color();
  const fogColor = new THREE.Color();
  const pointer = new THREE.Vector2();
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    pointer.set((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
  });

  const kCloud = knotIndex('roof');
  const kRuns = knotIndex('runs');
  const kClickK = knotIndex('click');
  const kDawn = knotIndex('dawn');
  const kPhoto = knotIndex('photograph');
  const kHelmet = knotIndex('helmet');
  const kDoor = knotIndex('door');
  const kNave = knotIndex('nave');
  const kNave2 = knotIndex('nave2');
  const kApse = knotIndex('apse');
  const naveAim = new THREE.Vector3(0.1, 0.65, -0.76).normalize();
  // The pointer field and the lens, shared by every stage (core/pointer.ts, core/lens.ts).
  const pointerField = createPointer({ reduced, canvas });
  const lens = createLens();

  const frame: Frame = {
    s: 0,
    k: 0,
    time: 0,
    dt: 0,
    speed: 0,
    mood: moodAt(0),
    colour: 0,
    flash: 0,
    click: 0,
    body: new THREE.Vector3(),
    lampPos: astronaut.lampPos,
    lampDir: astronaut.lampDir,
    lampColor,
    lamp: 0,
    camera,
    fog: 0,
    fogColor,
    pointer: pointerField.field,
    lens,
  };
  const bodyUv = new THREE.Vector2();
  // prefers-reduced-motion: nothing bends.
  const noLens = { amount: 0, chroma: 0, center: new THREE.Vector2(0.5, 0.5), radius: 1 };
  const projected = new THREE.Vector3();

  let started = false;
  let introT = -1;
  let lastClick = 0;
  let lastGuts = false;
  let lastSealed = !astronaut.hasFace;
  let lastPhoto = false;
  let lastStopId: StopId | null = null;
  let time = 0;
  let last = performance.now();
  let slowFrames = 0;
  const shot = o.shot;
  astronaut.setSeal(astronaut.hasFace ? 0 : 1);

  const loop = (): void => {
    const nowT = performance.now();
    const dt = Math.min(0.05, (nowT - last) / 1000);
    last = nowT;
    time += dt;
    // Keep the frame rate: give up resolution while frames run long.
    if (dt > 0.024 && started) slowFrames++;
    else slowFrames = Math.max(0, slowFrames - 1);
    if (slowFrames > 45 && dpr > 0.8) {
      dpr = Math.max(0.8, dpr - 0.15);
      slowFrames = 0;
      resize();
    }

    if (shot === null) scroll.update(dt);
    const s = shot ?? scroll.s;
    const k = knotAt(s);
    const mood = moodAt(k);
    const click = clickPhase(s);
    const flash = smooth(0.86, 0.93, click) * (1 - smooth(0.93, 1.0, click));
    const colour = Math.max(mood.colour, smooth(0.88, 0.97, click));

    // The intro: out of black.
    let intro = 1;
    if (introT >= 0) {
      introT += dt;
      intro = smooth(0.2, 1.8, introT);
      if (introT > 1.2 && root.dataset['state'] !== 'live') root.dataset['state'] = 'live';
      if (introT > 3) introT = -1;
    }

    // The visor: clear on his face at the portraits, a mirror for the flight, both ways with the
    // scroll. It clicks shut halfway, the shutter's sound.
    const seal = astronaut.hasFace ? visorAt(k) : 1;
    astronaut.setSeal(seal);
    const sealed = seal >= 0.5;
    if (sealed !== lastSealed) {
      if (started && sealed) sound.shutter();
      lastSealed = sealed;
    }

    // The lamp: off while the visor is clear, failing in the cloud, warm after the click.
    let lamp = mood.lamp * (astronaut.hasFace ? smooth(0.5, 0.9, seal) : smooth(0, kHelmet, k));
    if (k > kCloud && k < kRuns && !reduced) {
      const n = Math.sin(time * 13.1) * Math.sin(time * 7.7 + 1.3) * Math.sin(time * 3.1);
      lamp *= n > 0.55 ? 0.3 : 0.85 + 0.15 * Math.sin(time * 40);
    }
    lamp += flash * 1.4;
    // At the last beat of the AI scale his lamp goes out; the light goes on without him.
    lamp *= 1 - lampOutAt(k);
    // His light takes the colour of the stretch he is in (core/bands.ts), fuller after the click.
    lampColor.copy(cold).lerp(bandAt(k, band), 0.3 + 0.45 * colour);

    // Him and the camera.
    poseAt(k, pose, camera.aspect < 1);
    astronaut.root.position.copy(pose.pos);
    astronaut.root.quaternion.copy(pose.quat);
    if (!reduced) astronaut.root.position.y += Math.sin(time * 0.9) * 0.04 * mood.fly;
    frame.body.copy(astronaut.root.position);
    applyCamera(camera, pose, { fov: mood.fov, speed: scroll.speed, time, dt, pointer, reduced });
    camera.updateMatrixWorld();
    pointerField.update(camera, frame.body, dt);
    // The lens moments here; stages add theirs in update.
    projected.copy(frame.body).project(camera);
    bodyUv.set((projected.x + 1) / 2, (projected.y + 1) / 2);
    lens.begin(k, bodyUv);

    // Air.
    fogColor.setRGB(...mood.fogColor);
    const fog = scene.fog as THREE.FogExp2;
    fog.color.copy(fogColor);
    fog.density = mood.fog;
    renderer.toneMappingExposure = mood.exposure * (0.05 + 0.95 * intro);

    astronaut.update({
      // Reduced motion: his idle animation holds too.
      dt: reduced ? 0 : dt,
      fly: mood.fly,
      lamp,
      color: lampColor,
      fog: mood.fog,
      time: reduced ? 0 : time,
      eye: camera.position,
      // In the nave the lamps look up at the beam ahead, so the light reaches the chords at 12 m.
      aim: naveAim,
      aimWeight: smooth(kDoor - 0.3, kNave - 0.2, k) * (1 - smooth(kNave2 - 0.2, kApse, k)),
    });
    frame.s = s;
    frame.k = k;
    // prefers-reduced-motion: the world holds still (every stage animates with f.time).
    frame.time = reduced ? 0 : time;
    frame.dt = dt;
    frame.speed = scroll.speed;
    frame.mood = mood;
    frame.colour = colour;
    frame.flash = flash;
    frame.click = click;
    frame.lamp = lamp;
    frame.fog = mood.fog;
    // Stages are made in quiet moments: not while the words of a stop are on, not in a fast flight.
    const near = stopNear(s);
    lifecycle(k, scroll.speed, near.presence < 0.5 && Math.abs(scroll.speed) < 0.03, shot !== null);
    for (const sl of slots) sl.inst?.update(frame);
    const head = trailHeadAt(k);
    trail.update({
      head,
      spark: smooth(0, 0.04, head - k),
      colour,
      fogDensity: mood.fog,
      fogColor,
      gain: 0.9 + 0.6 * colour + flash,
      time: frame.time,
      // A hairline at the photograph, gone again as he flies home.
      wide: smooth(kDawn + 0.2, kPhoto, k) * (1 - smooth(kPhoto + 0.15, kPhoto + 0.6, k)),
    });

    // The post lets the first warmth into the grey before the click (stages/post.ts).
    const postLight =
      smooth(kCloud + 0.75, kCloud + 1.05, k) * (1 - smooth(kClickK - 0.3, kClickK, k));
    const sat = Math.max(mood.sat + (1.12 - mood.sat) * colour, 0.5 * postLight);
    post.update({
      sat,
      grain: reduced ? 0 : mood.grain,
      time: reduced ? 0 : time,
      flash: flash * 0.16,
      bloom: mood.bloom + flash * 0.8,
      fade: 0,
      lens: reduced ? noLens : lens.state,
      pointer: pointerField.field,
    });
    post.render();
    for (const sl of slots) sl.inst?.afterRender?.(frame);

    // Sound.
    const guts = isInsideOutsideActive();
    if (guts !== lastGuts) {
      sound.guts(guts);
      lastGuts = guts;
    }
    if (click >= 0.3 && lastClick < 0.3) sound.error();
    if (click >= 0.76 && lastClick < 0.76) sound.fixed();
    lastClick = click;
    sound.update({
      sea: mood.water,
      speed: scroll.speed,
      dark: 1 - Math.min(1, mood.exposure * (0.4 + 0.6 * Math.max(mood.sat, colour))),
      colour,
      height: camera.position.y,
    });

    // Interface.
    const live = root.dataset['state'] === 'live';
    for (const [id, el] of articles) {
      // The conductor's words wait until he has caught up with his light (core/bands.ts).
      const on =
        live &&
        id === near.stop.id &&
        near.presence > 0.5 &&
        !(id === 'conductor' && k < REJOIN_K) &&
        // The portrait's words leave as the camera leaves the portrait for his shoulder.
        !(id === 'portrait' && k > kHelmet + 0.1);
      if (el.classList.contains('on') !== on) {
        el.classList.toggle('on', on);
        el.setAttribute('aria-hidden', String(!on));
      }
    }
    const waiting = near.stop.id === 'conductor' && k < REJOIN_K;
    if (near.stop.id !== lastStopId && near.presence > 0.5 && !waiting) {
      lastStopId = near.stop.id;
      if (frameEl) frameEl.textContent = String(Math.max(0, near.index)).padStart(2, '0');
      for (const b of chapterButtons) {
        b.setAttribute('aria-current', String(b.dataset['chapter'] === near.stop.id));
      }
    }
    const photo = k > kPhoto - 0.08 && k < kPhoto + 0.3;
    if (photo && !lastPhoto && started) {
      blink();
      sound.shutter();
    }
    lastPhoto = photo;
    // Captions for the moments that happen in flight (the post, the test, the AI scale).
    let caption = -1;
    if (near.presence < 0.5) {
      let best = Infinity;
      captions.forEach((c, i) => {
        const d = Math.abs(k - (captionAt[i] ?? 0));
        if (d < c.span / 2 && d < best) {
          best = d;
          caption = i;
        }
      });
    }
    if (captionEl && caption !== captionShown) {
      captionShown = caption;
      const c = captions[caption];
      if (c) captionEl.textContent = c.text;
      captionEl.classList.toggle('on', !!c && live);
    }
    if (stampEl) {
      const settled = near.presence > 0.5 && near.stop.id !== 'conductor';
      const stretch = settled ? undefined : stretchAt.find((st) => k >= st.from && k < st.to);
      const override = captions[caption]?.stamp ?? stretch?.stamp;
      let text = override ?? years[near.stop.id] ?? todayStamp;
      const flying = !override && Math.abs(scroll.speed) > 0.01 && near.presence < 0.4;
      if (flying && Math.random() < 0.4) {
        const r = (n: number): number => Math.floor(Math.random() * n);
        text = `'${r(10)}${r(10)} ${pad2(r(12) + 1)} ${pad2(r(28) + 1)}`;
      }
      if (!flying || text !== stampEl.textContent) stampEl.textContent = text;
    }
    hintEl?.classList.toggle('on', live && s < 0.02 && scroll.idle > 1.2);
    if (fixEl) {
      const show = live && click > 0.33 && click < 0.6;
      if (fixEl.hidden === show) fixEl.hidden = !show;
    }
    if (againEl) {
      const show = live && s > 0.985;
      if (againEl.hidden === show) {
        againEl.hidden = !show;
        root.toggleAttribute('data-final', show);
      }
    }

    requestAnimationFrame(loop);
  };

  if (shot !== null) {
    (window as unknown as Record<string, unknown>)['__lx'] = {
      renderer,
      scene,
      camera,
      astronaut,
      post,
      STOP_KNOT,
    };
  }
  requestAnimationFrame(loop);

  return {
    start(withSound) {
      if (started) return;
      started = true;
      syncSound();
      void withSound;
      if (shot !== null || reduced) {
        root.toggleAttribute('data-shot', shot !== null);
        root.dataset['state'] = 'live';
        introT = -1;
      } else {
        root.dataset['state'] = 'intro';
        introT = 0;
      }
      scroll.enabled = true;
    },
  };
}
