/**
 * The click, 2020: his first line of Python, floating in the dark cloud. Typed, it fails (Python 3
 * wants parentheses), gets fixed and runs. Drawn on a canvas, shown as light in the scene.
 */
import * as THREE from 'three';

const LINE = "print 'Olá, Mundo!'";
const FIXED_B = "'Olá, Mundo!'";
const FIXED_C = ')';
const ERROR_1 = "SyntaxError: Missing parentheses in call to 'print'.";
const ERROR_2 = 'Did you mean print(...)?';
const OUTPUT = 'Olá, Mundo!';

const VERTEX = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorld;
void main() {
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAGMENT = /* glsl */ `
uniform sampler2D uMap;
uniform float uGain, uTime, uFogDensity;
varying vec2 vUv;
varying vec3 vWorld;
void main() {
  vec4 t = texture2D(uMap, vUv);
  // A faint scan, like a screen seen in the dark.
  float scan = 0.88 + 0.12 * sin(vUv.y * 420.0 + uTime * 3.0);
  float fd = length(cameraPosition - vWorld);
  float fog = exp(-(uFogDensity * fd * 0.35) * (uFogDensity * fd * 0.35));
  // Light letters over a soft dark halo (the canvas's shadow, in alpha): readable on the dark
  // sea and on the bright sky of the climb alike. Premultiplied.
  float a = t.a * uGain * fog;
  gl_FragColor = vec4(t.rgb * t.a * uGain * scan * fog, a * 0.8);
}`;

export interface Code {
  mesh: THREE.Mesh;
  /**
   * The same line, for its reflection on the water: the owner sets its matrix (the line's,
   * mirrored). Same program as the line, its own strength.
   */
  reflection: THREE.Mesh;
  /** Where the line is in its story, 0 to 1 (journey.ts, clickPhase). */
  update(phase: number, time: number, fogDensity: number): void;
  /** The phase at which it is fixed. */
  readonly fixedAt: number;
}

export function createCode(at: THREE.Vector3, facing: THREE.Vector3, mobile: boolean): Code {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 400;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const uniforms = {
    uMap: { value: tex },
    uGain: { value: 0 },
    uTime: { value: 0 },
    uFogDensity: { value: 0 },
  };
  const w = mobile ? 1.9 : 2.3;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, (w * canvas.height) / canvas.width),
    new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    }),
  );
  mesh.position.copy(at);
  mesh.lookAt(facing);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  const reflectGain = { value: 0 };
  const reflection = new THREE.Mesh(
    mesh.geometry,
    new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: { ...uniforms, uGain: reflectGain },
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    }),
  );
  reflection.matrixAutoUpdate = false;
  reflection.frustumCulled = false;
  reflection.renderOrder = 5;

  const font = '"JetBrains Mono Variable", ui-monospace, monospace';
  let last = '';
  const draw = (phase: number, blink: boolean): void => {
    if (!ctx) return;
    const typed = Math.round(Math.min(1, phase / 0.28) * LINE.length);
    const key = `${typed}|${phase >= 0.3 ? 1 : 0}|${Math.round(Math.min(1, Math.max(0, (phase - 0.6) / 0.14)) * 10)}|${phase >= 0.76 ? 1 : 0}|${blink ? 1 : 0}`;
    if (key === last) return;
    last = key;
    tex.needsUpdate = true;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // A dark halo under every glyph, so the line reads over any light.
    ctx.shadowColor = 'rgba(2, 6, 12, 0.9)';
    ctx.shadowBlur = 22;
    const px = 46;
    ctx.font = `500 ${px}px ${font}`;
    ctx.textBaseline = 'alphabetic';
    const x0 = 40;
    let y = 100;
    const prompt = '>>> ';
    ctx.fillStyle = '#6f7a88';
    ctx.fillText(prompt, x0, y);
    let x = x0 + ctx.measureText(prompt).width;
    const fix = Math.min(1, Math.max(0, (phase - 0.6) / 0.14));
    if (fix <= 0) {
      ctx.fillStyle = '#e9edf3';
      const s = LINE.slice(0, typed);
      ctx.fillText(s, x, y);
      x += ctx.measureText(s).width;
      if (phase < 0.3 && blink) ctx.fillRect(x + 4, y - px * 0.8, px * 0.55, px * 0.95);
      if (phase >= 0.3) {
        // The error, under the line, the way the shell prints it.
        ctx.strokeStyle = '#ff5a4f';
        ctx.lineWidth = 3;
        ctx.beginPath();
        const u0 = x0 + ctx.measureText(prompt).width;
        const u1 = u0 + ctx.measureText(LINE).width;
        for (let ux = u0; ux < u1; ux += 12) {
          ctx.moveTo(ux, y + 14);
          ctx.lineTo(ux + 6, y + 8);
          ctx.lineTo(ux + 12, y + 14);
        }
        ctx.stroke();
        ctx.fillStyle = '#ff5a4f';
        ctx.font = `500 ${px * 0.72}px ${font}`;
        ctx.fillText(ERROR_1, x0, y + 78);
        ctx.fillStyle = '#c9786f';
        ctx.fillText(ERROR_2, x0, y + 126);
      }
      return;
    }
    // Fixed: the parentheses slide in, amber.
    ctx.fillStyle = '#e9edf3';
    ctx.fillText('print', x, y);
    x += ctx.measureText('print').width;
    const gap = ctx.measureText('(').width * fix;
    ctx.fillStyle = `rgba(255, 179, 71, ${fix})`;
    ctx.fillText('(', x + (1 - fix) * -10, y);
    x += gap;
    ctx.fillStyle = '#e9edf3';
    ctx.fillText(FIXED_B, x, y);
    x += ctx.measureText(FIXED_B).width;
    ctx.fillStyle = `rgba(255, 179, 71, ${fix})`;
    ctx.fillText(FIXED_C, x + (1 - fix) * 10, y);
    if (phase >= 0.76) {
      y += 92;
      ctx.font = `600 ${px * 1.25}px ${font}`;
      ctx.fillStyle = '#e8b878';
      ctx.fillText(OUTPUT, x0, y);
    }
  };

  // Draw once the font is in, so the first frame is already right.
  void document.fonts?.load(`500 46px "JetBrains Mono Variable"`).then(() => {
    last = '';
  });

  return {
    mesh,
    reflection,
    fixedAt: 0.86,
    update(phase, time, fogDensity) {
      const visible = phase > 0 && phase < 1;
      mesh.visible = visible;
      reflection.visible = visible;
      if (!visible) return;
      draw(phase, Math.floor(time * 2.2) % 2 === 0);
      // In with the first letters, out in the flash.
      const inA = Math.min(1, phase / 0.06);
      const outA = 1 - Math.min(1, Math.max(0, (phase - 0.9) / 0.1));
      uniforms.uGain.value = 1.45 * inA * outA;
      reflectGain.value = 0.32 * uniforms.uGain.value;
      uniforms.uTime.value = time;
      uniforms.uFogDensity.value = fogDensity;
    },
  };
}
