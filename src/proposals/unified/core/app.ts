/**
 * The app: one renderer, one scene, one loop, every module of stages/index.ts plugged in, all
 * driven by one number (the scroll, `s`). The interface is updated here too.
 *
 * Owner: Opus (the spine). Stages never import this file; they get a Frame (core/stage.ts).
 */
import * as THREE from 'three';
import { MODULES, WINDOWS } from '../stages';
import { applyCamera, type CameraInput } from '../flight/camera';
import { createAstronaut } from './astronaut';
import { createContact } from './contact';
import { disposeObject } from './dispose';
import { JOINT_FIRST, JOINT_SECOND } from '../stages/structures';
import { REJOIN_K, bandAt, halfLightAt, lampOutAt, trailHeadAt } from './bands';
import { captions, copy, runs, stopName, stretches, ui, years } from './copy';
import { lang, onLang } from './lang';
import { newPose, poseAt, stanceAt } from './flight';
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
  type Stop,
  type StopId,
} from './journey';
import { createLens } from './lens';
import { createPointer } from './pointer';
import { createPost } from './post';
import type { Prologue, PrologueStage } from './prologue';
import type { Sound } from './sound';
import type { Frame, StageInstance, StageModule } from './stage';
import { createTrail } from './trail';
import { isInsideOutsideActive } from '../stages/inside-outside';
import { prepareCloudVolume } from '../stages/cumulus';

interface Options {
  root: HTMLElement;
  sound: Sound;
  reduced: boolean;
  /** Capture mode: go straight to this scroll position, no gate, no intro. */
  shot: number | null;
  onProgress(p: number): void;
  /** Another opening, flown before the trip on the same scroll (core/prologue.ts). */
  prologue?: Prologue;
}

const smooth = (a: number, b: number, x: number): number => THREE.MathUtils.smoothstep(x, a, b);

