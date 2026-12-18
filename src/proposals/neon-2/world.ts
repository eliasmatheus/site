/**
 * Continuous 3D world along Elias's reinvention spline:
 * 01 Coastal Edge (dark petrol night, real J2000 stars, craggy basalt promontory, ocean shimmer, mist)
 * 02 Load and Silence (monumental tapered architectural vaults with recessed amber load-path veins)
 * 02->03 The 2020 Fracture (splitting dark monolith + floating Python syntax-error-to-light hologram)
 * 03 Into the Light (380 GPU-instanced prisms morphing from legacy chaos to crystal lattice)
 * 04 Reinvention, Again (backlit golden-ivory planetary ring shader on a radiant azure-gold horizon)
 *
 * Connected end-to-end by a single luminous Lightline and inspectable via a real-time
 * spherical GLSL Inside/Outside (Guts View) shader wave.
 */
import * as THREE from 'three';

export interface WorldMood {
  bloomStrength: number;
  bloomThreshold: number;
  exposure: number;
}

export interface FlightWorld {
  readonly scene: THREE.Scene;
  readonly spline: THREE.CatmullRomCurve3;
  readonly starsReady: Promise<void>;
  sampleCamera(
    t: number,
    aspect: number,
    pointer: THREE.Vector2,
    outPos: THREE.Vector3,
    outLook: THREE.Vector3,
  ): void;
  sampleAstronaut(t: number, outPos: THREE.Vector3, outTangent: THREE.Vector3): { bank: number };
  update(params: {
    t: number;
    time: number;
    velocity: number;
    guts: number;
    gutsRadius: number;
    gutsOrigin: THREE.Vector3;
    reduced: boolean;
  }): WorldMood;
  dispose(): void;
}

interface GutsUniforms {
  uGuts: { value: number };
  uGutsRadius: { value: number };
  uGutsOrigin: { value: THREE.Vector3 };
  uTime: { value: number };
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const smoothstep = (a: number, b: number, x: number): number => {
  const k = clamp01((x - a) / (b - a));
  return k * k * (3 - 2 * k);
};
const mixNum = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Injects a real-time spherical blueprint / structural-guts GLSL wave into any PBR material. */
function attachGutsShader(mat: THREE.MeshStandardMaterial, guts: GutsUniforms): void {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer) => {
    prev.call(mat, shader, renderer);
    shader.uniforms['uGuts'] = guts.uGuts;
    shader.uniforms['uGutsRadius'] = guts.uGutsRadius;
    shader.uniforms['uGutsOrigin'] = guts.uGutsOrigin;
    shader.uniforms['uGutsTime'] = guts.uTime;

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGutsWorld;')
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 gutsWp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          gutsWp = instanceMatrix * gutsWp;
        #endif
        vGutsWorld = (modelMatrix * gutsWp).xyz;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uGuts;
        uniform float uGutsRadius;
        uniform vec3 uGutsOrigin;
        uniform float uGutsTime;
        varying vec3 vGutsWorld;`,
      )
      .replace(
        '#include <dithering_fragment>',
        `if (uGuts > 0.002) {
          float dist = length(vGutsWorld - uGutsOrigin);
          float inside = 1.0 - smoothstep(uGutsRadius - 2.8, uGutsRadius, dist);
          float wave = exp(-pow((dist - uGutsRadius) / 1.4, 2.0));

          // Crisp engineering blueprint grid & live structural contour lines.
          vec3 fw1 = max(fwidth(vGutsWorld * 0.9), vec3(0.001));
          vec3 gridCoord = abs(fract(vGutsWorld * 0.9 - 0.5) - 0.5) / fw1;
          float fineGrid = clamp(1.0 - min(min(gridCoord.x, gridCoord.y), gridCoord.z), 0.0, 1.0);

          vec3 fw2 = max(fwidth(vGutsWorld * 0.225), vec3(0.001));
          vec3 macroCoord = abs(fract(vGutsWorld * 0.225 - 0.5) - 0.5) / fw2;
          float macroLine = clamp(1.0 - min(min(macroCoord.x, macroCoord.y), macroCoord.z), 0.0, 1.0);

          float flow = 0.5 + 0.5 * sin(vGutsWorld.z * 0.5 + vGutsWorld.y * 0.7 - uGutsTime * 3.0);
          vec3 bpBase = gl_FragColor.rgb * 0.22 + vec3(0.015, 0.06, 0.11);
          vec3 bpInk = mix(vec3(0.18, 0.86, 1.0), vec3(1.0, 0.76, 0.34), flow * 0.42);
          vec3 gutsCol = bpBase + bpInk * (fineGrid * 0.38 + macroLine * 0.95);

          gl_FragColor.rgb = mix(gl_FragColor.rgb, gutsCol, inside * uGuts * 0.92);
          gl_FragColor.rgb += vec3(0.35, 0.92, 1.0) * wave * uGuts * 1.1;
        }
        #include <dithering_fragment>`,
      );
  };
  mat.needsUpdate = true;
}

/** Procedural PMREM environment so the astronaut's gold visor reflects rich sky & amber accents. */
function buildEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#040c16');

  const panel = (
    color: string,
    pos: [number, number, number],
    scale: [number, number, number],
  ): void => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }),
    );
    m.position.set(...pos);
    m.scale.set(...scale);
    m.lookAt(0, 0, 0);
    envScene.add(m);
  };

  panel('#e09850', [12, 4, -16], [12, 7, 1]);
  panel('#38a8d8', [-14, 10, -10], [14, 9, 1]);
  panel('#c8d8e8', [0, 14, 10], [10, 5, 1]);
  panel('#091624', [0, -12, 0], [28, 28, 1]);

  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return rt.texture;
}

