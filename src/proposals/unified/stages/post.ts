/**
 * The ad place, 2020 (Fase 2, neon/02-portal-do-anuncio.png): a wide dark-stone architectural
 * doorway rising out of the mirror sea with luminous warm-gold inner jambs, a parallax daylight
 * sky and sunlit clouds glowing through the opening, two suspended warm-white light arcs, and
 * 3D glowing architectural light lettering floating inside the portal space:
 *   "Learn to code. Pay only once you are working in tech."
 *
 * Crossing this doorway leaves the bay behind completely and opens into It ran and the bright climb.
 *
 * Owner: Neon (the ad place, portal architecture, daylight aperture, and 3D light lettering).
 */
import * as THREE from 'three';
import { knotIndex } from '../core/journey';
import type { StageModule } from '../core/stage';
import { cloudVolume } from './cumulus';
import { AD_PORTAL_AT, AD_PORTAL_YAW } from '../flight/route';
import { wetBasalt } from '../image/basalt';
import { attachInsideOutside } from './inside-outside';
import { world } from '../core/copy';
import { lang, onLang } from '../core/lang';

/** Clear opening dimensions of the wide Ad Portal (metres). */
// Wider, as Elias asked (Opus, integration; was 7.4 m).
export const AD_PORTAL_APERTURE = { width: 10.5, height: 15.5 } as const;

const APERTURE_W = AD_PORTAL_APERTURE.width;
const APERTURE_H = AD_PORTAL_APERTURE.height;
const PIER_W = 1.15;
const PIER_D = 1.55;
const LINTEL_H = 1.15;

/**
 * Renders the ad's message as pure luminous architectural light lettering on a transparent
 * high-DPI canvas (zero box, zero card border, zero 2D HUD plate). Sized so it remains crisp and
 * readable in 3D perspective on both 1440x900 desktop and 390x844 mobile.
 */
function drawLettering(c: HTMLCanvasElement, lines: readonly [string, string, string]): void {
  const g = c.getContext('2d');
  if (g) {
    g.clearRect(0, 0, c.width, c.height);
    g.textAlign = 'center';
    g.textBaseline = 'middle';

    const drawGlowingLine = (
      text: string,
      y: number,
      font: string,
      glowBlur: number,
      coreColor: string,
    ) => {
      g.font = font;
      // A longer line in another language is set smaller, never cut by the jambs.
      const room = c.width * 0.92;
      const wide = g.measureText(text).width;
      if (wide > room)
        g.font = font.replace(/(\d+)px/, (_, px) => `${Math.floor((Number(px) * room) / wide)}px`);
      // Deep atmospheric shadow halo so luminous warm-white letters stay razor-crisp over daylight sky.
      g.shadowColor = 'rgba(6, 14, 26, 0.95)';
      g.shadowBlur = 28;
      g.shadowOffsetY = 4;
      g.fillStyle = 'rgba(8, 18, 34, 0.72)';
      g.fillText(text, c.width / 2, y);

      // Controlled golden outer halo.
      g.shadowColor = 'rgba(255, 194, 112, 0.85)';
      g.shadowBlur = glowBlur;
      g.shadowOffsetY = 0;
      g.fillStyle = 'rgba(255, 232, 188, 0.94)';
      g.fillText(text, c.width / 2, y);

      // Crisp incandescent inner core.
      g.shadowColor = 'rgba(255, 248, 232, 0.9)';
      g.shadowBlur = 8;
      g.fillStyle = coreColor;
      g.fillText(text, c.width / 2, y);
    };

    drawGlowingLine(lines[0], 215, '600 132px Georgia, "Times New Roman", serif', 42, '#fffbf2');
    drawGlowingLine(
      lines[1],
      415,
      '600 108px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      34,
      '#fff7e6',
    );
    drawGlowingLine(
      lines[2],
      535,
      '600 108px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      34,
      '#fff7e6',
    );
  }
}

/** The lettering as a texture, drawn again in the new language when it changes in flight. */
function createLightLetteringTexture(): { tex: THREE.CanvasTexture; stop: () => void } {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 768;
  drawLettering(c, world.ad[lang()]);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const stop = onLang((l) => {
    drawLettering(c, world.ad[l]);
    tex.needsUpdate = true;
  });
  return { tex, stop };
}

