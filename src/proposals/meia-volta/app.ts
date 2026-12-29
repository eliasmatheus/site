/**
 * Half turn, the app: one scene, one shot. The sky, the suit, the church on its rock, the lights
 * and the film are the trip's own modules, imported as they are and held at frame 07; the dawn,
 * the door, the water and the path are this proposal's.
 */
import * as THREE from 'three';
import { createAstronaut } from '../unified/core/astronaut';
import { createPointer } from '../unified/core/pointer';
import { createPost } from '../unified/core/post';
import type { Frame } from '../unified/core/stage';
import { moodAt } from '../unified/core/journey';
import { bandAt } from '../unified/core/bands';
import { driftingLight } from '../unified/image/flecks';
import { rig } from '../unified/image/look';
import { sky } from '../unified/image/sky';
import { structures } from '../unified/stages/structures';
import { SUN_DIR, createDawn, placeSun } from './dawn';
import { DOOR, VIOLET, createDoor } from './door';
import { createHang } from './hang';
import { K07, S07, azimuth, createPath } from './path';
import { createScroll, type Scroll } from './scroll';
import { warmRock } from './shore';
import { NO_MIRROR, ONLY_MIRROR, createSea } from './water';
import { createRipples } from './waves';

export interface App {
  scroll: Scroll;
  /** Draws from now on; resolves when the first whole frame is on the canvas. */
  start(): Promise<void>;
}

interface Options {
  canvas: HTMLCanvasElement;
  reduced: boolean;
  /** Capture: hold this place of the shot. */
  shot: number | null;
  /** Every frame, after the picture. */
  onFrame(s: number, speed: number, dt: number): void;
  onStep(): void;
}

const DEG = Math.PI / 180;
const CHURCH = new THREE.Vector3(0, 0, -52);

