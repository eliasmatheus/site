// Single persistent Three.js WebGL world for LOAD PATH (/proposals/neon/).
// One WebGL context, zero scene cuts: the camera descends and rises along a continuous
// architectural plumb line through all five narrative chapters.

import * as THREE from 'three';
import {
  MONOLITH_FRAG,
  MONOLITH_VERT,
  PARTICLE_FRAG,
  PARTICLE_VERT,
  RETROFIT_FRAG,
  RETROFIT_VERT,
  STRESS_FRAG,
  STRESS_VERT,
} from './shaders';

export interface FootingVisualState {
  B: number;
  D: number;
  ratio: number;
  status: 'fail' | 'over' | 'ok';
}

export interface StageState {
  scrollT: number; // 0..1 continuous scroll progress
  clickPhase: number; // 0..1 desert -> ordered lattice transition
  retrofitSplit: number; // 0..1 (0 = full 2021, 1 = full 2026)
  footing: FootingVisualState;
  pointerX: number; // -1..1
  pointerY: number; // -1..1
  reducedMotion: boolean;
}

const PARTICLE_COUNT = 3400;

function seeded(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function setUniform(map: Record<string, THREE.IUniform>, key: string, value: unknown): void {
  const u = map[key];
  if (u) u.value = value;
}

export class LoadPathStage {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly clock = new THREE.Clock();

  // Reusable camera vectors to avoid per-frame allocations.
  private readonly camTarget = new THREE.Vector3();
  private readonly camPos = new THREE.Vector3();
  private readonly lightVec = new THREE.Vector3(0.65, 0.42, 0.62);

  // Act groups along vertical axis.
  private readonly monolithGroup = new THREE.Group();
  private readonly footingGroup = new THREE.Group();
  private readonly retrofitGroup = new THREE.Group();
  private readonly horizonGroup = new THREE.Group();

  // Key shader uniforms.
  private readonly particleUniforms: Record<string, THREE.IUniform>;
  private readonly monolithUniforms: Record<string, THREE.IUniform>;
  private readonly stressUniforms: Record<string, THREE.IUniform>;
  private readonly retrofitMaterials: THREE.ShaderMaterial[] = [];

  // Dynamic footing meshes.
  private readonly footingPad: THREE.Mesh;
  private readonly footingColumn: THREE.Mesh;
  private readonly footingTargetRing: THREE.LineSegments;
  private readonly footingPadMat: THREE.MeshStandardMaterial;

  // Dynamic retrofit divider plane.
  private readonly retrofitDivider: THREE.Group;

  // Horizon ascending rings & nodes.
  private readonly horizonNodes: THREE.Mesh[] = [];

  private width = 1;
  private height = 1;
  private isPortrait = false;
  private rafId = 0;
  private disposed = false;

  // Smoothed state values for buttery physical feel.
  private smoothScroll = 0;
  private smoothPointerX = 0;
  private smoothPointerY = 0;
  private smoothClick = 0;
  private smoothSplit = 0.22;
  private smoothB = 1.6;
  private smoothD = 1.5;

  // Dynamic DOM-synced scroll anchors for the 5 acts.
  private anchors: [number, number, number, number, number] = [0, 0.28, 0.56, 0.78, 1];

  private targetState: StageState = {
    scrollT: 0,
    clickPhase: 0,
    retrofitSplit: 0.22,
    footing: { B: 1.6, D: 1.5, ratio: 1.25, status: 'fail' },
    pointerX: 0,
    pointerY: 0,
    reducedMotion: false,
  };

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setClearColor(0x090b0f, 1);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x090b0f, 0.042);

    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 120);

    // Subtle studio lighting for physical meshes.
    const keyLight = new THREE.DirectionalLight(0xf6c978, 2.2);
    keyLight.position.set(5, 8, 6);
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x5fa3c2, 1.15);
    rimLight.position.set(-6, 3, -5);
    this.scene.add(rimLight);

    const amb = new THREE.AmbientLight(0x283244, 0.9);
    this.scene.add(amb);

    // Continuous hairline vertical plumb line through all 5 acts.
    this.buildPlumbLine();

    // 1. Unified morphing GPU particle field (Act I ring -> Act II strata -> Act III desert/lattice -> Act V constellation).
    this.particleUniforms = {
      uTime: { value: 0 },
      uScroll: { value: 0 },
      uClickPhase: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uReduced: { value: 0 },
    };
    this.buildParticleField();

    // 2. Act I: Suspended Concrete Monolith + Internal Brass Tension Fibers (y = 0).
    this.monolithUniforms = {
      uTime: { value: 0 },
      uLightDir: { value: this.lightVec.clone() },
      uOpacity: { value: 1 },
      uReduced: { value: 0 },
    };
    this.buildMonolith();
    this.monolithGroup.position.set(0, 0, 0);
    this.scene.add(this.monolithGroup);

    // 3. Act II: Real-time Footing + Subsurface Boussinesq Stress Bulb (y = -11).
    this.stressUniforms = {
      uWidthNorm: { value: 1.6 },
      uDepthNorm: { value: 1.5 },
      uRatio: { value: 1.25 },
      uState: { value: 0 },
      uTime: { value: 0 },
      uOpacity: { value: 1 },
      uReduced: { value: 0 },
    };
    const footingBuilt = this.buildFooting();
    this.footingPad = footingBuilt.pad;
    this.footingColumn = footingBuilt.column;
    this.footingTargetRing = footingBuilt.targetRing;
    this.footingPadMat = footingBuilt.padMat;
    this.footingGroup.position.set(0, -11, 0);
    this.scene.add(this.footingGroup);

    // 4. Act IV: Live Structural Retrofit Floor 2021 <-> 2026 (y = -32).
    this.retrofitDivider = this.buildRetrofitFloor();
    this.retrofitGroup.position.set(0, -32, 0);
    this.scene.add(this.retrofitGroup);

    // 5. Act V: The Next Floor - AI Reasoning Lattice Horizon (y = -43).
    this.buildHorizonLattice();
    this.horizonGroup.position.set(0, -43, 0);
    this.scene.add(this.horizonGroup);

    this.resize(window.innerWidth, window.innerHeight);
    this.startLoop();
  }

  private buildPlumbLine(): void {
    const geom = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 8, 0),
      new THREE.Vector3(0, -52, 0),
    ]);
    const mat = new THREE.LineBasicMaterial({
      color: 0xe5a94c,
      transparent: true,
      opacity: 0.24,
    });
    this.scene.add(new THREE.Line(geom, mat));

    // Small brass datum ticks every 2 meters along the vertical axis.
    const tickPts: THREE.Vector3[] = [];
    for (let y = 4; y >= -48; y -= 2) {
      const half = y % 10 === 0 ? 0.24 : 0.08;
      tickPts.push(new THREE.Vector3(-half, y, 0), new THREE.Vector3(half, y, 0));
    }
    const tickGeom = new THREE.BufferGeometry().setFromPoints(tickPts);
    const tickMat = new THREE.LineBasicMaterial({
      color: 0xede8df,
      transparent: true,
      opacity: 0.16,
    });
    this.scene.add(new THREE.LineSegments(tickGeom, tickMat));
  }

  private buildParticleField(): void {
    const rand = seeded(20261217);
    const basePos = new Float32Array(PARTICLE_COUNT * 3);
    const ringPos = new Float32Array(PARTICLE_COUNT * 3);
    const strataPos = new Float32Array(PARTICLE_COUNT * 3);
    const desertPos = new Float32Array(PARTICLE_COUNT * 3);
    const latticePos = new Float32Array(PARTICLE_COUNT * 3);
    const canopyPos = new Float32Array(PARTICLE_COUNT * 3);
    const seeds = new Float32Array(PARTICLE_COUNT);
    const sizes = new Float32Array(PARTICLE_COUNT);

    // Lattice grid dimensions for Act III (The Click): 17 x 10 x 20 = 3400 points.
    const gx = 17;
    const gy = 10;
    const gz = 20;

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const i3 = i * 3;
      seeds[i] = rand();
      sizes[i] = 0.7 + Math.pow(rand(), 2.2) * 2.2;

      // Act I: Grazing backlit optical dust ring around the monolith (echoing Saturn's ring precision).
      const theta = rand() * Math.PI * 2;
      const band =
        rand() < 0.78 ? lerp(2.15, 4.35, Math.pow(rand(), 0.72)) : lerp(4.6, 5.4, rand());
      // Cassini-like narrow architectural gap at r ~ 3.55.
      const rRing = Math.abs(band - 3.55) < 0.14 ? band + 0.22 : band;
      const tiltX = Math.cos(theta) * rRing;
      const tiltZ = Math.sin(theta) * rRing;
      const tiltY = (rand() - 0.5) * 0.14 + tiltX * 0.16 - tiltZ * 0.11;
      ringPos[i3] = tiltX;
      ringPos[i3 + 1] = tiltY;
      ringPos[i3 + 2] = tiltZ;
      basePos[i3] = tiltX;
      basePos[i3 + 1] = tiltY;
      basePos[i3 + 2] = tiltZ;

      // Act II: Subsurface soil mineral grains around y = -11.
      strataPos[i3] = (rand() - 0.5) * 9.5;
      strataPos[i3 + 1] = -11 + (rand() - 0.5) * 5.2;
      strataPos[i3 + 2] = (rand() - 0.5) * 6.5 - 0.8;

      // Act III (Before Click): Bleached dune waves around y = -21.
      const dx = (rand() - 0.5) * 11.5;
      const dz = (rand() - 0.5) * 8.0;
      const dune = Math.sin(dx * 0.62 + dz * 0.35) * 0.65 + Math.cos(dx * 0.28) * 0.32;
      desertPos[i3] = dx;
      desertPos[i3 + 1] = -21.4 + dune + (rand() - 0.5) * 0.35;
      desertPos[i3 + 2] = dz;

      // Act III (After Click): Crisp 3D geometric code lattice around y = -21.
      const ix = i % gx;
      const iy = Math.floor(i / gx) % gy;
      const iz = Math.floor(i / (gx * gy)) % gz;
      latticePos[i3] = (ix - (gx - 1) * 0.5) * 0.44;
      latticePos[i3 + 1] = -21 + (iy - (gy - 1) * 0.5) * 0.36;
      latticePos[i3 + 2] = (iz - (gz - 1) * 0.5) * 0.34 - 1.2;

      // Act V: Ascending architectural constellation of AI nodes around y = -43.
      const cAngle = rand() * Math.PI * 2;
      const cRad = 0.8 + Math.pow(rand(), 0.65) * 5.2;
      const cHeight = (rand() - 0.35) * 6.5;
      canopyPos[i3] = Math.cos(cAngle) * cRad;
      canopyPos[i3 + 1] = -43 + cHeight;
      canopyPos[i3 + 2] = Math.sin(cAngle) * cRad - 0.6;
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(basePos, 3));
    geom.setAttribute('aRingPos', new THREE.BufferAttribute(ringPos, 3));
    geom.setAttribute('aStrataPos', new THREE.BufferAttribute(strataPos, 3));
    geom.setAttribute('aDesertPos', new THREE.BufferAttribute(desertPos, 3));
    geom.setAttribute('aLatticePos', new THREE.BufferAttribute(latticePos, 3));
    geom.setAttribute('aCanopyPos', new THREE.BufferAttribute(canopyPos, 3));
    geom.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    geom.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

    const mat = new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VERT,
      fragmentShader: PARTICLE_FRAG,
      uniforms: this.particleUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const points = new THREE.Points(geom, mat);
    points.frustumCulled = false;
    this.scene.add(points);
  }

  private buildMonolith(): void {
    const monoMat = new THREE.ShaderMaterial({
      vertexShader: MONOLITH_VERT,
      fragmentShader: MONOLITH_FRAG,
      uniforms: this.monolithUniforms,
      transparent: true,
    });

    // Twin split structural monolith slabs with a narrow luminous brass fissure between them.
    const slabGeo = new THREE.BoxGeometry(0.68, 3.15, 0.72);
    const leftSlab = new THREE.Mesh(slabGeo, monoMat);
    leftSlab.position.set(-0.42, 0.08, 0);
    this.monolithGroup.add(leftSlab);

    const rightSlab = new THREE.Mesh(slabGeo, monoMat);
    rightSlab.position.set(0.42, -0.08, 0);
    this.monolithGroup.add(rightSlab);

    // Subtle brass structural tension frame around the split monolith.
    const cageGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.72, 3.45, 0.96));
    const cageMat = new THREE.LineBasicMaterial({
      color: 0xe5a94c,
      transparent: true,
      opacity: 0.34,
    });
    this.monolithGroup.add(new THREE.LineSegments(cageGeo, cageMat));

    // Luminous inner tension core visible through the fissure.
    const coreGeo = new THREE.BoxGeometry(0.035, 3.65, 0.035);
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xf4c46a });
    this.monolithGroup.add(new THREE.Mesh(coreGeo, coreMat));

    // Ultra-thin tilted optical horizon ring (crisp geometric accent framing the dust ring).
    const orbitGeo = new THREE.RingGeometry(2.68, 2.7, 128);
    const orbitMat = new THREE.MeshBasicMaterial({
      color: 0xe5a94c,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.28,
    });
    const orbitRing = new THREE.Mesh(orbitGeo, orbitMat);
    orbitRing.rotation.x = Math.PI * 0.44;
    orbitRing.rotation.y = 0.18;
    this.monolithGroup.add(orbitRing);
  }

  private buildFooting(): {
    pad: THREE.Mesh;
    column: THREE.Mesh;
    targetRing: THREE.LineSegments;
    padMat: THREE.MeshStandardMaterial;
  } {
    // Subsurface Boussinesq stress-bulb & SPT strata cross-section plane.
    // Width = 6.8 m, Height = 4.8 m, top at local y = +2.2 (ground surface 0.00 m).
    const stressGeo = new THREE.PlaneGeometry(6.8, 4.8);
    const stressMat = new THREE.ShaderMaterial({
      vertexShader: STRESS_VERT,
      fragmentShader: STRESS_FRAG,
      uniforms: this.stressUniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const stressPlane = new THREE.Mesh(stressGeo, stressMat);
    stressPlane.position.set(0, -0.2, -0.15);
    this.footingGroup.add(stressPlane);

    // Ground datum line at local y = +2.2 (representing depth = 0.00 m).
    const groundGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-3.6, 2.2, 0.02),
      new THREE.Vector3(3.6, 2.2, 0.02),
    ]);
    const groundMat = new THREE.LineBasicMaterial({
      color: 0xede8df,
      transparent: true,
      opacity: 0.42,
    });
    this.footingGroup.add(new THREE.Line(groundGeo, groundMat));

    // 3D reinforced concrete footing pad (unit 1x0.42x1 scaled dynamically by B).
    const padMat = new THREE.MeshStandardMaterial({
      color: 0x262d38,
      emissive: 0x6b1e14,
      emissiveIntensity: 0.6,
      roughness: 0.65,
      metalness: 0.25,
    });
    const pad = new THREE.Mesh(new THREE.BoxGeometry(1, 0.42, 1), padMat);
    const padEdges = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1.01, 0.43, 1.01)),
      new THREE.LineBasicMaterial({ color: 0xede8df, transparent: true, opacity: 0.55 }),
    );
    pad.add(padEdges);
    this.footingGroup.add(pad);

    // 3D central church column rising above the pad to above ground.
    const colMat = new THREE.MeshStandardMaterial({
      color: 0x3b4454,
      emissive: 0x121720,
      emissiveIntensity: 0.45,
      roughness: 0.48,
      metalness: 0.25,
    });
    const column = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1, 0.42), colMat);
    const colEdges = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(0.425, 1.002, 0.425)),
      new THREE.LineBasicMaterial({ color: 0xede8df, transparent: true, opacity: 0.28 }),
    );
    column.add(colEdges);
    this.footingGroup.add(column);

    // Sweet spot ghost outline (B = 1.16 m, D = 2.74 m) to guide the visitor subtly.
    const targetRing = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1.16, 0.42, 1.16)),
      new THREE.LineBasicMaterial({
        color: 0xe5a94c,
        transparent: true,
        opacity: 0.5,
      }),
    );
    // Depth D maps to local y = 2.2 - D + 0.21 (center of 0.42m tall pad).
    targetRing.position.set(0, 2.2 - 2.74 + 0.21, 0);
    this.footingGroup.add(targetRing);

    return { pad, column, targetRing, padMat };
  }

  private makeRetrofitMat(
    side: -1 | 1,
    colorHex: number,
    rimHex: number,
    opacity = 1,
  ): THREE.ShaderMaterial {
    const mat = new THREE.ShaderMaterial({
      vertexShader: RETROFIT_VERT,
      fragmentShader: RETROFIT_FRAG,
      uniforms: {
        uSplitX: { value: -1.8 },
        uSide: { value: side },
        uColor: { value: new THREE.Color(colorHex) },
        uRimColor: { value: new THREE.Color(rimHex) },
        uOpacity: { value: opacity },
      },
      transparent: opacity < 1,
    });
    this.retrofitMaterials.push(mat);
    return mat;
  }

  private buildRetrofitFloor(): THREE.Group {
    // Architectural structural bay spanning world X in [-3.4, +3.4].
    const slabMat = new THREE.MeshStandardMaterial({
      color: 0x181d25,
      roughness: 0.72,
      metalness: 0.2,
    });
    const floorSlab = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.26, 2.6), slabMat);
    floorSlab.position.set(0, -1.35, 0);
    this.retrofitGroup.add(floorSlab);

    const ceilingSlab = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.26, 2.6), slabMat);
    ceilingSlab.position.set(0, 1.55, 0);
    this.retrofitGroup.add(ceilingSlab);

    // === 2021 SIDE (uSide = +1.0, right of sweeping plane): 4 mismatched columns, heavy load blocks, tangled merge curves ===
    const matOldRed = this.makeRetrofitMat(1, 0x452624, 0xd94f38);
    const matOldCold = this.makeRetrofitMat(1, 0x263442, 0x5fa3c2);
    const matOldSlate = this.makeRetrofitMat(1, 0x2a2f36, 0x8e99a6);

    // Four incompatible structural column types (representing 4 competing UI button systems).
    const col1 = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 2.68, 12), matOldCold);
    col1.position.set(-2.45, 0.1, 0.1);
    col1.rotation.z = 0.05;
    this.retrofitGroup.add(col1);

    const col2 = new THREE.Mesh(new THREE.BoxGeometry(0.54, 2.68, 0.54), matOldRed);
    col2.position.set(-0.85, 0.1, -0.15);
    col2.rotation.z = -0.04;
    this.retrofitGroup.add(col2);

    const col3 = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.22, 2.68, 6), matOldSlate);
    col3.position.set(0.85, 0.1, 0.18);
    col3.rotation.z = 0.06;
    this.retrofitGroup.add(col3);

    const col4 = new THREE.Mesh(new THREE.BoxGeometry(0.36, 2.68, 0.62), matOldCold);
    col4.position.set(2.45, 0.1, -0.08);
    col4.rotation.z = -0.05;
    this.retrofitGroup.add(col4);

    // Heavy stacked legacy bundle load (1.22 MB) weighing down the floor.
    const debrisCoords: readonly [number, number, number, number, number][] = [
      [-2.0, -0.82, 0.35, 0.62, 0.55],
      [-1.35, -0.65, -0.3, 0.78, 0.85],
      [-0.25, -0.78, 0.25, 0.88, 0.62],
      [0.45, -0.58, -0.25, 0.7, 1.0],
      [1.45, -0.75, 0.2, 0.82, 0.72],
      [2.1, -0.85, -0.2, 0.56, 0.5],
    ];
    for (const [x, y, z, w, h] of debrisCoords) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.58), matOldSlate);
      box.position.set(x, y, z);
      box.rotation.y = x * 0.28;
      this.retrofitGroup.add(box);
    }

    // Tangled overhead git merge splines (4,627 merge commits).
    for (let s = 0; s < 5; s++) {
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 14; k++) {
        const u = k / 14;
        const x = lerp(-3.4, 3.4, u);
        const y = 0.96 + Math.sin(u * 12 + s * 1.4) * 0.26 + Math.cos(u * 7 - s) * 0.14;
        const z = Math.cos(u * 9 + s * 1.8) * 0.52;
        pts.push(new THREE.Vector3(x, y, z));
      }
      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.028, 6, false),
        s % 2 === 0 ? matOldRed : matOldCold,
      );
      this.retrofitGroup.add(tube);
    }

    // === 2026 SIDE (uSide = -1.0, revealed left-to-right as plane sweeps): 1 unified slender column system, straight golden beam, airy truss, test safety grid ===
    const matNewBody = this.makeRetrofitMat(-1, 0x262e39, 0xe5a94c);
    const matNewGold = this.makeRetrofitMat(-1, 0xd89d42, 0xfff0cc);
    const matNewCyan = this.makeRetrofitMat(-1, 0x457d99, 0x9cd3ec, 0.88);

    // Four identical, precision-aligned slender columns (1 unified UI architecture).
    for (const x of [-2.45, -0.85, 0.85, 2.45]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 2.66, 24), matNewBody);
      col.position.set(x, 0.1, 0);
      this.retrofitGroup.add(col);

      // Precision brass collar at top and base.
      const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.16, 0.12, 24), matNewGold);
      capTop.position.set(x, 1.36, 0);
      this.retrofitGroup.add(capTop);

      const capBot = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.21, 0.12, 24), matNewGold);
      capBot.position.set(x, -1.16, 0);
      this.retrofitGroup.add(capBot);
    }

    // Razor-straight linear git commit rail along the upper bay (zero merge commits).
    const straightRail = new THREE.Mesh(new THREE.BoxGeometry(6.9, 0.065, 0.065), matNewGold);
    straightRail.position.set(0, 1.05, 0);
    this.retrofitGroup.add(straightRail);

    // Lightweight suspended tension truss (81 kB initial bundle, 93% smaller).
    const lightBeam = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.04, 0.42), matNewCyan);
    lightBeam.position.set(0, 0.35, 0);
    this.retrofitGroup.add(lightBeam);

    // Illuminated 2,960-test structural safety grid neatly supporting the floor slab.
    for (let gx = -3.0; gx <= 3.01; gx += 0.6) {
      const prop = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.34, 1.8), matNewGold);
      prop.position.set(gx, -1.02, 0);
      this.retrofitGroup.add(prop);
    }

    // === Draggable translucent brass-framed Retrofit Plane ===
    const divider = new THREE.Group();
    const glassMat = new THREE.MeshBasicMaterial({
      color: 0xe5a94c,
      transparent: true,
      opacity: 0.11,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(2.85, 3.45), glassMat);
    glass.rotation.y = Math.PI * 0.5;
    divider.add(glass);

    const frameGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(0.02, 3.48, 2.88));
    const frameMat = new THREE.LineBasicMaterial({
      color: 0xf6c978,
      transparent: true,
      opacity: 0.92,
    });
    divider.add(new THREE.LineSegments(frameGeo, frameMat));

    this.retrofitGroup.add(divider);
    return divider;
  }

  private buildHorizonLattice(): void {
    // Ascending open structural framework of AI reasoning nodes rising from the disciplined base.
    const nodeGeo = new THREE.OctahedronGeometry(0.16, 0);
    const nodeMat = new THREE.MeshStandardMaterial({
      color: 0x202836,
      emissive: 0xe5a94c,
      emissiveIntensity: 0.42,
      roughness: 0.35,
      metalness: 0.65,
    });

    const nodePositions: readonly [number, number, number][] = [
      [0, 1.8, 0],
      [-1.5, 0.85, 0.5],
      [1.5, 0.85, -0.45],
      [-0.75, -0.35, -1.1],
      [0.95, -0.25, 1.05],
      [-2.15, -0.9, -0.6],
      [2.15, -0.9, 0.55],
      [0, -1.5, 0],
    ];

    const linePts: THREE.Vector3[] = [];
    const vecs = nodePositions.map(([x, y, z]) => new THREE.Vector3(x, y, z));

    for (const v of vecs) {
      const m = new THREE.Mesh(nodeGeo, nodeMat);
      m.position.copy(v);
      this.horizonGroup.add(m);
      this.horizonNodes.push(m);
    }

    // Connect architectural lattice edges between nearby nodes.
    for (let i = 0; i < vecs.length; i++) {
      for (let j = i + 1; j < vecs.length; j++) {
        const a = vecs[i];
        const b = vecs[j];
        if (a && b && a.distanceTo(b) < 2.95) {
          linePts.push(a, b);
        }
      }
    }
    const edgeGeom = new THREE.BufferGeometry().setFromPoints(linePts);
    const edgeMat = new THREE.LineBasicMaterial({
      color: 0xe5a94c,
      transparent: true,
      opacity: 0.36,
    });
    this.horizonGroup.add(new THREE.LineSegments(edgeGeom, edgeMat));

    // Halo horizon ring framing the arrival.
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(2.85, 2.88, 128),
      new THREE.MeshBasicMaterial({
        color: 0x5fa3c2,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.25,
      }),
    );
    halo.rotation.x = Math.PI * 0.46;
    this.horizonGroup.add(halo);
  }

  setAnchors(anchors: readonly number[]): void {
    if (anchors.length >= 5) {
      this.anchors = [
        anchors[0] ?? 0,
        anchors[1] ?? 0.28,
        anchors[2] ?? 0.56,
        anchors[3] ?? 0.78,
        anchors[4] ?? 1,
      ];
    }
  }

  setState(next: Partial<StageState>): void {
    this.targetState = {
      ...this.targetState,
      ...next,
      footing: next.footing ? { ...next.footing } : this.targetState.footing,
    };
  }

  resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.isPortrait = this.height > this.width;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(this.width, this.height, false);
    this.camera.aspect = this.width / this.height;
    this.camera.fov = this.isPortrait ? 52 : 42;
    this.camera.updateProjectionMatrix();

    if (this.particleUniforms['uPixelRatio']) {
      this.particleUniforms['uPixelRatio'].value = dpr;
    }
  }

  private startLoop(): void {
    const tick = (): void => {
      if (this.disposed) return;
      this.rafId = requestAnimationFrame(tick);
      if (document.hidden) return;
      this.renderFrame();
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private renderFrame(): void {
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;
    const reduced = this.targetState.reducedMotion;
    const damp = reduced ? 1 : 1 - Math.exp(-dt * 7.5);

    this.smoothScroll = lerp(this.smoothScroll, this.targetState.scrollT, damp);
    this.smoothPointerX = lerp(this.smoothPointerX, this.targetState.pointerX, damp);
    this.smoothPointerY = lerp(this.smoothPointerY, this.targetState.pointerY, damp);
    this.smoothClick = lerp(this.smoothClick, this.targetState.clickPhase, damp);
    this.smoothSplit = lerp(
      this.smoothSplit,
      this.targetState.retrofitSplit,
      reduced ? 1 : 1 - Math.exp(-dt * 12),
    );
    this.smoothB = lerp(
      this.smoothB,
      this.targetState.footing.B,
      reduced ? 1 : 1 - Math.exp(-dt * 10),
    );
    this.smoothD = lerp(
      this.smoothD,
      this.targetState.footing.D,
      reduced ? 1 : 1 - Math.exp(-dt * 10),
    );

    const t = this.smoothScroll;
    const motion = reduced ? 0 : 1;

    // === Continuous Camera Choreography synced to exact DOM section anchors ===
    const [a0, a1, a2, a3, a4] = this.anchors;
    const yAct1 = 0.0;
    // On portrait mobile, look slightly lower so the footing & stress bulb sit cleanly in the upper-middle window above the controls card.
    const yAct2 = this.isPortrait ? -12.1 : -11.0;
    const yAct3 = -21.0;
    const yAct4 = this.isPortrait ? -32.65 : -32.0;
    const yAct5 = -43.0;

    let focusY: number;
    let camZ: number;
    let camX: number;
    let camYOffset: number;

    if (t < a1) {
      const u = smoothstep(a0, Math.max(a0 + 0.01, a1), t);
      focusY = lerp(yAct1, yAct2, u);
      camZ = lerp(this.isPortrait ? 8.8 : 6.8, this.isPortrait ? 9.4 : 6.6, u);
      camX = lerp(this.isPortrait ? 0 : 0.7, this.isPortrait ? 0 : -0.45, u);
      camYOffset = lerp(0.35, this.isPortrait ? 0.5 : 0.2, u);
    } else if (t < a2) {
      const u = smoothstep(a1, Math.max(a1 + 0.01, a2), t);
      focusY = lerp(yAct2, yAct3, u);
      camZ = lerp(this.isPortrait ? 9.4 : 6.6, this.isPortrait ? 8.4 : 6.6, u);
      camX = lerp(this.isPortrait ? 0 : -0.45, 0, u);
      camYOffset = lerp(this.isPortrait ? 0.5 : 0.2, 0.35, u);
    } else if (t < a3) {
      const u = smoothstep(a2, Math.max(a2 + 0.01, a3), t);
      focusY = lerp(yAct3, yAct4, u);
      camZ = lerp(this.isPortrait ? 8.4 : 6.6, this.isPortrait ? 11.4 : 8.1, u);
      camX = 0;
      camYOffset = lerp(0.35, this.isPortrait ? 0.55 : 0.3, u);
    } else {
      const u = smoothstep(a3, Math.max(a3 + 0.01, a4), t);
      focusY = lerp(yAct4, yAct5, u);
      camZ = lerp(this.isPortrait ? 11.4 : 8.1, this.isPortrait ? 9.0 : 6.8, u);
      camX = 0;
      camYOffset = lerp(this.isPortrait ? 0.55 : 0.3, -0.25, u);
    }

    const px = this.smoothPointerX * (this.isPortrait ? 0.35 : 0.65) * motion;
    const py = this.smoothPointerY * (this.isPortrait ? 0.25 : 0.42) * motion;

    this.camPos.set(camX + px, focusY + camYOffset + py, camZ);
    this.camTarget.set(camX * 0.25, focusY, 0);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget);

    // === Update Unified Particle Uniforms ===
    setUniform(this.particleUniforms, 'uTime', elapsed);
    setUniform(this.particleUniforms, 'uScroll', t);
    setUniform(this.particleUniforms, 'uClickPhase', this.smoothClick);
    setUniform(this.particleUniforms, 'uReduced', reduced ? 1 : 0);
    const pVec = this.particleUniforms['uPointer']?.value as THREE.Vector2 | undefined;
    pVec?.set(this.smoothPointerX, this.smoothPointerY);

    // === Update Act I Monolith ===
    setUniform(this.monolithUniforms, 'uTime', elapsed);
    setUniform(this.monolithUniforms, 'uReduced', reduced ? 1 : 0);
    this.lightVec
      .set(0.65 + this.smoothPointerX * 0.6, 0.42 + this.smoothPointerY * 0.45, 0.62)
      .normalize();
    const lVec = this.monolithUniforms['uLightDir']?.value as THREE.Vector3 | undefined;
    lVec?.copy(this.lightVec);
    this.monolithGroup.rotation.y = elapsed * 0.11 * motion + this.smoothPointerX * 0.22;
    this.monolithGroup.rotation.x = this.smoothPointerY * 0.08;

    // === Update Act II Footing & Live Boussinesq Stress Shader ===
    const f = this.targetState.footing;
    const stateNum = f.status === 'fail' ? 0 : f.status === 'over' ? 1 : 2;
    setUniform(this.stressUniforms, 'uWidthNorm', this.smoothB);
    setUniform(this.stressUniforms, 'uDepthNorm', this.smoothD);
    setUniform(this.stressUniforms, 'uRatio', f.ratio);
    setUniform(this.stressUniforms, 'uState', stateNum);
    setUniform(this.stressUniforms, 'uTime', elapsed);
    setUniform(this.stressUniforms, 'uReduced', reduced ? 1 : 0);

    // Scale 3D concrete footing pad and column to exact real engineering dimensions.
    const padY = 2.2 - this.smoothD + 0.21;
    this.footingPad.scale.set(this.smoothB, 1, this.smoothB);
    this.footingPad.position.set(0, padY, 0);

    const colTop = 2.75;
    const colHeight = Math.max(0.4, colTop - (padY + 0.21));
    this.footingColumn.scale.set(1, colHeight, 1);
    this.footingColumn.position.set(0, padY + 0.21 + colHeight * 0.5, 0);

    if (f.status === 'fail') {
      this.footingPadMat.emissive.setHex(0x8c2315);
      this.footingPadMat.emissiveIntensity = 0.72 + Math.sin(elapsed * 5.0 * motion) * 0.16;
    } else if (f.status === 'over') {
      this.footingPadMat.emissive.setHex(0x1e4c66);
      this.footingPadMat.emissiveIntensity = 0.42;
    } else {
      this.footingPadMat.emissive.setHex(0x8e621c);
      this.footingPadMat.emissiveIntensity = 0.65;
    }

    this.footingTargetRing.visible = f.status !== 'ok';

    // === Update Act IV Live Retrofit Plane ===
    // Calibrated so the 3D cutting plane tracks the DOM <|> brass handle pixel-for-pixel.
    const halfSpan = this.isPortrait ? 2.55 : 3.2;
    const splitX = lerp(-halfSpan, halfSpan, this.smoothSplit);
    for (const m of this.retrofitMaterials) {
      setUniform(m.uniforms, 'uSplitX', splitX);
    }
    this.retrofitDivider.position.set(splitX, 0.1, 0);

    // === Update Act V AI Lattice ===
    this.horizonGroup.rotation.y = elapsed * 0.12 * motion + this.smoothPointerX * 0.18;
    for (let i = 0; i < this.horizonNodes.length; i++) {
      const node = this.horizonNodes[i];
      if (!node) continue;
      node.rotation.y = elapsed * 0.5 * motion + i;
      node.rotation.x = elapsed * 0.3 * motion;
    }

    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.renderer.dispose();
  }
}