/** Creates a delicate hanging warm-white luminous crescent arc spanning the inner portal opening. */
function createHangingArc(
  spanX: number,
  yTop: number,
  sag: number,
  mat: THREE.ShaderMaterial,
): THREE.Mesh {
  const pts: THREE.Vector3[] = [];
  const segs = 32;
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const x = THREE.MathUtils.lerp(-spanX, spanX, u);
    const y = yTop - Math.sin(u * Math.PI) * sag;
    pts.push(new THREE.Vector3(x, y, 0.14));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.045, 8, false), mat);
}

export const post: StageModule = {
  id: 'post',
  owner: 'neon',
  create({ reduced }) {
    const group = new THREE.Group();
    const portalRoot = new THREE.Group();
    portalRoot.position.set(...AD_PORTAL_AT);
    portalRoot.rotation.y = AD_PORTAL_YAW;
    group.add(portalRoot);

    const kLoop3 = knotIndex('loop3');
    const kShore = knotIndex('shore');
    const kCloud = knotIndex('cloud');
    const camLocal = new THREE.Vector3();
    const kClick = knotIndex('click');
    const kRuns = knotIndex('runs');

    // 1. Monolithic dark obsidian/basalt piers and overhead lintel rising out of the mirror sea.
    // Transparent from the start (compiled at the gate), so it can fade as the camera reaches the
    // doorway instead of leaving the frame in one step.
    const stoneMat = new THREE.MeshStandardMaterial({
      color: '#141b24',
      roughness: 0.42,
      metalness: 0.18,
      transparent: true,
    });
    attachInsideOutside(stoneMat);
    wetBasalt(stoneMat);

    const pierGeo = new THREE.BoxGeometry(PIER_W, APERTURE_H + 0.8, PIER_D);
    const leftPier = new THREE.Mesh(pierGeo, stoneMat);
    leftPier.position.set(-(APERTURE_W / 2 + PIER_W / 2), APERTURE_H / 2 + 0.1, 0);
    const rightPier = new THREE.Mesh(pierGeo, stoneMat);
    rightPier.position.set(APERTURE_W / 2 + PIER_W / 2, APERTURE_H / 2 + 0.1, 0);
    const lintel = new THREE.Mesh(
      new THREE.BoxGeometry(APERTURE_W + PIER_W * 2, LINTEL_H, PIER_D),
      stoneMat,
    );
    lintel.position.set(0, APERTURE_H + LINTEL_H / 2, 0);
    portalRoot.add(leftPier, rightPier, lintel);

    // 2. Parallax daylight window inside the portal opening: cerulean sky, sunlit cumulus clouds,
    // golden horizon glow, and rising mist curtain seen cleanly through the doorway.
    const windowUniforms = {
      uTime: { value: 0 },
      uVis: { value: 0 },
      uNoise: { value: cloudVolume() },
    };
    const windowMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
      side: THREE.DoubleSide,
      uniforms: windowUniforms,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vViewDir;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vViewDir = normalize(wp.xyz - cameraPosition);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        precision highp sampler3D;
        uniform sampler3D uNoise;
        uniform float uTime, uVis;
        varying vec2 vUv;
        varying vec3 vViewDir;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }
        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.52;
          for (int i = 0; i < 4; i++) {
            v += a * noise(p);
            p = p * 2.04 + vec2(11.3, 5.7);
            a *= 0.48;
          }
          return v;
        }

        void main() {
          vec2 uv = vUv;
          // The day beyond the doorway, seen for real: the direction of the look in the world, a
          // low sun ahead, a sea of bright cumulus below the horizon and towers rising out of it
          // (the climb's cloud volume, stages/cumulus.ts). Brighter than the bay: the light comes
          // from within (Opus, integration).
          vec3 d = normalize(vViewDir);
          // A window with depth: the doorway's own coordinates moved by the direction of the
          // look, so the far clouds slide as he and the camera move.
          vec2 p = vec2(uv.x * 1.5 + d.x * 2.2, uv.y * 1.1 + d.y * 2.2);
          vec3 zenith = vec3(0.07, 0.24, 0.58);
          vec3 horizon = vec3(0.95, 0.66, 0.4);
          vec3 sky = mix(horizon, zenith, smoothstep(0.08, 0.75, uv.y));
          // The low sun, behind the clouds to the right.
          vec2 sunAt = vec2(0.72, 0.3);
          float sun = exp(-length((uv - sunAt) * vec2(1.0, 2.1)) * 7.0);
          sky += vec3(1.6, 1.1, 0.6) * sun;
          float n = texture(uNoise, vec3(p * 0.55, 0.31 + uTime * 0.002)).r * 0.72 +
            texture(uNoise, vec3(p * 1.7, 0.63)).g * 0.28;
          float cloud = smoothstep(0.4, 0.6, n - (uv.y - 0.38) * 0.55);
          // Lit from above and from the sun: bright crowns, shadowed bases.
          float n2 = texture(uNoise, vec3((p + vec2(0.05, 0.07)) * 0.55, 0.31 + uTime * 0.002)).r;
          float lit = smoothstep(0.25, 0.75, n - n2 * 0.6 + uv.y * 0.35 + sun * 0.6);
          vec3 cloudCol = mix(vec3(0.22, 0.27, 0.38), vec3(1.45, 1.22, 0.96), lit);
          vec3 col = mix(sky, cloudCol, cloud);
          // Light from within, held under the bloom except at the sun.
          col *= 0.7;

          // Subtle inner rim radiance kissing the glowing jambs (never flooding the interior).
          float edgeX = min(uv.x, 1.0 - uv.x);
          col += vec3(0.95, 0.74, 0.42) * exp(-edgeX * 28.0) * 0.32;


          gl_FragColor = vec4(col, uVis);
          #include <colorspace_fragment>
        }
      `,
    });
    const daylightWindow = new THREE.Mesh(
      new THREE.PlaneGeometry(APERTURE_W + 0.04, APERTURE_H + 0.04),
      windowMat,
    );
    daylightWindow.position.set(0, APERTURE_H / 2, -0.32);
    portalRoot.add(daylightWindow);

    // 3. Luminous warm-white / golden inner jamb light channels + water threshold glow strip
    // (produces the rich rippled golden reflection down Astra's Reflector mirror sea).
    const jambUniforms = {
      uTime: { value: 0 },
      uVis: { value: 0 },
    };
    const jambMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: jambUniforms,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform float uTime, uVis;
        varying vec2 vUv;
        void main() {
          float core = exp(-pow((vUv.x - 0.5) * 5.2, 2.0));
          float pulse = 0.92 + 0.08 * sin(vUv.y * 6.0 - uTime * 1.1);
          vec3 col = mix(vec3(0.95, 0.64, 0.26), vec3(1.0, 0.96, 0.88), core);
          float a = (0.28 + 0.82 * core) * pulse * uVis;
          gl_FragColor = vec4(col * a * 1.28, clamp(a, 0.0, 1.0));
        }
      `,
    });

    const jambGeo = new THREE.PlaneGeometry(0.16, APERTURE_H);
    const leftJamb = new THREE.Mesh(jambGeo, jambMat);
    leftJamb.position.set(-APERTURE_W / 2 + 0.02, APERTURE_H / 2, 0.78);
    const rightJamb = new THREE.Mesh(jambGeo, jambMat);
    rightJamb.position.set(APERTURE_W / 2 - 0.02, APERTURE_H / 2, 0.78);
    // Inner face light strips visible from oblique angles.
    const leftInner = new THREE.Mesh(new THREE.PlaneGeometry(PIER_D * 0.55, APERTURE_H), jambMat);
    leftInner.rotation.y = Math.PI / 2;
    leftInner.position.set(-APERTURE_W / 2 + 0.01, APERTURE_H / 2, 0.25);
    const rightInner = new THREE.Mesh(new THREE.PlaneGeometry(PIER_D * 0.55, APERTURE_H), jambMat);
    rightInner.rotation.y = -Math.PI / 2;
    rightInner.position.set(APERTURE_W / 2 - 0.01, APERTURE_H / 2, 0.25);
    // Warm sunlit threshold light resting just above y = 0 water so the mirror catches a broad pool.
    // Its own fade (same shader, so the same program): close to the camera it read as a flat
    // slab on the water at the crossing (Elias, 20/12).
    const sillMat = jambMat.clone();
    const sillVis = { value: 0 };
    sillMat.uniforms = { uTime: jambUniforms.uTime, uVis: sillVis };
    const threshold = new THREE.Mesh(new THREE.PlaneGeometry(APERTURE_W * 1.02, 0.55), sillMat);
    threshold.rotation.x = -Math.PI / 2;
    threshold.position.set(0, 0.04, 0.35);
    portalRoot.add(leftJamb, rightJamb, leftInner, rightInner, threshold);
    const solid = [
      leftPier,
      rightPier,
      lintel,
      leftJamb,
      rightJamb,
      leftInner,
      rightInner,
      threshold,
    ];

    // 4. Two hanging warm-white light arcs suspended in the upper aperture (signature motif of
    // neon/02-portal-do-anuncio.png echoing the opening circle and upper climb arcs).
    const arcUniforms = { uVis: { value: 0 } };
    const arcMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
      uniforms: arcUniforms,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform float uVis;
        varying vec2 vUv;
        void main() {
          float edge = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
          vec3 col = vec3(1.0, 0.93, 0.8) * 1.35;
          gl_FragColor = vec4(col * edge * uVis, edge * uVis);
        }
      `,
    });
    // High in the doorway, clear of the words (Opus, integration; were at 6.65 and 7.55).
    const arcLower = createHangingArc(APERTURE_W / 2 - 0.08, 11.8, 1.05, arcMat);
    const arcUpper = createHangingArc(APERTURE_W / 2 - 0.08, 12.7, 0.92, arcMat);
    portalRoot.add(arcLower, arcUpper);

    // 5. 3D glowing light lettering floating naturally inside the portal space (never a 2D HUD card).
    const lettering = createLightLetteringTexture();
    const textTex = lettering.tex;
    const textUniforms = {
      uMap: { value: textTex },
      uVis: { value: 0 },
      uTime: { value: 0 },
    };
    const textMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
      side: THREE.DoubleSide,
      uniforms: textUniforms,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform sampler2D uMap;
        uniform float uVis, uTime;
        varying vec2 vUv;
        void main() {
          vec4 s = texture2D(uMap, vUv);
          float shimmer = 0.96 + 0.04 * sin(uTime * 1.6 + vUv.x * 4.0);
          float a = s.a * uVis;
          if (a < 0.01) discard;
          // Light of the place, not print: the core runs hot enough for the bloom to take it.
          float core = smoothstep(0.82, 1.0, dot(s.rgb, vec3(0.333)));
          gl_FragColor = vec4(s.rgb * (1.12 + 1.6 * core) * shimmer, a);
        }
      `,
    });
    const textPlane = new THREE.Mesh(new THREE.PlaneGeometry(9.0, 3.4), textMat);
    // Above his head, where he looks: large enough to read from the arrival's wide frame.
    textPlane.position.set(0, 7.2, 0.28);
    textPlane.renderOrder = 5;
    portalRoot.add(textPlane);

    const smooth = THREE.MathUtils.smoothstep;

    return {
      group,
      update(f) {
        const k = f.k;
        const enter = smooth(k, kLoop3 + 0.2, kShore + 0.25);
        const exit = 1 - smooth(k, kClick + 0.05, kRuns - 0.25);
        const vis = enter * exit;
        // Once the camera itself is through, the portal is behind it: none of its stone in frame.
        portalRoot.worldToLocal(camLocal.copy(f.camera.position));
        group.visible = vis > 0.005 && camLocal.z > 0.3;
        if (!group.visible) return;
        // With the camera beside him at the threshold, the stone and its sill would fill the lens
        // as a flat slab on the water: within a few metres of the doorway only its light stays.
        stoneMat.opacity = smooth(camLocal.z, 3.5, 6);
        const nearStone = stoneMat.opacity > 0.01;
        for (const m of solid) m.visible = nearStone;

        const t = reduced ? 1 : f.time;
        // 3D lettering stays fully bright while he hovers and reads (shore..cloud + 0.14), then
        // dissolves cleanly BEFORE he passes through the doorway plane so he never clips text.
        const textFade =
          smooth(k, kShore + 0.15, kShore + 0.75) * (1 - smooth(k, kCloud + 0.12, kCloud + 0.34));

        // Gently rise the monolith out of the distant horizon fog as he exits the bay turns.
        portalRoot.position.y = -(1 - enter) * 4.5;

        windowUniforms.uTime.value = t;
        // The window of day stays whole while it fills the frame and leaves only as the camera
        // reaches the doorway (4 to 2 m), when the world beyond is already day (core/journey.ts
        // moodAt, image/look.ts daylight, cloud + 0.3 to + 0.42). No white surge and no fade on
        // the half light: either would be a flat grey frame (Elias, 21/12).
        windowUniforms.uVis.value = vis * smooth(camLocal.z, 2, 4);
        jambUniforms.uTime.value = t;
        jambUniforms.uVis.value = vis;
        sillVis.value = vis * smooth(camLocal.z, 4.5, 9);
        arcUniforms.uVis.value = vis;
        textUniforms.uTime.value = t;
        textUniforms.uVis.value = vis * textFade;
        textPlane.visible = textUniforms.uVis.value > 0.01;
      },
      dispose() {
        lettering.stop();
        textTex.dispose();
      },
    };
  },
};