export async function createApp(o: Options): Promise<{
  start(withSound: boolean): void;
  fly(s: number, seconds?: number): void;
}> {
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
  /**
   * Everything at the gate is made in short tasks with a pause between them, so a tap there (Enter,
   * the language) is answered in the frame it lands in, not after a long build.
   */
  const breathe = (): Promise<void> => new Promise((done) => setTimeout(done, 0));
  await prepareCloudVolume(breathe);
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
    // Named after its stage, so a capture or a profile can tell the groups apart.
    slot.inst.group.name ||= m.id;
    scene.add(slot.inst.group);
    slots.push(slot);
    await breathe();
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
            inst.group.name ||= sl.module.id;
            sl.pending = inst;
            sl.loading = false;
          });
        } else {
          made.group.name ||= sl.module.id;
          sl.pending = made;
        }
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
  // His boots rest on the stone while he stands on it, with a contact shadow (core/contact.ts).
  const contact = createContact(astronaut.root, scene);
  scene.add(contact.group);
  const post = createPost(renderer, scene, camera, mobile);

  const resize = (): void => {
    const w = innerWidth;
    const h = innerHeight;
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    post.setSize(w, h, dpr);
    camera.aspect = w / h;
    lead?.resize(w, h, dpr);
  };
  let lead: PrologueStage | null = null;
  resize();
  addEventListener('resize', resize);

  const scroll = createScroll({ reduced, ...(o.prologue && { prologue: o.prologue }) });

  let progressT = 0.25;
  const tick = setInterval(() => {
    progressT = Math.min(0.9, progressT + 0.04);
    o.onProgress(progressT);
  }, 120);
  await astronaut.ready.finally(() => clearInterval(tick));
  const trail = createTrail(astronaut.lampLocal, mobile);
  scene.add(trail.object);
  if (o.prologue) {
    lead = await o.prologue.create({
      ...ctx,
      astronaut,
      post,
      stage: (id) => slots.find((sl) => sl.module.id === id)?.inst ?? null,
    });
    resize();
  }
  // Compile everything, the parts kept hidden until their moment included.
  const hiddenAtGate: THREE.Object3D[] = [];
  scene.traverse((o) => {
    if (!o.visible) {
      hiddenAtGate.push(o);
      o.visible = true;
    }
  });
  await breathe();
  const compiled = compileFor(scene);
  for (const x of hiddenAtGate) x.visible = false;
  await compiled;
  // Compiled: now the stages that live only near the flight let go of the rest until needed.
  for (const sl of slots) if (sl.lazy) free(sl, warm);
  await breathe();
  // Textures and geometry of everything that stays, the parts kept hidden until their moment
  // included: otherwise each one is sent to the GPU in the frame it first shows (a long frame in
  // the opening). A few at a time, with a pause between, before the post chain's first frame.
  const textures = new Set<THREE.Texture>();
  scene.traverse((x) => {
    const m = (x as Partial<THREE.Mesh>).material;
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
  let spent = performance.now();
  for (const t of textures) {
    renderer.initTexture(t);
    if (performance.now() - spent > 24) {
      await breathe();
      spent = performance.now();
    }
  }
  // Materials that changed since the compile (the visor takes his face once it has loaded) get
  // their programs now, off the main thread where the driver can, not in their first draw.
  await compileFor(scene);
  const parts = drawables(scene);
  spent = performance.now();
  // A few objects per draw (each draw walks the whole scene), a pause once a slice of work has
  // gone by.
  for (let i = 0; i < parts.length; i += 6) {
    upload(scene, parts.slice(i, i + 6));
    if (performance.now() - spent > 24) {
      await breathe();
      spent = performance.now();
    }
  }
  post.warm();
  await breathe();
  o.onProgress(1);

  // Interface.
  const q = <T extends Element>(s: string): T | null => root.querySelector<T>(s);
  const articles = new Map<StopId, HTMLElement>();
  for (const a of root.querySelectorAll<HTMLElement>('[data-stop]')) {
    articles.set(a.dataset['stop'] as StopId, a);
  }
  const chapterButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-chapter]')];
  const frameEl = q<HTMLElement>('[data-frame]');
  const stampEl = q<HTMLElement>('[data-stamp]');
  /**
   * The stop's name for a screen reader, said once as the flight arrives at it (its words come
   * on). The caption has its own live region; this one only names the place.
   */
  const announceEl = q<HTMLElement>('[data-announce]');
  const stopNames = new Map<StopId, (typeof copy)[number]>(copy.map((c) => [c.id, c]));
  let announced: StopId | null = null;
  const captionEl = q<HTMLElement>('[data-caption]');
  const captionAt = captions.map((c) => knotIndex(c.knot) + c.offset);
  let captionShown = -1;
  /**
   * A caption stays up until it has been read (about 16 characters a second, after a moment to
   * find it), even once the flight has carried it past its window: the trip also holds a little
   * around the lines that need it (flight/pace.ts, HOLDS). It gives way to the next caption, to the
   * words of a stop it arrives at, or to a jump (keys, the chapter list).
   */
  const readTime = (): number[] =>
    captions.map((c) => Math.max(1.8, 0.6 + c.text[lang()].length / 16));
  let captionRead = readTime();
  /** How far past its window (knots) a caption may still be finishing. */
  const CAPTION_LINGER = 1.6;
  /** Seconds the shown caption has been on screen, and the stop whose words it took over. */
  let captionSeen = 0;
  let captionOver: StopId | null = null;
  /** 0 to 1: a stop's words or a caption on screen, eased (flight/camera.ts keeps him clear). */
  let wordsUp = 0;
  /** When the words of a stop were last on screen (seconds of the app's clock). */
  let wordsLastOn = -10;
  const stretchAt = stretches.map((st) => ({
    from: knotIndex(st.from[0]) + st.from[1],
    to: REJOIN_K,
    stamp: st.stamp,
  }));
  const fixEl = q<HTMLButtonElement>('[data-fix]');
  const againEl = q<HTMLElement>('[data-again]');
  const shutterEl = q<HTMLElement>('[data-shutter]');
  const soundBtn = q<HTMLButtonElement>('[data-sound]');
  const soundState = q<HTMLElement>('[data-sound-state]');

  const syncSound = (): void => {
    soundBtn?.setAttribute('aria-pressed', String(sound.on));
    if (soundState) soundState.textContent = (sound.on ? ui.on : ui.off)[lang()];
  };
  // A new language in flight (core/boot.ts swaps the page's words): the caption on screen, the
  // sound's state and the time each caption needs to be read follow it; the next stop reached is
  // named in it.
  onLang((l) => {
    captionRead = readTime();
    syncSound();
    const c = captions[captionShown];
    if (captionEl && c) captionEl.textContent = c.text[l];
  });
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
  q<HTMLButtonElement>('[data-again-fly]')?.addEventListener('click', () => scroll.fly(start, 7));

  const today = new Date();
  const pad2 = (n: number): string => String(n).padStart(2, '0');
  const stampOf = (d: Date): string =>
    `'${pad2(d.getFullYear() % 100)} ${pad2(d.getMonth() + 1)} ${pad2(d.getDate())}`;
  const todayStamp = stampOf(today);
  /** Dates that run with the flight (core/copy.ts, runs), in knots and milliseconds. */
  const DAY = 86_400_000;
  const dayOf = (iso: string | null): number =>
    iso === null
      ? Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())
      : Date.parse(`${iso}T00:00:00Z`);
  const filmRuns = runs.map((r) => ({
    from: knotIndex(r.from[0]) + r.from[1],
    to: knotIndex(r.to[0]) + r.to[1],
    start: dayOf(r.start),
    end: dayOf(r.end),
    jump: r.jump && {
      at: knotIndex(r.jump.at[0]) + r.jump.at[1],
      until: knotIndex(r.jump.until[0]) + r.jump.until[1],
      after: r.jump.after,
    },
  }));
  /** The date the film shows at knot `k` from a running date, or null where none runs. */
  const filmDate = (k: number): string | null => {
    for (const r of filmRuns) {
      if (r.jump && k >= r.jump.at && k < r.jump.until) return r.jump.after;
      if (k < r.from || k > (r.jump ? r.jump.at : r.to)) continue;
      const t = THREE.MathUtils.clamp((k - r.from) / (r.to - r.from), 0, 1);
      const day = Math.round((r.start + (r.end - r.start) * t) / DAY) * DAY;
      const d = new Date(day);
      return `'${pad2(d.getUTCFullYear() % 100)} ${pad2(d.getUTCMonth() + 1)} ${pad2(d.getUTCDate())}`;
    }
    return null;
  };

  // The shutter: a blink of black, when the photograph is taken (Keep the photo).
  const blink = (): void => {
    if (!shutterEl || reduced) return;
    shutterEl.classList.remove('blink');
    void shutterEl.offsetWidth;
    shutterEl.classList.add('blink');
  };
  q<HTMLButtonElement>('[data-save]')?.addEventListener('click', () => {
    blink();
    if (started) sound.shutter();
  });

  const routePose = newPose();
  /**
   * How he holds himself, followed frame by frame: the stance and the turn of his body ease after
   * the scroll, so a fast flick or a jump never snaps him from hanging to flying (and back).
   */
  const stance = { fly: 0, hover: 0 };
  const held = { fly: 0, flyV: 0, hover: 0, hoverV: 0, arch: 0, lift: 0, bank: 0, primed: false };
  const heldQ = new THREE.Quaternion();
  const lampColor = new THREE.Color();
  const cold = new THREE.Color(0.82, 0.88, 1.0);
  const band = new THREE.Color();
  const fogColor = new THREE.Color();
  const pointer = new THREE.Vector2();
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    pointer.set((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
  });

  const kDive = knotIndex('descend');
  const kCloud = knotIndex('roof');
  const kRuns = knotIndex('runs');
  const kClickK = knotIndex('click');
  const kHelmet = knotIndex('helmet');
  const kFaceLit = knotIndex('home');
  const kDoor = knotIndex('door');
  const kNave = knotIndex('nave');
  const kNave2 = knotIndex('nave2');
  const kApse = knotIndex('apse');
  // In the nave his lamp climbs the column's edge to the joint where the beam meets it, holds on it,
  // then finds the same joint on the frame ahead for the second pass (stages/structures.ts).
  const columnFoot = JOINT_FIRST.clone().setY(1);
  const aimPoint = new THREE.Vector3();
  const naveAim = new THREE.Vector3();
  // The conductor's entry: the gesture, and the ensemble keeping time after it (core/sound.ts).
  const kEntry = knotIndex('dawn') - 0.05;
  const kBeatEnd = knotIndex('photograph');
  let lastK = 0;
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
    half: 0,
    hold: 0,
    hand: astronaut.handPos,
    lampOut: 0,
    trailHead: 0,
    exposure: trail.exposure,
  };
  const bodyUv = new THREE.Vector2();
  // prefers-reduced-motion: nothing bends.
  const noLens = { amount: 0, chroma: 0, center: new THREE.Vector2(0.5, 0.5), radius: 1 };
  const projected = new THREE.Vector3();

  /** The first stop, and where the page's scroll starts. */
  const [atGate] = STOPS as readonly [Stop, ...Stop[]];
  const start = o.prologue?.from ?? 0;

  let started = false;
  let introT = -1;
  let lastClick = 0;
  let lastGuts = false;
  let lastSealed = !astronaut.hasFace;
  let lastStopId: StopId | null = null;
  let time = 0;
  let last = performance.now();
  let slowFrames = 0;
  const shot = o.shot;
  /** The prologue was on in the last frame. */
  let leading = false;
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
    const place = shot ?? scroll.s;
    // In a prologue the trip stands where it will take over; `open` places him and the light.
    const open = lead && o.prologue && place < o.prologue.until ? lead.at(place, time) : null;
    if (leading && !open) lead?.leave();
    leading = open !== null;
    const s = open && o.prologue ? o.prologue.until : place;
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
    // His face: almost dark under the eclipse at the opening, lit when it shows again at Next.
    astronaut.setFaceLight(smooth(kFaceLit - 1.2, kFaceLit, k));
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
    const lampOut = lampOutAt(k);
    lamp *= 1 - lampOut;
    if (open) lamp *= open.lamp;
    // His light takes the colour of the stretch he is in (core/bands.ts), fuller after the click.
    lampColor.copy(cold).lerp(bandAt(k, band), 0.3 + 0.45 * colour);

    // Him and the camera.
    stanceAt(k, stance);
    if (open) {
      stance.fly = open.fly;
      stance.hover = open.hover;
    }
    if (held.primed && !reduced) {
      // Hanging to flying and back takes at least about half a second at any scroll speed, eased
      // at both ends: a critically damped spring, not a snap.
      const w = 7;
      held.flyV += (w * w * (stance.fly - held.fly) - 2 * w * held.flyV) * dt;
      held.fly = Math.min(1, Math.max(0, held.fly + held.flyV * dt));
      held.hoverV += (w * w * (stance.hover - held.hover) - 2 * w * held.hoverV) * dt;
      held.hover = Math.min(1, Math.max(0, held.hover + held.hoverV * dt));
    } else {
      held.fly = stance.fly;
      held.hover = stance.hover;
    }
    poseAt(k, routePose, camera.aspect < 1, held.fly);
    const pose = open?.pose ?? routePose;
    const haze = open?.fog ?? mood.fog;
    {
      // About a tenth of a second behind the scroll: enough to never snap, too little to lag.
      const e = held.primed && !reduced ? 1 - Math.exp(-dt * 9) : 1;
      held.arch += (pose.arch - held.arch) * e;
      held.lift += (pose.lift - held.lift) * e;
      held.bank += (pose.bank - held.bank) * e;
      if (held.primed && !reduced) heldQ.slerp(pose.quat, e);
      else heldQ.copy(pose.quat);
      held.primed = true;
    }
    astronaut.root.position.copy(pose.pos);
    astronaut.root.quaternion.copy(heldQ);
    if (!reduced) {
      // In flight he rides the air: a slow rise and fall, and a little sway about where he heads.
      astronaut.root.position.y += open?.rise ?? Math.sin(time * 0.9) * 0.04 * held.fly;
      astronaut.root.rotateY(open?.sway ?? Math.sin(time * 0.53 + 0.7) * 0.035 * held.fly);
    }
    frame.body.copy(astronaut.root.position);
    const eye: CameraInput = {
      fov: camera.aspect < 1 ? mood.fovTall : mood.fov,
      speed: scroll.speed,
      time,
      dt,
      pointer,
      reduced,
      k,
      words: wordsUp,
      s,
    };
    if (open) lead?.camera(camera, eye);
    else applyCamera(camera, pose, eye);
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
    fog.density = haze;
    renderer.toneMappingExposure = mood.exposure * (0.05 + 0.95 * intro);

    aimPoint.lerpVectors(columnFoot, JOINT_FIRST, smooth(kDoor, kNave - 0.05, k));
    aimPoint.lerp(JOINT_SECOND, smooth(kNave + 0.4, kNave2 - 0.2, k));
    naveAim.subVectors(aimPoint, astronaut.lampPos).normalize();
    // The ad as a light in his hand is off for now: it comes back as a place (Elias, 20/12).
    const hold = 0;
    // He hangs mid-step before the ad's portal, above the clouds and before the black hole, facing
    // it while its lights keep time on their own (Elias, 20/12: no wave); he flies everywhere else
    // (core/flight.ts, stanceAt).
    lead?.rest();
    astronaut.update({
      hold,
      hover: held.hover,
      arch: held.arch,
      lift: held.lift,
      bank: held.bank,
      reach: smooth(kDive - 0.55, kDive, k) * (1 - smooth(kDive + 1, kDive + 1.6, k)),
      legs: pose.legs,
      // Reduced motion: his idle animation holds too.
      dt: reduced ? 0 : dt,
      fly: held.fly,
      lamp,
      color: lampColor,
      fog: haze,
      time: reduced ? 0 : time,
      eye: camera.position,
      aim: naveAim,
      aimWeight: smooth(kDoor - 0.3, kNave - 0.2, k) * (1 - smooth(kNave2 - 0.2, kApse, k)),
    });
    contact.update(open ? 0 : (1 - held.fly) * (1 - held.hover));
    // Set down on the stone: the light trail leaves from where he really is.
    frame.body.y = astronaut.root.position.y;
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
    frame.fog = haze;
    frame.half = halfLightAt(k);
    frame.hold = hold;
    frame.lampOut = lampOut;
    // Stages are made in quiet moments: not while the words of a stop are on, not in a fast flight.
    if (open) lead?.body(frame);
    const near = open?.words ? { stop: atGate, index: 0, presence: 1 } : stopNear(s);
    lifecycle(k, scroll.speed, near.presence < 0.5 && Math.abs(scroll.speed) < 0.03, shot !== null);
    for (const sl of slots) sl.inst?.update(frame);
    if (open) lead?.world(frame);
    // prefers-reduced-motion: the light never runs off ahead of him.
    const head = reduced ? k : trailHeadAt(k);
    frame.trailHead = head;
    trail.update({
      k,
      body: frame.body,
      dt: started ? dt : 0,
      head,
      spark: smooth(0, 0.04, head - k),
      colour,
      fogDensity: haze,
      fogColor,
      // At the bottom the light is half what it was (core/bands.ts, halfLightAt).
      gain: (0.9 + 0.6 * colour + flash) * (1 - 0.5 * frame.half) * (open?.trail ?? 1),
      time: frame.time,
      // The hairline was for the photograph seen from far; the final script has no such stop.
      wide: 0,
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
    // The conductor gives the entry and the ensemble comes in; it keeps time while he conducts.
    if (k >= kEntry && lastK < kEntry && started) sound.entry();
    lastK = k;
    sound.update({
      half: frame.half,
      beat: smooth(kEntry, kEntry + 0.12, k) * (1 - smooth(kBeatEnd - 0.4, kBeatEnd, k)),
      sea: mood.water,
      speed: scroll.speed,
      dark: 1 - Math.min(1, mood.exposure * (0.4 + 0.6 * Math.max(mood.sat, colour))),
      colour,
      height: camera.position.y,
    });

    // Interface.
    const live = root.dataset['state'] === 'live';
    // Captions for the moments that happen in flight. One inside its window takes the place of a
    // stop's words (the second pass in the church, the board he goes back to); past its window it
    // stays until read, unless the next one comes, or the words of another stop.
    let inWindow = -1;
    {
      let best = Infinity;
      captions.forEach((c, i) => {
        const d = Math.abs(k - (captionAt[i] ?? 0));
        if (d < c.span / 2 && d < best) {
          best = d;
          inWindow = i;
        }
      });
    }
    let caption = -1;
    if (inWindow >= 0) caption = inWindow;
    else if (
      captionShown >= 0 &&
      captionSeen < (captionRead[captionShown] ?? 0) &&
      // Arriving at another stop, its words come first.
      !(near.presence > 0.8 && near.stop.id !== captionOver) &&
      // A jump takes the words with it.
      Math.abs(k - (captionAt[captionShown] ?? k)) <
        (captions[captionShown]?.span ?? 0) / 2 + CAPTION_LINGER
    ) {
      caption = captionShown;
    }
    for (const [id, el] of articles) {
      // The conductor's words wait until he has caught up with his light (core/bands.ts).
      const on =
        live &&
        id === near.stop.id &&
        near.presence > 0.5 &&
        !(id === 'time' && k < REJOIN_K) &&
        // The opening's words dissolve as soon as the camera starts its run in over the waves.
        !(id === 'portrait' && s > 0.012 && !open?.words) &&
        caption < 0;
      if (el.classList.contains('on') !== on) {
        el.classList.toggle('on', on);
        el.setAttribute('aria-hidden', String(!on));
      }
      if (on) {
        wordsLastOn = time;
        if (announceEl && id !== announced) {
          announced = id;
          const c = stopNames.get(id);
          announceEl.textContent = c ? stopName(c, lang()) : '';
        }
      }
    }
    const waiting = near.stop.id === 'time' && k < REJOIN_K;
    // The counter: the stop he is at, or in flight the last one passed.
    let passed = 0;
    STOPS.forEach((st, i) => {
      if (st.s <= s + 1e-3) passed = i;
    });
    // A stop counts once its words are up (a caption in its window keeps them, and the count, back).
    const atStop = near.presence > 0.5 && !waiting && caption < 0 ? near.index : passed;
    const shownStop = STOPS[atStop]?.id ?? 'portrait';
    if (shownStop !== lastStopId) {
      lastStopId = shownStop;
      if (frameEl) frameEl.textContent = String(atStop).padStart(2, '0');
      for (const b of chapterButtons) {
        b.setAttribute('aria-current', String(b.dataset['chapter'] === shownStop));
      }
    }
    // A caption waits for a stop's words to have left (their fade), never over them.
    const clear = time - wordsLastOn > 0.55;
    if (caption !== captionShown) {
      captionSeen = 0;
      captionOver = near.presence > 0.5 ? near.stop.id : null;
    }
    const captionOn = caption >= 0 && clear && live;
    // Words on screen, eased as they fade, for the camera to keep him clear of them next frame.
    // A stop's words are foreseen as it nears (they come on at presence 0.5).
    const wordsSoon = Math.max(
      time - wordsLastOn < 0.05 || captionOn ? 1 : 0,
      Math.min(1, Math.max(0, (near.presence - 0.15) / 0.3)),
    );
    wordsUp += (wordsSoon - wordsUp) * (1 - Math.exp(-dt * 6));
    if (captionOn) captionSeen += dt;
    if (
      captionEl &&
      (caption !== captionShown || captionEl.classList.contains('on') !== captionOn)
    ) {
      const c = captions[caption];
      if (c) captionEl.textContent = c.text[lang()];
      captionEl.classList.toggle('on', captionOn);
    }
    captionShown = caption;
    if (stampEl) {
      const settled = near.presence > 0.5 && near.stop.id !== 'time';
      const stretch = settled ? undefined : stretchAt.find((st) => k >= st.from && k < st.to);
      // A date that runs with the flight (the crossing back to '17, the days of the contract).
      const running = filmDate(k);
      const year = years[near.stop.id];
      const fixed =
        settled && year !== 'count' && !(near.stop.id === 'inside' && running) ? year : undefined;
      const override = fixed ?? captions[caption]?.stamp ?? running ?? stretch?.stamp;
      let text = override ?? (year === 'count' ? null : year) ?? todayStamp;
      const flying = !override && Math.abs(scroll.speed) > 0.01 && near.presence < 0.4;
      if (flying && Math.random() < 0.4) {
        const r = (n: number): number => Math.floor(Math.random() * n);
        text = `'${r(10)}${r(10)} ${pad2(r(12) + 1)} ${pad2(r(28) + 1)}`;
      }
      if (!flying || text !== stampEl.textContent) stampEl.textContent = text;
    }
    // The trip's interface (counter, chapters, date) wakes as he takes off, not before.
    const awake = open ? open.awake : s > 0.055;
    if (root.hasAttribute('data-awake') !== awake) root.toggleAttribute('data-awake', awake);
    if (fixEl) {
      const show = live && click > 0.33 && click < 0.72;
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

  // Capture and measuring modes (?shot, ?rec): the pieces a script needs to read or drive.
  if (shot !== null || params.has('rec')) {
    (window as unknown as Record<string, unknown>)['__lx'] = {
      renderer,
      scene,
      camera,
      astronaut,
      post,
      STOP_KNOT,
      scroll,
      frame,
    };
  }
  requestAnimationFrame(loop);

  return {
    fly: (s, seconds) => scroll.fly(s, seconds),
    start(withSound) {
      if (started) return;
      started = true;
      syncSound();
      void withSound;
      if (shot !== null || reduced || lead) {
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