export async function createApp(o: Options): Promise<App> {
  const { canvas, reduced } = o;
  const mobile = matchMedia(
    '(max-width: 767px), (pointer: coarse) and (max-width: 1024px)',
  ).matches;
  const params = new URLSearchParams(location.search);
  const capture = o.shot !== null || params.has('rec');
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: 'high-performance',
    stencil: false,
    preserveDrawingBuffer: capture,
  });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  let dpr = Math.min(devicePixelRatio || 1, 1.5);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x08101a, 0.002);
  const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 2400);
  camera.layers.enable(NO_MIRROR);
  scene.add(camera);
  const breathe = (): Promise<void> => new Promise((done) => setTimeout(done, 0));

  const mood = moodAt(K07);
  const ctx = { scene, camera, renderer, mobile, reduced };
  const path = createPath(camera.aspect);

  // The trip's pieces, at frame 07.
  const night = await sky.create(ctx);
  await breathe();
  const lights = await rig.create(ctx);
  const church = await structures.create(ctx);
  const warmth = warmRock(church.group);
  // Keep the mirror proxy and the island on the same scale, anchored at the facade.
  const island = new THREE.Group();
  island.add(church.group);
  scene.add(night.group, lights.group, island);
  await breathe();
  const astronaut = createAstronaut(renderer);
  scene.add(astronaut.root);

  const dawn = createDawn();
  scene.add(dawn.mesh);
  const door = createDoor();
  const placeDoor = (): void => {
    // On the left of the first frame, over the same water; closer to him on a narrow screen.
    const tall = camera.aspect < 1;
    path.at(0, camera);
    const dir = azimuth(path.sun + (tall ? 5.4 : 7.2) * DEG);
    door.position.copy(camera.position).addScaledVector(dir, tall ? 23 : 20);
    door.position.y = 0;
    door.lookAt(camera.position.x, 0, camera.position.z);
    door.rotateY(0.04);
  };
  placeDoor();
  scene.add(door);
  const violet = new THREE.PointLight(VIOLET, 60, 40, 1.6);
  violet.position.copy(door.position).setY(2.6);
  scene.add(violet);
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
  island.add(solid(15, 12.6, 37, 0, -70));
  // The trip hides the drawing's lines from its own mirror; this calmer one can hold them, dimmed
  // with distance as they crowd together.
  const ink = { uGain: { value: 1 } };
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
  });

  // What fills the air and the picture stays out of the mirror; the water reads the sky from a
  // cube drawn once, from the very same dome.
  for (const root of [night.group, dawn.mesh])
    root.traverse((x) => {
      x.layers.set(NO_MIRROR);
    });
  night.group.traverse((x) => {
    if (x instanceof THREE.Points) x.renderOrder = -3;
  });

  // The trip's drifting lights, waking with the night.
  const motes = driftingLight(reduced ? 0 : mobile ? 360 : 840);
  motes.field.layers.set(NO_MIRROR);
  scene.add(motes.field);

  const pointer = createPointer({ reduced, canvas });
  const color = new THREE.Color();
  const frame: Frame = {
    s: S07,
    k: K07,
    time: 0,
    dt: 0,
    speed: 0,
    mood,
    colour: mood.colour,
    flash: 0,
    click: 0,
    body: new THREE.Vector3(),
    lampPos: astronaut.lampPos,
    lampDir: astronaut.lampDir,
    lampColor: color,
    lamp: 0,
    camera,
    fog: mood.fog,
    fogColor: new THREE.Color(...mood.fogColor),
    pointer: pointer.field,
    lens: { add: () => undefined },
    half: 0,
    hold: 0,
    hand: astronaut.handPos,
    lampOut: 0,
    trailHead: K07,
    // Only the stages of the end of the trip read the trail's exposure, and none is here.
    exposure: undefined as unknown as Frame['exposure'],
  };
  color.set(0.82, 0.88, 1).lerp(bandAt(K07, new THREE.Color()), 0.3 + 0.45 * mood.colour);

  await Promise.all([astronaut.ready, dawn.ready]);
  astronaut.setSeal(1);
  astronaut.setFaceLight(0);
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
    dawn.uniforms.uSpan.value = camera.aspect < 1 ? 1.55 : 1;
    if (bakedFor === path.sun) return;
    bakedFor = path.sun;
    const dome = new THREE.Scene();
    path.at(1, camera);
    night.update(frame);
    night.group.position.set(0, 0, 0);
    dawn.mesh.position.set(0, 0, 0);
    dawn.uniforms.uDisc.value = 0;
    dawn.uniforms.uKeep.value = 1;
    dome.add(night.group);
    for (const target of [dark, lit]) {
      if (target === lit) dome.add(dawn.mesh);
      const eye = new THREE.CubeCamera(0.1, 2000, target);
      eye.traverse((x) => {
        x.layers.enable(NO_MIRROR);
      });
      dome.add(eye);
      eye.update(renderer, dome);
    }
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
  });
  scene.add(sea.mesh);
  const post = createPost(renderer, scene, camera, mobile);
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
  scene.traverse((x) => {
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

  const resize = (): void => {
    const w = innerWidth;
    const h = innerHeight;
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    post.setSize(w, h, dpr);
    const m = mobile ? 0.5 : 0.62;
    sea.setSize(w * dpr * m, h * dpr * m);
    camera.aspect = w / h;
    path.resize(camera.aspect);
    bake();
    placeDoor();
    violet.position.copy(door.position).setY(2.6);
  };
  resize();
  addEventListener('resize', resize);

  const scroll = createScroll({ reduced, onStep: o.onStep });

  // The rig's lights, by kind: [rim, moon, bounce] and the sky.
  const suns = lights.group.children.filter((x) => x instanceof THREE.DirectionalLight);
  const domeLight = lights.group.children.find((x) => x instanceof THREE.HemisphereLight);
  const [rim, moon, bounce] = suns;
  const warm = new THREE.Color(1, 0.56, 0.34);
  const shade = new THREE.Color(0.74, 0.73, 0.84);
  const peach = new THREE.Color(0.92, 0.64, 0.46);
  const skyDay = new THREE.Color(0.86, 0.79, 0.76);
  const seaDay = new THREE.Color(0.5, 0.38, 0.3);
  const to = new THREE.Vector3();
  const skyNight = domeLight?.color.clone() ?? new THREE.Color();
  const seaNight = domeLight?.groundColor.clone() ?? new THREE.Color();
  /** The rig as frame 07 has it, turned towards the dawn by how far he is from the night. */
  const light = (nightness: number): void => {
    lights.update(frame);
    const d = 1 - nightness;
    if (!rim || !moon || !bounce || !domeLight) return;
    rim.color.lerp(warm, d);
    rim.position.lerp(to.copy(SUN_DIR).multiplyScalar(6).setY(1.5).add(frame.body), d);
    rim.intensity += (3.1 - rim.intensity) * d;
    moon.color.lerp(shade, d);
    moon.position.lerp(to.copy(SUN_DIR).multiplyScalar(-4).setY(5).add(frame.body), d);
    moon.intensity += (1.15 - moon.intensity) * d;
    bounce.color.set(0x6f8fb0).lerp(peach, d);
    bounce.intensity += (0.5 - bounce.intensity) * d;
    domeLight.color.copy(skyNight).lerp(skyDay, d);
    domeLight.groundColor.copy(seaNight).lerp(seaDay, d);
    domeLight.intensity += (1.35 - domeLight.intensity) * d;
  };

  const parallax = new THREE.Vector2();
  const hand = new THREE.Vector3();
  const handBefore = new THREE.Vector3();
  let handSeen = false;
  const touchWater = (dt: number, time: number): void => {
    if (!ripples) return;
    const ray = pointer.field.ray;
    camera.getWorldDirection(to);
    const reach = mobile ? 7.2 : 11;
    const cx = camera.position.x + to.x * reach;
    const cz = camera.position.z + to.z * reach;
    if (pointer.field.active > 0.02 && ray.direction.y < -0.02) {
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
    const low = 1 - THREE.MathUtils.smoothstep(frame.body.y, 1.4, 2);
    if (low > 0.01 && Math.sin(time * 1.9) > 0.97)
      ripples.press(frame.body.x, frame.body.z, 0.3, 0.006 * low);
    ripples.update(dt, cx, cz);
  };

  /** A place held for a capture, instead of the scroll. */
  let held = o.shot;
  let time = held === null ? 0 : 7.3;
  let last = performance.now();
  let slow = 0;
  let live = false;
  let first: (() => void) | null = null;
  const lens = { amount: 0, chroma: 0, center: new THREE.Vector2(0.5, 0.5), radius: 1 };

  const draw = (dt: number): void => {
    const u = held ?? scroll.s;
    const shot = path.at(u, camera);
    const calm = reduced ? 0 : 1;
    // He rides the air, and the hand moves the camera a little; both small, the horizon level.
    const arrival = THREE.MathUtils.smoothstep(u, 0.64, 0.98);
    shot.pose.pos.y += calm * Math.sin(time * 0.9) * (0.035 + 0.005 * shot.fly);
    parallax.lerp(pointer.field.ndc, calm * (1 - Math.exp(-dt * 2.4)));
    if (held === null && calm) {
      const hold = 1 - arrival;
      to.set(1, 0, 0).applyQuaternion(camera.quaternion);
      camera.position.addScaledVector(
        to,
        (parallax.x * 0.22 + Math.sin(time * 0.31) * 0.05) * hold,
      );
      camera.position.y += (parallax.y * 0.1 + Math.sin(time * 0.23 + 1) * 0.03) * hold;
      camera.position.y = Math.max(0.7, camera.position.y);
      camera.updateMatrixWorld();
    }
    astronaut.root.position.copy(shot.pose.pos);
    astronaut.root.quaternion.copy(shot.pose.quat);
    if (calm)
      astronaut.root.rotateY(
        THREE.MathUtils.lerp(
          Math.sin(time * 0.47) * 0.05 * (1 - 0.5 * shot.fly),
          Math.sin(time * 0.53 + 0.7) * 0.035,
          arrival,
        ),
      );
    frame.body.copy(shot.pose.pos);
    frame.time = reduced ? 0 : time;
    frame.dt = dt;
    frame.speed = scroll.speed;
    frame.lamp = mood.lamp * THREE.MathUtils.smoothstep(u, 0.55, 0.95);
    frame.fog = THREE.MathUtils.lerp(0.0012, mood.fog, THREE.MathUtils.smoothstep(u, 0.45, 1));
    const fog = scene.fog as THREE.FogExp2;
    fog.color.copy(frame.fogColor);
    fog.density = frame.fog;
    pointer.update(camera, frame.body, dt);
    for (const r of rest) r.bone.quaternion.copy(r.turn);
    astronaut.update({
      hover: 0.55 * (1 - shot.fly),
      arch: shot.pose.arch,
      lift: shot.pose.lift,
      bank: shot.pose.bank,
      legs: shot.pose.legs,
      dt: reduced ? 0 : dt,
      fly: shot.fly,
      lamp: frame.lamp,
      color,
      fog: frame.fog,
      time: frame.time,
      eye: camera.position,
    });
    hang(1 - THREE.MathUtils.smoothstep(shot.fly, 0, 0.7), frame.time);
    night.update(frame);
    church.update(frame);
    const scale = THREE.MathUtils.lerp(
      camera.aspect < 1 ? 0.42 : 0.48,
      1,
      THREE.MathUtils.smoothstep(u, 0.38, 0.97),
    );
    island.scale.setScalar(scale);
    island.position.z = -52 * (1 - scale);
    // The trip stops drawing the church from this far away; here it is where he is going.
    church.group.visible = true;
    light(shot.night);
    motes.update(frame);
    const glow = (motes.field.material as THREE.ShaderMaterial).uniforms['strength'];
    if (glow) glow.value *= THREE.MathUtils.smoothstep(u, 0.5, 0.95);
    dawn.mesh.position.copy(camera.position);
    dawn.uniforms.uTime.value = frame.time;
    // The sun is 2.6 % of the height of the picture, whatever the lens.
    dawn.uniforms.uSize.value = 0.026 * Math.tan((camera.fov * DEG) / 2);
    const keep = 1 - THREE.MathUtils.smoothstep(u, 0.83, 0.97);
    dawn.uniforms.uKeep.value = keep;
    vignette.value = 1 - 0.7 * keep * (1 - THREE.MathUtils.smoothstep(u, 0.6, 0.97));
    warmth.value = 0.85 * THREE.MathUtils.smoothstep(u, 0.45, 0.75) * keep;
    touchWater(dt, time);
    ink.uGain.value = THREE.MathUtils.clamp(
      (17 * scale) / camera.position.distanceTo(CHURCH),
      0.12,
      0.62,
    );
    // On a phone the mirrored lines would be a second church: they go down as he arrives.
    if (mobile) ink.uGain.value *= 1 - 0.7 * THREE.MathUtils.smoothstep(u, 0.85, 1);
    sea.update({ time: frame.time + 40, camera, night: shot.night, keep });
    renderer.toneMappingExposure = mood.exposure;
    sea.reflect(scene, camera);
    post.update({
      sat: mood.sat,
      grain: reduced ? 0 : mood.grain,
      time: frame.time,
      flash: 0,
      bloom: mood.bloom,
      fade: 0,
      lens,
      pointer: pointer.field,
    });
    post.render();
  };

  const tick = (dt: number): void => {
    time += dt;
    if (held === null) scroll.update(dt);
    draw(dt);
    o.onFrame(held ?? scroll.s, scroll.speed, dt);
  };
  const loop = (): void => {
    const now = performance.now();
    const raw = (now - last) / 1000;
    last = now;
    // Give up resolution while frames run long.
    slow = raw > 0.024 && raw < 0.3 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 40 && dpr > 0.8 && !capture) {
      dpr = Math.max(0.8, dpr - 0.15);
      slow = 0;
      resize();
    }
    tick(Math.min(0.05, raw));
    if (first) {
      first();
      first = null;
    }
    // Recorded frame by frame (?rec): the script calls the ticks.
    if (!params.has('rec')) requestAnimationFrame(loop);
  };

  if (capture) {
    (window as unknown as Record<string, unknown>)['__mv'] = {
      renderer,
      scene,
      camera,
      scroll,
      path,
      draw,
      tick,
      hold(u: number | null) {
        held = u;
      },
      get dpr() {
        return dpr;
      },
    };
  }
  // Every program ready before the first frame is shown.
  await renderer.compileAsync(scene, camera).catch(() => undefined);

  return {
    scroll,
    start() {
      if (live) return Promise.resolve();
      live = true;
      last = performance.now();
      return new Promise((done) => {
        first = done;
        requestAnimationFrame(loop);
      });
    },
  };
}
