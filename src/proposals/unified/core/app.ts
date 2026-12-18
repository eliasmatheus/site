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
import { bandAt, lampOutAt, trailHeadAt } from './bands';
import { captions, years } from './copy';
import { newPose, poseAt } from './flight';
import { createScroll } from './input';
import {
  CLICK_FIXED_S,
  STOPS,
  STOP_KNOT,
  clickPhase,
  helmetAt,
  knotAt,
  knotIndex,
  moodAt,
  stopNear,
  type StopId,
} from './journey';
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
    /** Since when the flight has wanted it (s), so a fast pass does not build it for nothing. */
    wanted: number;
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
      wanted: -1,
    };
    // Every stage is made once at the gate so its shaders compile there, never in flight.
    slot.inst = await m.create(ctx);
    scene.add(slot.inst.group);
    slots.push(slot);
  }
  o.onProgress(0.25);

  /** How far `k` is from where a stage can be seen (0 inside), in knots. */
  const reach = (sl: Slot, k: number): number => Math.max(0, sl.from - k, k - sl.to);
  const MAX_LAZY = 3;
  const LEAD = 0.6;
  const KEEP = 1.1;
  /** Materials kept from the gate, so their compiled programs stay (core/dispose.ts). */
  const warm: THREE.Material[] = [];
  const free = (sl: Slot, keep?: THREE.Material[]): void => {
    if (!sl.inst) return;
    sl.inst.dispose?.();
    scene.remove(sl.inst.group);
    disposeObject(sl.inst.group, keep);
    sl.inst = null;
  };
  const build = async (sl: Slot): Promise<void> => {
    sl.loading = true;
    try {
      const inst = await sl.module.create(ctx);
      // Compile off the frame where the platform allows it, before it is ever drawn.
      await renderer.compileAsync(inst.group, camera, scene).catch(() => undefined);
      sl.inst = inst;
      scene.add(inst.group);
    } finally {
      sl.loading = false;
    }
  };
  const lifecycle = (k: number, now: number, eager: boolean): void => {
    const lazy = slots.filter((sl) => sl.lazy);
    // The ones to keep: the nearest few within reach.
    const want = lazy
      .filter((sl) => reach(sl, k) <= LEAD)
      .sort((a, b) => reach(a, k) - reach(b, k))
      .slice(0, MAX_LAZY);
    for (const sl of lazy) {
      const wanted = want.includes(sl);
      if (wanted && sl.wanted < 0) sl.wanted = now;
      if (!wanted) sl.wanted = -1;
      const alive = lazy.filter((x) => x.inst || x.loading).length;
      if (wanted && !sl.inst && !sl.loading && (eager || now - sl.wanted > 0.15)) {
        if (alive >= MAX_LAZY) {
          // Make room: the farthest one that is not wanted goes.
          const out = lazy
            .filter((x) => x.inst && !want.includes(x))
            .sort((a, b) => reach(b, k) - reach(a, k))[0];
          if (out) free(out);
          else continue;
        }
        void build(sl);
      } else if (!wanted && sl.inst && reach(sl, k) > KEEP) {
        free(sl);
      }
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
  engraveShadow(silhouette(renderer, astronaut.root, astronaut.setHelmet, !astronaut.hasFace));
  scene.add(trail.object);
  await renderer.compileAsync(scene, camera).catch(() => undefined);
  // Compiled: now the stages that live only near the flight let go of the rest until needed.
  for (const sl of slots) if (sl.lazy) free(sl, warm);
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
  const captionEl = q<HTMLElement>('[data-caption]');
  const captionAt = captions.map((c) => knotIndex(c.knot) + c.offset);
  let captionShown = -1;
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

  // The shutter: a blink of black, when the helmet closes and when the photograph is taken.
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
  };

  let started = false;
  let introT = -1;
  let lastClick = 0;
  let lastGuts = false;
  let lastHelmet = !astronaut.hasFace;
  let lastPhoto = false;
  let lastStopId: StopId | null = null;
  let time = 0;
  let last = performance.now();
  let slowFrames = 0;
  const shot = o.shot;
  if (!astronaut.hasFace) astronaut.setHelmet(true);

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

    // The helmet: on as he turns to the bay; its click is the shutter's.
    const helmetOn = !astronaut.hasFace || helmetAt(k) >= 0.5;
    if (helmetOn !== lastHelmet) {
      astronaut.setHelmet(helmetOn);
      if (started) {
        blink();
        if (helmetOn) sound.shutter();
      }
      lastHelmet = helmetOn;
    }

    // The lamp: off without the helmet, failing in the cloud, warm after the click.
    let lamp =
      mood.lamp * (astronaut.hasFace ? smooth(0.5, 0.9, helmetAt(k)) : smooth(0, kHelmet, k));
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

    // Air.
    fogColor.setRGB(...mood.fogColor);
    const fog = scene.fog as THREE.FogExp2;
    fog.color.copy(fogColor);
    fog.density = mood.fog;
    renderer.toneMappingExposure = mood.exposure * (0.05 + 0.95 * intro);

    astronaut.update({
      dt,
      fly: mood.fly,
      lamp,
      color: lampColor,
      fog: mood.fog,
      time,
      eye: camera.position,
      // In the nave the lamps look up at the beam ahead, so the light reaches the chords at 12 m.
      aim: naveAim,
      aimWeight: smooth(kDoor - 0.3, kNave - 0.2, k) * (1 - smooth(kNave2 - 0.2, kApse, k)),
    });
    frame.s = s;
    frame.k = k;
    frame.time = time;
    frame.dt = dt;
    frame.speed = scroll.speed;
    frame.mood = mood;
    frame.colour = colour;
    frame.flash = flash;
    frame.click = click;
    frame.lamp = lamp;
    frame.fog = mood.fog;
    lifecycle(k, time, shot !== null);
    for (const sl of slots) sl.inst?.update(frame);
    const head = trailHeadAt(k);
    trail.update({
      head,
      spark: smooth(0, 0.04, head - k),
      colour,
      fogDensity: mood.fog,
      fogColor,
      gain: 0.9 + 0.6 * colour + flash,
      time,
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
    const near = stopNear(s);
    const live = root.dataset['state'] === 'live';
    for (const [id, el] of articles) {
      const on = live && id === near.stop.id && near.presence > 0.5;
      if (el.classList.contains('on') !== on) {
        el.classList.toggle('on', on);
        el.setAttribute('aria-hidden', String(!on));
      }
    }
    if (near.stop.id !== lastStopId && near.presence > 0.5) {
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
      const override = captions[caption]?.stamp;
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
