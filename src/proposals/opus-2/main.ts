/**
 * Long Exposure: the scene, the loop and the interface, wired to one number (the scroll, `s`).
 */
import * as THREE from 'three';
import { createAstronaut } from './astronaut';
import { createChurch } from './church';
import { createClouds } from './clouds';
import { createCoast } from './coast';
import { createCode } from './code';
import { years } from './copy';
import { newPose, poseAt } from './flight';
import { createScroll } from './input';
import { CLICK_FIXED_S, STOPS, clickPhase, knotAt, moodAt, stopNear, type StopId } from './journey';
import { createPost } from './post';
import { createSky } from './sky';
import type { Sound } from './sound';
import { createTrail } from './trail';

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

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: 'high-performance',
    stencil: false,
    // Capture and recording modes read the canvas back.
    preserveDrawingBuffer: o.shot !== null || new URLSearchParams(location.search).has('rec'),
  });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  let dpr = Math.min(devicePixelRatio || 1, mobile ? 1.6 : 1.5);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x020306, 0.012);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 2000);
  // The night itself: almost nothing, a cold sky over a black ground.
  scene.add(new THREE.HemisphereLight(0x5a6478, 0x050506, 0.05));

  const sky = createSky(dpr);
  scene.add(sky.group);
  const coast = createCoast(dpr, mobile);
  scene.add(coast.group);
  const church = createChurch();
  scene.add(church.group);
  const clouds = createClouds(dpr, mobile);
  scene.add(clouds.group);
  const astronaut = createAstronaut(renderer);
  scene.add(astronaut.root);

  // The line of code floats in the dark at the click, held in the frame while it is fixed: ahead
  // of him on a wide screen, above him on a phone.
  scene.add(camera);
  const code = createCode(
    new THREE.Vector3(mobile ? 0.1 : 0.55, mobile ? 1.05 : 0.4, mobile ? -4.2 : -4.6),
    new THREE.Vector3(0, 0, 0),
    mobile,
  );
  camera.add(code.mesh);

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

  // The suit, then the trail drawn from his poses.
  let progressT = 0;
  const tick = setInterval(() => {
    progressT = Math.min(0.9, progressT + 0.04);
    o.onProgress(progressT);
  }, 120);
  await astronaut.ready.finally(() => clearInterval(tick));
  const trail = createTrail(astronaut.lampLocal, mobile);
  scene.add(trail.mesh);
  // Compile everything before the first frame (off the main thread where the browser can).
  await renderer.compileAsync(scene, camera).catch(() => undefined);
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
  const filmEl = q<HTMLElement>('[data-film]');
  const bulbEl = q<HTMLElement>('[data-bulb]');
  const evEl = q<HTMLElement>('[data-ev]');
  const hintEl = q<HTMLElement>('[data-hint]');
  const fixEl = q<HTMLButtonElement>('[data-fix]');
  const againEl = q<HTMLAnchorElement>('[data-again]');
  const levelEl = q<HTMLElement>('[data-level]');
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
  againEl?.addEventListener('click', (e) => {
    e.preventDefault();
    scroll.fly(0, 5);
  });

  const today = new Date();
  const pad2 = (n: number): string => String(n).padStart(2, '0');
  const todayStamp = `'${pad2(today.getFullYear() % 100)} ${pad2(today.getMonth() + 1)} ${pad2(today.getDate())}`;

  // State.
  const pose = newPose();
  const lampColor = new THREE.Color();
  const cold = new THREE.Color(0.82, 0.88, 1.0);
  const warm = new THREE.Color(1.0, 0.72, 0.42);
  const fogColor = new THREE.Color();
  const pointer = new THREE.Vector2();
  const pointerS = new THREE.Vector2();
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    pointer.set((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
  });

  let started = false;
  let introT = -1;
  let shutterAt = 0;
  let lastClick = 0;
  let lastStopId: StopId | null = null;
  let time = 0;
  let last = performance.now();
  let slowFrames = 0;
  let bulbStart = 0;
  const shot = o.shot;

  const setStamp = (id: StopId, presence: number, flying: boolean): void => {
    if (!stampEl) return;
    const y = years[id];
    let text = y ?? todayStamp;
    if (flying && presence < 0.4) {
      // The date wheels turn between stops.
      const r = (n: number): number => Math.floor(Math.random() * n);
      text = `'${r(10)}${r(10)} ${pad2(r(12) + 1)} ${pad2(r(28) + 1)}`;
      if (Math.random() < 0.6) return;
    }
    if (stampEl.textContent !== text) stampEl.textContent = text;
  };

  const frame = (): void => {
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
    // The light breaks out at the end of the click.
    const flash = smooth(0.86, 0.93, click) * (1 - smooth(0.93, 1.0, click));
    const colour = Math.max(mood.colour, smooth(0.88, 0.97, click));

    // Intro: dark, then the shutter, then his lamps.
    let intro = 1;
    if (introT >= 0) {
      introT += dt;
      intro = smooth(1.3, 1.75, introT);
      if (intro > 0 && intro < 1) intro *= 0.55 + 0.45 * Math.sin(introT * 60) ** 2;
      if (introT > 1.25 && shutterAt === 0) {
        shutterAt = time;
        sound.lamp();
      }
      if (introT > 2) {
        if (root.dataset['state'] !== 'live') root.dataset['state'] = 'live';
      }
      if (introT > 6) introT = -1;
    }

    // The lamp: cold and failing in the cloud, warm and strong after the click.
    let lamp = mood.lamp * intro;
    if (mood.lamp < 0.7 && !reduced) {
      const n = Math.sin(time * 13.1) * Math.sin(time * 7.7 + 1.3) * Math.sin(time * 3.1);
      lamp *= n > 0.55 ? 0.25 : 0.85 + 0.15 * Math.sin(time * 40);
    }
    lamp += flash * 1.4;
    lampColor.copy(cold).lerp(warm, colour);

    // Him and the camera.
    poseAt(k, pose, camera.aspect < 1);
    astronaut.root.position.copy(pose.pos);
    astronaut.root.quaternion.copy(pose.quat);
    // A slow float, never still.
    if (!reduced) astronaut.root.position.y += Math.sin(time * 0.9) * 0.04 * mood.fly;
    camera.position.copy(pose.cam);
    if (!reduced) {
      pointerS.lerp(pointer, 1 - Math.exp(-dt * 2));
      camera.position.x += Math.sin(time * 0.31) * 0.06 + pointerS.x * 0.25;
      camera.position.y += Math.sin(time * 0.23 + 1) * 0.05 - pointerS.y * 0.15;
    }
    // Portrait: aim closer to him, so a tall narrow frame keeps him in it.
    if (camera.aspect < 1) pose.look.lerp(pose.pos, 0.25 * (1 - camera.aspect));
    camera.lookAt(pose.look);
    // Portrait: open the lens so he and the land still fit across.
    const aspect = camera.aspect;
    const widen = aspect < 1 ? Math.min(1.85, (1.15 / aspect) ** 0.62) : 1;
    camera.fov = (2 * Math.atan(Math.tan((mood.fov * Math.PI) / 360) * widen) * 180) / Math.PI;
    camera.updateProjectionMatrix();

    // Air.
    fogColor.setRGB(...mood.fogColor);
    const fog = scene.fog as THREE.FogExp2;
    fog.color.copy(fogColor);
    fog.density = mood.fog;
    renderer.toneMappingExposure = mood.exposure * (0.35 + 0.65 * Math.max(intro, 0.15));
    const camY = camera.position.y;
    const inside = smooth(30, 42, camY) * (1 - smooth(64, 74, camY)) * mood.clouds;
    sky.setStars(mood.stars);
    sky.setFog(fogColor, inside * 0.95);
    sky.setDawn(colour * smooth(66, 80, camY));
    sky.follow(camera);

    astronaut.update({ dt, fly: mood.fly, lamp, color: lampColor, fog: mood.fog, time });
    coast.update({
      time,
      camera,
      fogDensity: mood.fog,
      fogColor,
      lampPos: astronaut.lampPos,
      lampDir: astronaut.lampDir,
      lampColor,
      lamp,
      sea: mood.sea,
    });
    const atStructures = smooth(2.6, 4.2, k) * (1 - smooth(6.6, 7.6, k));
    church.update(astronaut.lampPos, atStructures);
    clouds.update({
      time,
      camera,
      opacity: mood.clouds,
      lampPos: astronaut.lampPos,
      lampColor,
      lamp,
      fogDensity: mood.fog,
      fogColor,
      topLight: colour,
    });
    trail.update({
      head: k,
      colour,
      fogDensity: mood.fog,
      fogColor,
      gain: 0.9 + 0.6 * colour + flash,
      time,
    });
    code.update(click, time, mood.fog);

    const sat = mood.sat + (1.12 - mood.sat) * colour;
    post.update({
      sat,
      grain: reduced ? 0 : mood.grain,
      time: reduced ? 0 : time,
      flash: flash * 0.16,
      bloom: mood.bloom + flash * 0.8,
      fade: 0,
    });
    post.render();

    // Sound.
    if (click >= 0.3 && lastClick < 0.3) sound.error();
    if (click >= 0.76 && lastClick < 0.76) sound.fixed();
    lastClick = click;
    sound.update({
      sea: mood.sea,
      speed: scroll.speed,
      dark: 1 - Math.min(1, Math.max(0, (mood.ev + 3) / 3)),
      colour,
      height: camY,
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
      const idx = STOPS.findIndex((x) => x.id === near.stop.id);
      if (frameEl) frameEl.textContent = String(Math.max(0, idx)).padStart(2, '0');
      for (const b of chapterButtons) {
        b.setAttribute('aria-current', String(b.dataset['chapter'] === near.stop.id));
      }
    }
    setStamp(near.stop.id, near.presence, Math.abs(scroll.speed) > 0.01);
    if (filmEl) {
      const film = sat < 0.15 ? 'ACROS' : sat < 0.6 ? 'CLASSIC CHROME' : 'VELVIA';
      if (filmEl.textContent !== film) filmEl.textContent = film;
    }
    if (bulbEl && started) {
      const sec = Math.floor(time - bulbStart);
      const txt = `BULB ${pad2(Math.floor(sec / 60))}:${pad2(sec % 60)}`;
      if (bulbEl.textContent !== txt) bulbEl.textContent = txt;
    }
    const ev = THREE.MathUtils.clamp(mood.ev + flash * 2 + colour * 0.3 * (1 - mood.colour), -3, 3);
    evEl?.style.setProperty('--ev', ev.toFixed(2));
    if (levelEl) {
      // The electronic level follows the camera's roll against the horizon.
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
      levelEl.style.setProperty('--roll', `${(-Math.atan2(right.y, up.y) * 180) / Math.PI}deg`);
    }
    hintEl?.classList.toggle('on', live && s < 0.02 && scroll.idle > 1.2);
    if (fixEl) {
      const show = live && click > 0.33 && click < 0.6;
      if (fixEl.hidden === show) fixEl.hidden = !show;
    }
    if (againEl) {
      const show = live && s > 0.985;
      if (againEl.hidden === show) againEl.hidden = !show;
    }

    requestAnimationFrame(frame);
  };

  if (shot !== null) {
    (window as unknown as Record<string, unknown>)['__lx'] = {
      renderer,
      scene,
      camera,
      astronaut,
      post,
    };
  }

  // Render a first frame under the gate, so the intro opens on a ready picture.
  requestAnimationFrame(frame);

  return {
    start(withSound) {
      if (started) return;
      started = true;
      bulbStart = time;
      syncSound();
      void withSound;
      if (shot !== null || reduced) {
        root.dataset['state'] = 'live';
        introT = -1;
      } else {
        root.dataset['state'] = 'intro';
        introT = 0;
        sound.shutter();
      }
      scroll.enabled = true;
    },
  };
}