/** Crisp emissive canvas texture for the 2020 Python turning point floating inside the monolith rift. */
function createCodePlane(): {
  mesh: THREE.Mesh;
  update(fixRatio: number, opacity: number, time: number): void;
  dispose(): void;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  let lastState = -1;

  const draw = (fixed: boolean): void => {
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = fixed ? 'rgba(5, 20, 34, 0.84)' : 'rgba(14, 10, 14, 0.86)';
    ctx.strokeStyle = fixed ? 'rgba(92, 232, 255, 0.78)' : 'rgba(240, 128, 86, 0.65)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(24, 30, canvas.width - 48, canvas.height - 60, 18);
    ctx.fill();
    ctx.stroke();

    ctx.font = '500 24px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = fixed ? 'rgba(128, 238, 255, 0.9)' : 'rgba(255, 142, 108, 0.88)';
    ctx.fillText(
      fixed ? '2020  /  hello.py  /  exit 0' : '2020  /  hello.py  /  SyntaxError',
      68,
      94,
    );

    ctx.font = '600 54px ui-monospace, SFMono-Regular, Menlo, monospace';
    if (!fixed) {
      ctx.fillStyle = '#f2ede6';
      ctx.fillText("print 'Olá, Mundo!'", 68, 178);
      ctx.font = '400 24px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = 'rgba(255, 134, 98, 0.92)';
      ctx.fillText('Missing parentheses in call to print', 68, 234);
    } else {
      ctx.fillStyle = '#fff3d4';
      ctx.fillText('print(', 68, 178);
      ctx.fillStyle = '#62ebff';
      ctx.fillText('"Olá, Mundo!"', 264, 178);
      ctx.fillStyle = '#fff3d4';
      ctx.fillText(')', 696, 178);

      ctx.font = '500 25px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = '#ffd27d';
      ctx.fillText('> Olá, Mundo!   // gravity released', 68, 236);
    }
    tex.needsUpdate = true;
  };

  draw(false);

  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 2.25), mat);
  mesh.position.set(0.2, -5.8, -108.5);

  return {
    mesh,
    update(fixRatio: number, opacity: number, time: number) {
      const state = fixRatio > 0.4 ? 1 : 0;
      if (state !== lastState) {
        lastState = state;
        draw(state === 1);
      }
      mat.opacity = opacity;
      mesh.visible = opacity > 0.01;
      mesh.position.y = -5.75 + Math.sin(time * 1.6) * 0.1;
    },
    dispose() {
      mesh.geometry.dispose();
      mat.dispose();
      tex.dispose();
    },
  };
}

/** Loads the real Yale Bright Star Catalogue (public/data/bright-stars.bin) into a crisp starfield. */
function createRealStarfield(): { group: THREE.Group; ready: Promise<void>; dispose(): void } {
  const group = new THREE.Group();
  let points: THREE.Points | null = null;

  const starMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
    },
    vertexShader: `
      attribute float aSize;
      attribute vec3 aColor;
      uniform float uPixelRatio;
      varying vec3 vColor;
      void main() {
        vColor = aColor;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(aSize * uPixelRatio, 1.2, 5.2);
      }
    `,
    fragmentShader: `
      precision highp float;
      varying vec3 vColor;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        if (d > 1.0) discard;
        float core = exp(-d * d * 4.8);
        gl_FragColor = vec4(vColor * core, core);
      }
    `,
  });

  const bvToRgb = (bv: number): [number, number, number] => {
    const t = clamp01((bv + 0.3) / 1.9);
    const r = mixNum(0.74, 1.0, smoothstep(0.15, 0.7, t));
    const g = mixNum(0.84, 0.8, Math.abs(t - 0.42) * 1.4);
    const b = mixNum(1.0, 0.62, smoothstep(0.35, 0.95, t));
    return [r, g, b];
  };

  const buildFallback = (): void => {
    const count = 2000;
    const pos = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const cols = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const u = Math.random() * 2 - 1;
      const th = Math.random() * Math.PI * 2;
      const rad = 420;
      const s = Math.sqrt(1 - u * u);
      pos[i * 3] = rad * s * Math.cos(th);
      pos[i * 3 + 1] = rad * u;
      pos[i * 3 + 2] = rad * s * Math.sin(th);
      sizes[i] = 1.2 + Math.pow(Math.random(), 3.6) * 3.4;
      const [r, g, b] = bvToRgb(Math.random() * 1.4 - 0.2);
      cols[i * 3] = r;
      cols[i * 3 + 1] = g;
      cols[i * 3 + 2] = b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aColor', new THREE.BufferAttribute(cols, 3));
    points = new THREE.Points(geo, starMat);
    points.frustumCulled = false;
    group.add(points);
  };

  const ready = fetch('/data/bright-stars.bin')
    .then((res) => {
      if (!res.ok) throw new Error('star fetch failed');
      return res.arrayBuffer();
    })
    .then((buf) => {
      const f = new Float32Array(buf);
      const count = Math.floor(f.length / 5);
      if (count < 100) throw new Error('empty star catalog');
      const pos = new Float32Array(count * 3);
      const sizes = new Float32Array(count);
      const cols = new Float32Array(count * 3);
      const radius = 430;
      for (let i = 0; i < count; i++) {
        const x = f[i * 5] ?? 0;
        const y = f[i * 5 + 1] ?? 0;
        const z = f[i * 5 + 2] ?? 0;
        const mag = f[i * 5 + 3] ?? 5;
        const bv = f[i * 5 + 4] ?? 0.4;
        pos[i * 3] = x * radius;
        pos[i * 3 + 1] = z * radius;
        pos[i * 3 + 2] = -y * radius;
        const bright = Math.pow(2.512, 2.0 - mag);
        sizes[i] = Math.min(4.8, 1.15 + bright * 1.5);
        const [r, g, b] = bvToRgb(bv);
        const lum = Math.min(1.0, 0.42 + bright * 0.72);
        cols[i * 3] = r * lum;
        cols[i * 3 + 1] = g * lum;
        cols[i * 3 + 2] = b * lum;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
      geo.setAttribute('aColor', new THREE.BufferAttribute(cols, 3));
      points = new THREE.Points(geo, starMat);
      points.frustumCulled = false;
      group.add(points);
    })
    .catch(() => {
      buildFallback();
    });

  return {
    group,
    ready,
    dispose() {
      points?.geometry.dispose();
      starMat.dispose();
    },
  };
}

export function createFlightWorld(renderer: THREE.WebGLRenderer, mobile: boolean): FlightWorld {
  const scene = new THREE.Scene();
  const fog = new THREE.FogExp2('#030d17', 0.0175);
  scene.fog = fog;
  const envTex = buildEnvironment(renderer);
  scene.environment = envTex;
  scene.environmentIntensity = 0.72;

  const gutsUniforms: GutsUniforms = {
    uGuts: { value: 0 },
    uGutsRadius: { value: 0 },
    uGutsOrigin: { value: new THREE.Vector3() },
    uTime: { value: 0 },
  };

  // Continuous 3D flight spline across all 4 stages.
  // Dips gracefully off the coastal cliff into the deep canyon so Stage 02 arches stay hidden
  // below the dark coastal horizon at t = 0, then climbs after the 2020 fracture into bright space.
  const spline = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(0.0, 0.0, 0.0),
      new THREE.Vector3(0.2, -0.8, -18),
      new THREE.Vector3(-1.2, -4.8, -44),
      new THREE.Vector3(-1.8, -6.5, -70),
      new THREE.Vector3(0.4, -7.2, -96),
      new THREE.Vector3(0.0, -6.8, -116), // Monolith crack
      new THREE.Vector3(2.4, -3.2, -140),
      new THREE.Vector3(-2.6, 2.0, -168),
      new THREE.Vector3(2.0, 5.8, -196),
      new THREE.Vector3(0.25, 8.2, -220),
      new THREE.Vector3(0.0, 8.6, -240), // Final luminous orbital horizon
    ],
    false,
    'catmullrom',
    0.5,
  );

  // ---------- 1. Dynamic Atmospheric Sky Dome + Real Starfield ----------
  const skyUniforms = {
    uZenith: { value: new THREE.Color('#020810') },
    uHorizon: { value: new THREE.Color('#071a29') },
    uGlow: { value: new THREE.Color('#d88c42') },
    uGlowStrength: { value: 0.14 },
  };
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(480, 32, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: skyUniforms,
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        precision highp float;
        uniform vec3 uZenith, uHorizon, uGlow;
        uniform float uGlowStrength;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
          vec3 col = mix(uHorizon * 0.45, uHorizon, smoothstep(0.36, 0.52, h));
          col = mix(col, uZenith, smoothstep(0.5, 0.86, h));
          // Tight horizon scatter down -Z so sky never washes out into white.
          float fwd = max(dot(normalize(vec3(d.x, d.y * 0.6, d.z)), vec3(0.05, 0.04, -1.0)), 0.0);
          float band = exp(-abs(d.y - 0.02) * 9.5);
          col += uGlow * (pow(fwd, 9.0) * 0.45 + band * pow(fwd, 3.0) * 0.32) * uGlowStrength;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );
  skyDome.frustumCulled = false;
  scene.add(skyDome);

  const stars = createRealStarfield();
  scene.add(stars.group);

  // ---------- 2. Lighting Rig (evolves from dark coastal night to crisp luminous horizon) ----------
  const hemiLight = new THREE.HemisphereLight('#46709e', '#0d1118', 0.55);
  const keyLight = new THREE.DirectionalLight('#ffaa60', 2.4);
  keyLight.position.set(16, 12, 8);
  const fillLight = new THREE.DirectionalLight('#4a9ad0', 0.85);
  fillLight.position.set(-14, 8, -10);
  const rimLight = new THREE.DirectionalLight('#ffd498', 2.0);
  rimLight.position.set(4, 9, -24);
  const crackLight = new THREE.PointLight('#5ce8ff', 0, 72, 1.5);
  crackLight.position.set(0, -5.5, -116);
  const heroLight = new THREE.PointLight('#ffbe78', 1.8, 18, 1.6);
  scene.add(hemiLight, keyLight, fillLight, rimLight, crackLight, heroLight);

  // ---------- 3. The Guiding Lightline (Sleek optical filament: Load Path -> Signal Beam) ----------
  const lineGeo = new THREE.TubeGeometry(spline, 380, 0.032, 8, false);
  const lineHaloGeo = new THREE.TubeGeometry(spline, 260, 0.14, 8, false);
  const lineUniforms = {
    uTime: { value: 0 },
    uProgress: { value: 0 },
    uGuts: gutsUniforms.uGuts,
  };
  const lineMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: lineUniforms,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform float uTime, uProgress, uGuts;
      varying vec2 vUv;
      void main() {
        float s = vUv.x;
        float tech = smoothstep(0.45, 0.56, s);
        vec3 darkCol = vec3(0.95, 0.54, 0.22);
        vec3 techCol = mix(vec3(1.0, 0.82, 0.44), vec3(0.28, 0.9, 1.0), 0.5 + 0.35 * sin(s * 24.0 - uTime * 2.4));
        vec3 col = mix(darkCol, techCol, tech);
        if (uGuts > 0.01) {
          col = mix(col, vec3(0.32, 0.96, 1.0), uGuts * 0.55);
        }
        float packet = pow(0.5 + 0.5 * sin(s * 64.0 - uTime * 4.5), 7.0);
        float nearHead = exp(-pow((s - (uProgress + 0.035)) / 0.07, 2.0));
        float endFade = smoothstep(0.99, 0.9, s);
        float intensity = (mix(1.05, 1.75, tech) + packet * 0.85 + nearHead * 0.75) * endFade;
        gl_FragColor = vec4(col * intensity, 0.95 * endFade);
      }
    `,
  });
  const lineHaloMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: lineUniforms,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform float uTime, uProgress;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        float s = vUv.x;
        float tech = smoothstep(0.45, 0.56, s);
        float rim = pow(max(abs(dot(vNormal, vView)), 0.0), 2.0);
        vec3 col = mix(vec3(0.92, 0.5, 0.18), vec3(0.3, 0.86, 1.0), tech);
        float endFade = smoothstep(0.99, 0.9, s);
        float a = rim * mix(0.11, 0.24, tech) * endFade;
        gl_FragColor = vec4(col * a * 1.4, a);
      }
    `,
  });
  const lightLine = new THREE.Mesh(lineGeo, lineMat);
  const lightLineHalo = new THREE.Mesh(lineHaloGeo, lineHaloMat);
  scene.add(lightLine, lightLineHalo);

  // ---------- 4. Stage 01: The Coastal Edge (sculpted basalt ledge + silhouettes + dark sea) ----------
  const cliffGeo = new THREE.CylinderGeometry(5.2, 8.2, 4.2, 64, 10);
  const cPos = cliffGeo.attributes['position'] as THREE.BufferAttribute;
  for (let i = 0; i < cPos.count; i++) {
    const x = cPos.getX(i);
    const y = cPos.getY(i);
    const z = cPos.getZ(i);
    const ang = Math.atan2(z, x);
    const r = Math.hypot(x, z);
    const topMask = smoothstep(1.3, 2.1, y);
    const crag =
      Math.sin(ang * 5.0 + y * 1.3) * 0.52 +
      Math.cos(ang * 11.0 - y * 2.1) * 0.26 +
      Math.sin(x * 1.6 + z * 1.4) * 0.2;
    const flatTop = topMask * (Math.sin(x * 1.1) * Math.cos(z * 0.9) * 0.05);
    if (r > 0.4) {
      const scale = 1 + (crag * (1 - topMask * 0.65)) / Math.max(r, 1);
      cPos.setX(i, x * scale);
      cPos.setZ(i, z * scale);
    }
    cPos.setY(i, y + flatTop);
  }
  cliffGeo.computeVertexNormals();
  const basaltMat = new THREE.MeshStandardMaterial({
    color: '#060e16',
    roughness: 0.88,
    metalness: 0.12,
  });
  attachGutsShader(basaltMat, gutsUniforms);
  const cliff = new THREE.Mesh(cliffGeo, basaltMat);
  cliff.position.set(-0.7, -2.12, -2.9);
  cliff.receiveShadow = true;
  scene.add(cliff);

  // Distant dark coastal headland silhouettes framing the opening horizon on left & right.
  const coastRockDisposables: THREE.BufferGeometry[] = [];
  const addOutcrop = (
    pos: [number, number, number],
    scale: [number, number, number],
    rotY: number,
  ): void => {
    const g = new THREE.DodecahedronGeometry(1, 1);
    coastRockDisposables.push(g);
    const m = new THREE.Mesh(g, basaltMat);
    m.position.set(...pos);
    m.scale.set(...scale);
    m.rotation.set(0.15, rotY, 0.08);
    scene.add(m);
  };
  addOutcrop([-12, -6.5, -24], [8.5, 4.2, 5.2], 0.4);
  addOutcrop([14, -7.2, -28], [9.5, 3.8, 5.8], -0.6);
  addOutcrop([-3.4, -0.25, -4.6], [0.9, 0.45, 0.75], 1.1);
  addOutcrop([2.6, -0.5, -5.8], [1.15, 0.4, 0.9], -0.3);

  // Dark coastal sea below the cliff catching subtle moonlight and warm Lightline shimmer.
  const oceanUniforms = {
    uTime: { value: 0 },
  };
  const ocean = new THREE.Mesh(
    new THREE.PlaneGeometry(220, 110, 1, 1),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: oceanUniforms,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        precision highp float;
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv * vec2(32.0, 22.0);
          float w = sin(p.y * 2.4 - uTime * 1.1 + sin(p.x * 0.9)) * 0.5 + 0.5;
          float streak = exp(-pow((vUv.x - 0.5) * 11.0, 2.0)) * smoothstep(0.05, 0.72, vUv.y);
          vec3 water = vec3(0.012, 0.044, 0.072) + vec3(0.012, 0.036, 0.056) * w;
          water += vec3(0.95, 0.56, 0.24) * streak * (0.12 + 0.16 * w);
          float edge = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x)
                     * smoothstep(0.0, 0.2, vUv.y) * smoothstep(1.0, 0.4, vUv.y);
          gl_FragColor = vec4(water, edge * 0.88);
        }
      `,
    }),
  );
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.set(0, -11.5, -26);
  scene.add(ocean);

  // ---------- 5. Stage 02: Load and Silence (sculpted tapered cathedral-like structural vaults) ----------
  const concreteMat = new THREE.MeshStandardMaterial({
    color: '#121923',
    roughness: 0.82,
    metalness: 0.18,
  });
  attachGutsShader(concreteMat, gutsUniforms);

  const veinMat = new THREE.MeshBasicMaterial({
    color: '#e59244',
  });
  const archWireMat = new THREE.LineBasicMaterial({
    color: '#4de8ff',
    transparent: true,
    opacity: 0,
  });

  const canyonGroup = new THREE.Group();
  const archProgresses = [0.22, 0.275, 0.33, 0.385, 0.44];
  const archDisposables: THREE.BufferGeometry[] = [];

  for (let i = 0; i < archProgresses.length; i++) {
    const p = archProgresses[i] ?? 0.28;
    const center = spline.getPointAt(p);
    const tangent = spline.getTangentAt(p);
    const archUnit = new THREE.Group();
    archUnit.position.copy(center);
    archUnit.lookAt(center.clone().add(tangent));

    const span = 10.2 + (i % 2) * 1.8;
    const height = 14.5 + (i % 3) * 1.8;

    // Tapered monolithic piers + pointed cathedral vault ribs (honoring churches he engineered).
    const pierGeo = new THREE.CylinderGeometry(0.85, 1.45, height, 6);
    const ribGeo = new THREE.BoxGeometry(span * 0.62, 1.35, 1.9);
    const veinGeo = new THREE.BoxGeometry(0.08, height * 0.88, 0.08);
    const ribVeinGeo = new THREE.BoxGeometry(span * 0.56, 0.07, 0.09);
    archDisposables.push(pierGeo, ribGeo, veinGeo, ribVeinGeo);

    const leftPier = new THREE.Mesh(pierGeo, concreteMat);
    leftPier.position.set(-span / 2, -2.2, 0);
    const rightPier = new THREE.Mesh(pierGeo, concreteMat);
    rightPier.position.set(span / 2, -2.2, 0);

    // Pointed gable arch ribs meeting at the apex above the Lightline.
    const leftRib = new THREE.Mesh(ribGeo, concreteMat);
    leftRib.position.set(-span * 0.26, height / 2 - 0.6, 0);
    leftRib.rotation.z = 0.46;
    const rightRib = new THREE.Mesh(ribGeo, concreteMat);
    rightRib.position.set(span * 0.26, height / 2 - 0.6, 0);
    rightRib.rotation.z = -0.46;

    // Thin amber tension veins inside the structural joints (igloo.inc seam glow).
    const leftVein = new THREE.Mesh(veinGeo, veinMat);
    leftVein.position.set(-span / 2 + 0.92, -2.2, 0.3);
    const rightVein = new THREE.Mesh(veinGeo, veinMat);
    rightVein.position.set(span / 2 - 0.92, -2.2, 0.3);
    const leftRibVein = new THREE.Mesh(ribVeinGeo, veinMat);
    leftRibVein.position.set(-span * 0.25, height / 2 - 1.25, 0.4);
    leftRibVein.rotation.z = 0.46;
    const rightRibVein = new THREE.Mesh(ribVeinGeo, veinMat);
    rightRibVein.position.set(span * 0.25, height / 2 - 1.25, 0.4);
    rightRibVein.rotation.z = -0.46;

    // Subtle blueprint edges revealed in Inside / Outside mode.
    const wireGeo = new THREE.EdgesGeometry(pierGeo);
    archDisposables.push(wireGeo);
    const lw = new THREE.LineSegments(wireGeo, archWireMat);
    lw.position.copy(leftPier.position);
    const rw = new THREE.LineSegments(wireGeo, archWireMat);
    rw.position.copy(rightPier.position);

    archUnit.add(
      leftPier,
      rightPier,
      leftRib,
      rightRib,
      leftVein,
      rightVein,
      leftRibVein,
      rightRibVein,
      lw,
      rw,
    );
    canyonGroup.add(archUnit);
  }
  scene.add(canyonGroup);

  // ---------- 6. Stage 02->03: The 2020 Fracture Monolith + Code Hologram ----------
  const monolithGroup = new THREE.Group();
  monolithGroup.position.set(0, -6.5, -116);
  const slabGeo = new THREE.BoxGeometry(11.5, 22, 4.4);
  const slabMat = new THREE.MeshStandardMaterial({
    color: '#0e141e',
    roughness: 0.65,
    metalness: 0.28,
  });
  attachGutsShader(slabMat, gutsUniforms);

  const seamGeo = new THREE.PlaneGeometry(0.45, 22);
  const seamMat = new THREE.MeshBasicMaterial({
    color: '#7ef2ff',
    side: THREE.DoubleSide,
  });

  const leftSlab = new THREE.Group();
  const leftMesh = new THREE.Mesh(slabGeo, slabMat);
  leftMesh.position.set(-5.78, 0, 0);
  const leftSeam = new THREE.Mesh(seamGeo, seamMat);
  leftSeam.position.set(-0.02, 0, 0);
  leftSeam.rotation.y = Math.PI / 2;
  leftSlab.add(leftMesh, leftSeam);

  const rightSlab = new THREE.Group();
  const rightMesh = new THREE.Mesh(slabGeo, slabMat);
  rightMesh.position.set(5.78, 0, 0);
  const rightSeam = new THREE.Mesh(seamGeo, seamMat);
  rightSeam.position.set(0.02, 0, 0);
  rightSeam.rotation.y = -Math.PI / 2;
  rightSlab.add(rightMesh, rightSeam);

  // Controlled golden-cyan volumetric light rift pouring through the opening monolith.
  const shaftUniforms = {
    uOpen: { value: 0 },
  };
  const shaftGeo = new THREE.PlaneGeometry(20, 22);
  const shaftMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: shaftUniforms,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform float uOpen;
      varying vec2 vUv;
      void main() {
        vec2 c = vUv - 0.5;
        float core = exp(-abs(c.x) * (15.0 - uOpen * 7.0)) * exp(-abs(c.y) * 2.4);
        float halo = exp(-length(c) * 4.8);
        vec3 col = mix(vec3(1.0, 0.78, 0.36), vec3(0.32, 0.9, 1.0), smoothstep(0.08, 0.6, length(c)));
        float a = (core * 0.72 + halo * 0.32) * uOpen;
        gl_FragColor = vec4(col * a * 1.15, a);
      }
    `,
  });
  const lightShaft = new THREE.Mesh(shaftGeo, shaftMat);
  lightShaft.position.set(0, 0, -0.5);

  monolithGroup.add(leftSlab, rightSlab, lightShaft);
  scene.add(monolithGroup);

  const codePlane = createCodePlane();
  scene.add(codePlane.mesh);

  // ---------- 7. Stage 03: GPU-Instanced Kinetic Architecture (Chaos -> Order) ----------
  const shardCount = mobile ? 220 : 380;
  const shardGeo = new THREE.BoxGeometry(1.15, 0.14, 1.85);
  const shardMat = new THREE.MeshStandardMaterial({
    color: '#c8e0f2',
    roughness: 0.28,
    metalness: 0.78,
    emissive: '#0c273b',
    emissiveIntensity: 0.45,
  });
  attachGutsShader(shardMat, gutsUniforms);

  const shards = new THREE.InstancedMesh(shardGeo, shardMat, shardCount);
  shards.frustumCulled = false;

  interface ShardSpec {
    s: number;
    angle: number;
    radius: number;
    chaosOffset: THREE.Vector3;
    chaosRot: THREE.Euler;
    scale: THREE.Vector3;
    accent: number;
  }

  const shardSpecs: ShardSpec[] = [];
  const dummy = new THREE.Object3D();
  const baseColor = new THREE.Color();
  const chaosColor = new THREE.Color('#47424a');
  const goldColor = new THREE.Color('#f0bc62');
  const cyanColor = new THREE.Color('#38c8e8');

  let seed = 4219;
  const rand = (): number => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < shardCount; i++) {
    const frac = i / shardCount;
    const s = 0.54 + frac * 0.33;
    const ringIdx = Math.floor(i / 12);
    const slotInRing = i % 12;
    const angle = (slotInRing / 12) * Math.PI * 2 + ringIdx * 0.24;
    const radius = 5.6 + (ringIdx % 3) * 1.9;
    shardSpecs.push({
      s,
      angle,
      radius,
      chaosOffset: new THREE.Vector3((rand() - 0.5) * 14, (rand() - 0.5) * 11, (rand() - 0.5) * 8),
      chaosRot: new THREE.Euler(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI),
      scale: new THREE.Vector3(0.55 + rand() * 0.85, 0.65 + rand() * 0.75, 0.65 + rand() * 1.05),
      accent: slotInRing % 3 === 0 ? 1 : 0,
    });
  }
  scene.add(shards);

  // ---------- 8. Volumetric Bokeh Dust & Kinetic Speed-Streaks ----------
  const particleCount = mobile ? 550 : 1100;
  const pPos = new Float32Array(particleCount * 3);
  const pSize = new Float32Array(particleCount);
  const pPhase = new Float32Array(particleCount);
  const pStage = new Float32Array(particleCount);

  for (let i = 0; i < particleCount; i++) {
    const s = rand();
    const pt = spline.getPointAt(s);
    const spread = s < 0.48 ? 18 : 26;
    pPos[i * 3] = pt.x + (rand() - 0.5) * spread;
    pPos[i * 3 + 1] = pt.y + (rand() - 0.5) * spread * 0.72;
    pPos[i * 3 + 2] = pt.z + (rand() - 0.5) * 14;
    pSize[i] = 1.6 + Math.pow(rand(), 2.3) * 8.5;
    pPhase[i] = rand() * Math.PI * 2;
    pStage[i] = s;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute('aSize', new THREE.BufferAttribute(pSize, 1));
  pGeo.setAttribute('aPhase', new THREE.BufferAttribute(pPhase, 1));
  pGeo.setAttribute('aStage', new THREE.BufferAttribute(pStage, 1));

  const dustUniforms = {
    uTime: { value: 0 },
    uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
    uSpeed: { value: 0 },
  };
  const dustMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: dustUniforms,
    vertexShader: `
      attribute float aSize;
      attribute float aPhase;
      attribute float aStage;
      uniform float uTime, uPixelRatio, uSpeed;
      varying float vStage;
      varying float vAlpha;
      void main() {
        vStage = aStage;
        vec3 pos = position;
        pos.y += sin(uTime * 0.45 + aPhase) * 0.42;
        pos.x += cos(uTime * 0.32 + aPhase * 1.3) * 0.32;
        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        float dist = max(-mv.z, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((aSize * (1.0 + uSpeed * 0.6)) * (24.0 / dist) * uPixelRatio, 1.5, 36.0);
        vAlpha = smoothstep(70.0, 14.0, dist) * smoothstep(1.5, 4.5, dist);
      }
    `,
    fragmentShader: `
      precision highp float;
      varying float vStage;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        if (d > 1.0) discard;
        float bokeh = smoothstep(1.0, 0.25, d) * (0.7 + 0.3 * smoothstep(0.55, 0.85, d));
        float tech = smoothstep(0.46, 0.62, vStage);
        vec3 warm = vec3(0.92, 0.58, 0.28);
        vec3 bright = mix(vec3(0.32, 0.88, 1.0), vec3(1.0, 0.82, 0.48), fract(vStage * 13.7));
        vec3 col = mix(warm, bright, tech);
        float a = bokeh * vAlpha * mix(0.24, 0.46, tech);
        gl_FragColor = vec4(col * a, a);
      }
    `,
  });
  const dustPoints = new THREE.Points(pGeo, dustMat);
  dustPoints.frustumCulled = false;
  scene.add(dustPoints);

  // ---------- 9. Stage 04: The Luminous Backlit Orbital Ring & Planet ----------
  const horizonGroup = new THREE.Group();
  horizonGroup.position.set(5.4, 9.4, -274);

  const planetUniforms = {
    uTime: { value: 0 },
    uReveal: { value: 0 },
  };
  const planet = new THREE.Mesh(
    new THREE.SphereGeometry(10.8, 48, 36),
    new THREE.ShaderMaterial({
      transparent: true,
      uniforms: planetUniforms,
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vView;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vView = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        precision highp float;
        uniform float uReveal;
        varying vec3 vNormal;
        varying vec3 vView;
        void main() {
          vec3 n = normalize(vNormal);
          vec3 v = normalize(vView);
          vec3 lightDir = normalize(vec3(0.45, 0.52, -0.72));
          float ndl = max(dot(n, lightDir), 0.0);
          float fresnel = pow(1.0 - max(dot(n, v), 0.0), 3.6);
          vec3 body = mix(vec3(0.018, 0.048, 0.095), vec3(0.14, 0.34, 0.52), pow(ndl, 1.35));
          vec3 limb = mix(vec3(0.36, 0.88, 1.0), vec3(1.0, 0.82, 0.48), smoothstep(-0.1, 0.65, n.y + n.x * 0.5));
          vec3 col = body + limb * fresnel * 1.65;
          gl_FragColor = vec4(col, uReveal);
        }
      `,
    }),
  );

  const ringUniforms = {
    uTime: { value: 0 },
    uReveal: { value: 0 },
  };
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(14.0, 32.0, 128, 1),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: ringUniforms,
      vertexShader: `
        varying vec2 vPos;
        void main() {
          vPos = position.xy;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        precision highp float;
        uniform float uTime, uReveal;
        varying vec2 vPos;
        void main() {
          float r = length(vPos);
          float u = clamp((r - 14.0) / (32.0 - 14.0), 0.0, 1.0);
          float ang = atan(vPos.y, vPos.x);

          float bands = 0.52
            + 0.26 * sin(u * 48.0)
            + 0.15 * sin(u * 118.0 + 1.2)
            + 0.08 * cos(u * 240.0);
          float gap = 1.0 - 0.84 * exp(-pow((u - 0.58) / 0.034, 2.0));
          float shimmer = 0.9 + 0.1 * sin(ang * 14.0 - uTime * 0.4 + u * 20.0);
          float envelope = smoothstep(0.0, 0.12, u) * smoothstep(1.0, 0.85, u);

          float sunArc = 0.5 + 0.5 * cos(ang - 0.85);
          vec3 col = mix(vec3(0.36, 0.82, 0.98), vec3(1.0, 0.82, 0.48), smoothstep(0.15, 0.85, u * 0.65 + sunArc * 0.5));
          float alpha = clamp(bands * gap * envelope * shimmer * (0.42 + 0.58 * sunArc), 0.0, 1.0) * uReveal;
          gl_FragColor = vec4(col * alpha * 0.92, alpha * 0.85);
        }
      `,
    }),
  );
  ring.rotation.set(Math.PI * 0.41, -0.18, 0.22);

  const flareUniforms = {
    uReveal: { value: 0 },
  };
  const flare = new THREE.Mesh(
    new THREE.PlaneGeometry(28, 28),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: flareUniforms,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        precision highp float;
        uniform float uReveal;
        varying vec2 vUv;
        void main() {
          vec2 c = vUv - 0.5;
          float r = length(c);
          float core = exp(-r * 13.0) * 0.95;
          float anamorphic = exp(-abs(c.y) * 52.0) * exp(-abs(c.x) * 4.5) * 0.42;
          float halo = exp(-r * 5.0) * 0.14;
          vec3 col = mix(vec3(1.0, 0.84, 0.52), vec3(0.45, 0.88, 1.0), smoothstep(0.04, 0.36, r));
          float a = (core + anamorphic + halo) * uReveal;
          gl_FragColor = vec4(col * a, a);
        }
      `,
    }),
  );
  flare.position.set(7.8, 8.6, -12);

  horizonGroup.add(planet, ring, flare);
  scene.add(horizonGroup);

  // Scratch vectors to keep GC zero inside the 60fps loop.
  const tmpPt = new THREE.Vector3();
  const tmpTan = new THREE.Vector3();
  const tmpTanNext = new THREE.Vector3();
  const tmpRight = new THREE.Vector3();
  const tmpUp = new THREE.Vector3();
  const worldUp = new THREE.Vector3(0, 1, 0);

  // Carefully calibrated color curve: dark petrol night -> cool slate concrete -> luminous sapphire-gold.
  const cSkyZenithDark = new THREE.Color('#020810');
  const cSkyZenithCanyon = new THREE.Color('#04070e');
  const cSkyZenithBright = new THREE.Color('#06192e');
  const cSkyHorizonDark = new THREE.Color('#071d2c');
  const cSkyHorizonCanyon = new THREE.Color('#0c1521');
  const cSkyHorizonBright = new THREE.Color('#18486e');
  const cGlowDark = new THREE.Color('#d9843b');
  const cGlowBright = new THREE.Color('#f5be6b');
  const cFogDark = new THREE.Color('#04101b');
  const cFogCanyon = new THREE.Color('#070d16');
  const cFogBright = new THREE.Color('#0d2b45');
  const cKeyDark = new THREE.Color('#ffa85e');
  const cKeyBright = new THREE.Color('#ffe8be');

  return {
    scene,
    spline,
    starsReady: stars.ready,
    sampleCamera(t, aspect, pointer, outPos, outLook) {
      const clamped = clamp01(t);
      const portrait = aspect < 0.85;

      const coastBlend = 1 - smoothstep(0.0, 0.14, clamped);
      const arriveBlend = smoothstep(0.86, 1.0, clamped);

      spline.getPointAt(clamped, tmpPt);
      spline.getTangentAt(clamped, tmpTan);

      outPos.copy(tmpPt).addScaledVector(tmpTan, -1.6);
      outPos.y += portrait ? 2.1 : 1.75;
      outPos.x += portrait ? 0.25 : 0.45;

      const lookT = Math.min(1, clamped + 0.055);
      spline.getPointAt(lookT, outLook);
      outLook.y += portrait ? 0.55 : 0.65;

      if (coastBlend > 0.001) {
        const cPos = new THREE.Vector3(
          portrait ? 0.1 : 0.58,
          portrait ? 1.85 : 1.48,
          portrait ? 3.55 : 2.6,
        );
        const cLook = new THREE.Vector3(portrait ? -0.42 : -0.32, portrait ? 1.15 : 1.32, -4.4);
        outPos.lerp(cPos, coastBlend);
        outLook.lerp(cLook, coastBlend);
      }

      if (arriveBlend > 0.001) {
        const aPos = new THREE.Vector3(
          portrait ? -0.55 : 0.95,
          portrait ? 9.15 : 8.8,
          portrait ? -232.0 : -234.8,
        );
        const aLook = new THREE.Vector3(portrait ? -0.35 : 0.45, portrait ? 8.3 : 8.3, -252);
        outPos.lerp(aPos, arriveBlend);
        outLook.lerp(aLook, arriveBlend);
      }

      const par = portrait ? 0.16 : 0.48;
      outPos.x += pointer.x * par;
      outPos.y -= pointer.y * par * 0.42;
    },
    sampleAstronaut(t, outPos, outTangent) {
      const clamped = clamp01(t);
      const coastBlend = 1 - smoothstep(0.0, 0.15, clamped);
      const arriveBlend = smoothstep(0.86, 1.0, clamped);

      const aheadT = Math.min(0.985, clamped + 0.022);
      spline.getPointAt(aheadT, tmpPt);
      spline.getTangentAt(aheadT, outTangent);
      const nextT = Math.min(0.995, aheadT + 0.018);
      spline.getTangentAt(nextT, tmpTanNext);

      const bank = THREE.MathUtils.clamp((tmpTanNext.x - outTangent.x) * 4.5, -0.7, 0.7);

      outPos.copy(tmpPt);
      outPos.y += 0.3;
      outPos.x -= 0.72;

      if (coastBlend > 0.001) {
        const cliffPos = new THREE.Vector3(-0.78, -0.02, -2.9);
        outPos.lerp(cliffPos, coastBlend);
      }
      if (arriveBlend > 0.001) {
        const arrivePos = new THREE.Vector3(-1.35, 7.42, -240.8);
        outPos.lerp(arrivePos, arriveBlend);
      }

      return { bank };
    },
    update({ t, time, velocity, guts, gutsRadius, gutsOrigin, reduced }) {
      const clamped = clamp01(t);
      const canyon = smoothstep(0.14, 0.3, clamped) * (1 - smoothstep(0.46, 0.6, clamped));
      const light = smoothstep(0.46, 0.74, clamped);
      const climax = smoothstep(0.82, 1.0, clamped);
      const crackOpen = smoothstep(0.46, 0.56, clamped);
      const crackPeak = smoothstep(0.44, 0.52, clamped) * (1 - smoothstep(0.56, 0.68, clamped));

      // Keep Stage 04 orbital planet & rings hidden during Stages 01-02 so the hook stays mysterious.
      const horizonReveal = smoothstep(0.62, 0.82, clamped);
      horizonGroup.visible = horizonReveal > 0.005;
      planetUniforms.uReveal.value = horizonReveal;
      ringUniforms.uReveal.value = horizonReveal;
      flareUniforms.uReveal.value = horizonReveal;

      // Keep Stage 02 arches and Stage 02->03 monolith hidden at t = 0 so the opening cliff faces open coast & stars.
      canyonGroup.visible = clamped > 0.04 && clamped < 0.72;
      monolithGroup.visible = clamped > 0.14 && clamped < 0.78;

      // Update shared Guts View uniforms + structural wireframe overlay.
      gutsUniforms.uGuts.value = guts;
      gutsUniforms.uGutsRadius.value = gutsRadius;
      gutsUniforms.uGutsOrigin.value.copy(gutsOrigin);
      gutsUniforms.uTime.value = time;
      archWireMat.opacity = guts * 0.62;

      // Sky & Fog emotional evolution: coastal petrol night -> cool slate -> radiant azure-gold.
      skyUniforms.uZenith.value
        .copy(cSkyZenithDark)
        .lerp(cSkyZenithCanyon, canyon)
        .lerp(cSkyZenithBright, light);
      skyUniforms.uHorizon.value
        .copy(cSkyHorizonDark)
        .lerp(cSkyHorizonCanyon, canyon)
        .lerp(cSkyHorizonBright, light);
      skyUniforms.uGlow.value.copy(cGlowDark).lerp(cGlowBright, light);
      skyUniforms.uGlowStrength.value = 0.14 - canyon * 0.08 + light * 0.42 + climax * 0.22;

      fog.color.copy(cFogDark).lerp(cFogCanyon, canyon).lerp(cFogBright, light);
      fog.density = mixNum(0.0175 + canyon * 0.004, 0.0072 - climax * 0.0024, light);

      // Lighting rig: balanced so the astronaut's white suit keeps crisp shading without blowing out.
      keyLight.color.copy(cKeyDark).lerp(cKeyBright, light);
      keyLight.intensity = 2.3 - canyon * 0.6 + light * 0.95 + climax * 0.35;
      fillLight.intensity = 0.78 - canyon * 0.2 + light * 0.75;
      hemiLight.intensity = 0.55 - canyon * 0.15 + light * 0.58;
      rimLight.intensity = 1.9 + light * 1.1;
      scene.environmentIntensity = 0.7 + light * 0.45;

      crackLight.intensity = crackOpen * 12 + crackPeak * 22;
      heroLight.position.copy(gutsOrigin).add(new THREE.Vector3(1.5, 1.3, 2.0));
      heroLight.color.set(light > 0.5 ? '#9ceeff' : '#ffb872');
      heroLight.intensity = 1.65 + light * 0.75;

      // Clocks
      lineUniforms.uTime.value = reduced ? 2 : time;
      lineUniforms.uProgress.value = clamped;
      oceanUniforms.uTime.value = reduced ? 1 : time;
      dustUniforms.uTime.value = reduced ? 1 : time;
      dustUniforms.uSpeed.value = Math.min(1.4, Math.abs(velocity) * 26);
      ringUniforms.uTime.value = reduced ? 1 : time;
      planetUniforms.uTime.value = reduced ? 1 : time;

      // 2020 Fracture Monolith slides and tilts open cleanly as t passes 0.46..0.56.
      const splitDist = crackOpen * 9.5;
      leftSlab.position.x = -splitDist;
      leftSlab.rotation.y = -crackOpen * 0.22;
      rightSlab.position.x = splitDist;
      rightSlab.rotation.y = crackOpen * 0.22;
      shaftUniforms.uOpen.value = crackOpen * (1 - smoothstep(0.64, 0.8, clamped));

      // Code hologram visible while approaching & cracking the monolith (t = 0.38..0.55).
      const codeVis = smoothstep(0.37, 0.43, clamped) * (1 - smoothstep(0.51, 0.57, clamped));
      const fixRatio = smoothstep(0.455, 0.495, clamped);
      codePlane.update(fixRatio, codeVis, reduced ? 0 : time);

      // Update GPU-instanced kinetic architecture: chaotic legacy shards align into ordered crystal rings.
      const stage3Active = clamped > 0.4;
      shards.visible = stage3Active;
      if (stage3Active) {
        const animTime = reduced ? 0 : time;
        for (let i = 0; i < shardCount; i++) {
          const spec = shardSpecs[i];
          if (!spec) continue;
          spline.getPointAt(spec.s, tmpPt);
          spline.getTangentAt(spec.s, tmpTan);
          tmpRight.crossVectors(tmpTan, worldUp).normalize();
          tmpUp.crossVectors(tmpRight, tmpTan).normalize();

          const order = smoothstep(spec.s - 0.14, spec.s - 0.015, clamped);
          const orbitAngle = spec.angle + animTime * 0.14 * (spec.accent ? 1 : -0.6);
          const r = spec.radius + (1 - order) * 3.2;

          dummy.position
            .copy(tmpPt)
            .addScaledVector(tmpRight, Math.cos(orbitAngle) * r)
            .addScaledVector(tmpUp, Math.sin(orbitAngle) * r);
          dummy.position.addScaledVector(spec.chaosOffset, 1 - order);

          dummy.rotation.set(
            mixNum(spec.chaosRot.x + animTime * 0.25, 0, order),
            mixNum(spec.chaosRot.y + animTime * 0.2, orbitAngle, order),
            mixNum(spec.chaosRot.z, orbitAngle + Math.PI / 2, order),
          );
          dummy.scale.copy(spec.scale).multiplyScalar(0.75 + order * 0.32);
          dummy.updateMatrix();
          shards.setMatrixAt(i, dummy.matrix);

          baseColor
            .copy(chaosColor)
            .lerp(spec.accent ? goldColor : cyanColor, order * (0.65 + 0.35 * light));
          shards.setColorAt(i, baseColor);
        }
        shards.instanceMatrix.needsUpdate = true;
        if (shards.instanceColor) shards.instanceColor.needsUpdate = true;
      }

      skyDome.position.copy(gutsOrigin);
      stars.group.position.copy(gutsOrigin);

      return {
        // Selective high-threshold bloom: glows only on Lightline, crack, rings & specular highlights.
        bloomStrength: 0.36 + crackPeak * 0.42 + light * 0.16 + guts * 0.14,
        bloomThreshold: mixNum(0.86, 0.82, light) - crackPeak * 0.08,
        exposure: 0.94 - canyon * 0.1 + light * 0.14 + climax * 0.04,
      };
    },
    dispose() {
      envTex.dispose();
      skyDome.geometry.dispose();
      (skyDome.material as THREE.Material).dispose();
      stars.dispose();
      lineGeo.dispose();
      lineHaloGeo.dispose();
      lineMat.dispose();
      lineHaloMat.dispose();
      cliffGeo.dispose();
      coastRockDisposables.forEach((g) => g.dispose());
      basaltMat.dispose();
      ocean.geometry.dispose();
      (ocean.material as THREE.Material).dispose();
      archDisposables.forEach((g) => g.dispose());
      concreteMat.dispose();
      veinMat.dispose();
      archWireMat.dispose();
      slabGeo.dispose();
      slabMat.dispose();
      seamGeo.dispose();
      seamMat.dispose();
      shaftGeo.dispose();
      shaftMat.dispose();
      codePlane.dispose();
      shardGeo.dispose();
      shardMat.dispose();
      pGeo.dispose();
      dustMat.dispose();
      planet.geometry.dispose();
      (planet.material as THREE.Material).dispose();
      ring.geometry.dispose();
      (ring.material as THREE.Material).dispose();
      flare.geometry.dispose();
      (flare.material as THREE.Material).dispose();
    },
  };
}
