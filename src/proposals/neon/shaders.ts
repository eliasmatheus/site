// Custom GLSL shaders for LOAD PATH (/proposals/neon/).
// 1. Grazing optical particle field (morphs smoothly across all 5 acts).
// 2. Architectural cast-concrete monolith with sodium-gold Fresnel rim lighting.
// 3. Real-time Boussinesq subsurface stress-bulb and SPT soil strata shader.
// 4. World-space Retrofit Morph shader for 2021 <-> 2026 live structural transformation.

export const PARTICLE_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uScroll;
  uniform float uClickPhase;
  uniform float uPixelRatio;
  uniform vec2 uPointer;
  uniform float uReduced;

  attribute vec3 aRingPos;
  attribute vec3 aStrataPos;
  attribute vec3 aDesertPos;
  attribute vec3 aLatticePos;
  attribute vec3 aCanopyPos;
  attribute float aSeed;
  attribute float aSize;

  varying float vLum;
  varying float vWarmth;
  varying float vAlpha;

  float smoothBand(float x, float a, float b) {
    return smoothstep(a, b, x);
  }

  void main() {
    float motion = 1.0 - uReduced;
    float t = uTime * motion;

    // Smooth blend weights between the 5 narrative states of the single particle field.
    float wStrata = smoothBand(uScroll, 0.14, 0.28) * (1.0 - smoothBand(uScroll, 0.42, 0.54));
    float wDesert = smoothBand(uScroll, 0.44, 0.55) * (1.0 - smoothBand(uScroll, 0.64, 0.74));
    float wCanopy = smoothBand(uScroll, 0.74, 0.92);
    float wRing = max(0.0, 1.0 - smoothBand(uScroll, 0.12, 0.28));

    // Ring orbital drift (backlit dust quality echoing Saturn rings).
    float ringAngle = t * (0.08 + aSeed * 0.09);
    float cs = cos(ringAngle);
    float sn = sin(ringAngle);
    vec3 ring = vec3(
      aRingPos.x * cs - aRingPos.z * sn,
      aRingPos.y + sin(t * 0.7 + aSeed * 6.2831) * 0.045 * motion,
      aRingPos.x * sn + aRingPos.z * cs
    );

    // Subsurface soil mineral dust suspended in depth strata.
    vec3 strata = aStrataPos;
    strata.y += sin(t * 0.35 + aSeed * 12.0) * 0.05 * motion;

    // Act III -> IV: wind-swept desert sand snapping into an ordered 3D code lattice on The Click.
    vec3 desert = aDesertPos;
    desert.x += sin(t * 0.9 + aSeed * 19.0 + desert.z * 0.6) * 0.22 * motion;
    desert.y += cos(t * 0.6 + aSeed * 11.0) * 0.07 * motion;

    vec3 lattice = aLatticePos;
    lattice.y += sin(t * 1.1 + lattice.x * 1.4 + lattice.z * 1.4) * 0.03 * motion;
    vec3 clickMorphed = mix(desert, lattice, uClickPhase);

    // Act V: ascending constellation of architectural / AI reasoning nodes.
    vec3 canopy = aCanopyPos;
    canopy.y += sin(t * 0.5 + aSeed * 8.0) * 0.08 * motion;

    // Normalize weights cleanly across intermediate regions.
    float totalW = wRing + wStrata + wDesert + wCanopy + 0.0001;
    vec3 pos = (
      ring * wRing +
      strata * wStrata +
      clickMorphed * wDesert +
      canopy * wCanopy
    ) / totalW;

    // Gentle optical response to pointer position.
    pos.x += uPointer.x * (0.28 * wRing + 0.14 * wCanopy) * (0.4 + aSeed);
    pos.y += uPointer.y * (0.18 * wRing + 0.12 * wCanopy) * (0.4 + aSeed);

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    // Grazing backlit illumination: particles near the grazing light azimuth flare warmly.
    vec2 lightDir = normalize(vec2(0.75 + uPointer.x * 0.35, 0.32 + uPointer.y * 0.25));
    float grazing = clamp(dot(normalize(pos.xz + vec2(0.001)), lightDir) * 0.5 + 0.5, 0.0, 1.0);
    float ringFlare = pow(grazing, 2.6) * wRing;

    vLum = 0.42 + 0.58 * ringFlare + 0.38 * uClickPhase * wDesert + 0.3 * wCanopy;
    vWarmth = clamp(0.62 * wRing + 0.85 * uClickPhase * wDesert + 0.45 * wCanopy + 0.2 * aSeed, 0.0, 1.0);
    vAlpha = (0.34 + 0.58 * pow(grazing, 1.8) * wRing + 0.45 * wDesert + 0.5 * wCanopy + 0.24 * wStrata);

    float distScale = 22.0 / max(1.8, -mvPos.z);
    gl_PointSize = clamp(aSize * distScale * uPixelRatio * (1.0 + ringFlare * 0.9), 1.2, 11.0);
  }
`;

export const PARTICLE_FRAG = /* glsl */ `
  varying float vLum;
  varying float vWarmth;
  varying float vAlpha;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float r = length(uv);
    if (r > 0.5) discard;

    // Sharp bright core with soft optical halo (film/lens micro-bokeh).
    float core = smoothstep(0.5, 0.04, r);
    float halo = pow(max(0.0, 1.0 - r * 2.0), 2.4);

    vec3 coolMineral = vec3(0.45, 0.72, 0.85);
    vec3 warmSodium = vec3(0.95, 0.74, 0.39);
    vec3 chalk = vec3(0.95, 0.92, 0.88);

    vec3 col = mix(coolMineral, warmSodium, vWarmth);
    col = mix(col, chalk, pow(halo, 2.0) * 0.55);

    gl_FragColor = vec4(col * vLum, core * vAlpha);
  }
`;

export const MONOLITH_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uReduced;

  varying vec3 vNormalW;
  varying vec3 vPosW;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vPosW = worldPos.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

export const MONOLITH_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uLightDir;
  uniform float uOpacity;
  uniform float uReduced;

  varying vec3 vNormalW;
  varying vec3 vPosW;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    vec3 N = normalize(vNormalW);
    vec3 V = normalize(cameraPosition - vPosW);
    vec3 L = normalize(uLightDir);

    // Architectural cast-concrete formwork bands and micro-grain.
    float grain = noise(vPosW.xy * 11.0 + vPosW.zy * 7.0) * 0.5 + noise(vPosW.xz * 29.0) * 0.5;
    float formworkLine = smoothstep(0.96, 1.0, abs(sin(vPosW.y * 6.5)));

    float ndl = max(dot(N, L), 0.0);
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.1);

    // Basalt architectural concrete base.
    vec3 baseCol = vec3(0.075, 0.086, 0.106) * (0.86 + 0.28 * grain);
    baseCol *= (1.0 - formworkLine * 0.22);

    // Subtle brass datum line etched into the monolith center.
    float datumEtch = smoothstep(0.018, 0.002, abs(vPosW.x));
    float scanGlow = smoothstep(0.18, 0.0, abs(vPosW.y - sin(uTime * 0.35 * (1.0 - uReduced)) * 1.45));

    vec3 warmKey = vec3(0.92, 0.68, 0.33);
    vec3 coolFill = vec3(0.32, 0.52, 0.66);

    vec3 col = baseCol * (0.45 + 0.95 * ndl);
    col += coolFill * max(dot(N, normalize(vec3(-0.7, 0.2, 0.5))), 0.0) * 0.14;
    col += warmKey * fresnel * (0.68 + 0.35 * ndl);
    col += warmKey * datumEtch * (0.45 + 0.65 * scanGlow);

    gl_FragColor = vec4(col, uOpacity);
  }
`;

// Real-time Boussinesq subsurface stress-bulb & SPT soil strata shader for Act II (Load Path).
export const STRESS_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const STRESS_FRAG = /* glsl */ `
  uniform float uWidthNorm;     // B in meters (0.8..3.2)
  uniform float uDepthNorm;     // D in meters (0.6..3.5)
  uniform float uRatio;         // applied q / allowable sigma (<=1 safe, >1 failing)
  uniform float uState;         // 0 = fail, 1 = over, 2 = sweet spot
  uniform float uTime;
  uniform float uOpacity;
  uniform float uReduced;

  varying vec2 vUv;

  void main() {
    // Map plane UV to physical cross-section coordinates: x in [-3.4, 3.4] m, z in [0, 4.8] m depth.
    float x = (vUv.x - 0.5) * 6.8;
    float z = (1.0 - vUv.y) * 4.8;

    // SPT soil strata bands matching SP1 boring (0..1m N=4..6, 1..2m N=6..9, 2..3m N=9..21 firm transition, 3..4.8m N=21..23 firm).
    float strataLine =
      smoothstep(0.025, 0.0, abs(z - 1.0)) +
      smoothstep(0.025, 0.0, abs(z - 2.0)) +
      smoothstep(0.025, 0.0, abs(z - 3.0)) +
      smoothstep(0.025, 0.0, abs(z - 4.0));

    // Firm stratum highlight around 2.3m - 4.0m.
    float firmZone = smoothstep(1.95, 2.65, z);
    vec3 soilBg = mix(vec3(0.045, 0.052, 0.068), vec3(0.068, 0.088, 0.112), firmZone);

    // Depth below footing base (z >= uDepthNorm).
    float dz = z - uDepthNorm;
    float halfB = uWidthNorm * 0.5;

    // Boussinesq-inspired 2D vertical stress attenuation beneath a square footing.
    float stress = 0.0;
    if (dz > -0.04) {
      float zEff = max(0.08, dz + 0.12);
      float horiz = max(0.0, abs(x) - halfB * 0.65);
      float r2 = horiz * horiz + zEff * zEff;
      float spread = (halfB * halfB) / (r2 + halfB * halfB * 0.55);
      stress = clamp(pow(spread, 1.35) * min(1.85, uRatio * 1.12), 0.0, 1.4);
    }

    // Topographic iso-stress contour rings.
    float pulse = sin(uTime * 2.2 * (1.0 - uReduced)) * 0.03;
    float contourField = stress * 6.5 - pulse * (uState < 0.5 ? 2.5 : 0.4);
    float rings = smoothstep(0.86, 0.98, abs(sin(contourField * 3.14159))) * smoothstep(0.08, 0.35, stress);

    vec3 failCol = vec3(0.88, 0.31, 0.22);
    vec3 overCol = vec3(0.37, 0.64, 0.78);
    vec3 sweetCol = vec3(0.92, 0.69, 0.31);

    vec3 stateCol = uState < 0.5 ? failCol : (uState < 1.5 ? overCol : sweetCol);

    // Subtle vertical excavation trench shadow above footing.
    float inPit = step(abs(x), halfB + 0.3) * step(z, uDepthNorm);
    soilBg = mix(soilBg, vec3(0.025, 0.03, 0.04), inPit * 0.65);

    // Shoring walls appear below 2.0 m excavation depth!
    float shoringVisible = step(2.01, uDepthNorm);
    float wallEdge = smoothstep(0.06, 0.01, abs(abs(x) - (halfB + 0.32))) * step(z, uDepthNorm + 0.25) * shoringVisible;

    vec3 col = soilBg;
    col += vec3(0.32, 0.46, 0.58) * strataLine * 0.22;
    col += stateCol * stress * 0.52;
    col += mix(stateCol, vec3(0.98, 0.94, 0.86), 0.4) * rings * 0.65;
    col += vec3(0.85, 0.66, 0.35) * wallEdge * 0.75;

    // Soft vignette edge fade so the cross-section floats effortlessly inside the dark 3D void.
    float edgeX = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
    float edgeY = smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.92, vUv.y);
    float alpha = edgeX * edgeY * uOpacity * (0.42 + stress * 0.58 + strataLine * 0.3 + wallEdge * 0.5);

    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.96));
  }
`;

// World-space Retrofit Clipping Shader for Act IV (2021 <-> 2026 live refactoring).
export const RETROFIT_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vNormalW;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const RETROFIT_FRAG = /* glsl */ `
  uniform float uSplitX;    // World X position of the draggable retrofit glass plane
  uniform float uSide;      // -1.0 = visible on 2021 side (left), +1.0 = visible on 2026 side (right)
  uniform vec3 uColor;
  uniform vec3 uRimColor;
  uniform float uOpacity;

  varying vec3 vWorldPos;
  varying vec3 vNormalW;

  void main() {
    float delta = (vWorldPos.x - uSplitX) * uSide;
    if (delta < 0.0) discard;

    vec3 N = normalize(vNormalW);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(vec3(0.55, 0.8, 0.45));

    float ndl = max(dot(N, L), 0.0);
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.5);

    // Bright laser-thin cut glow right along the moving retrofit plane!
    float cutGlow = smoothstep(0.24, 0.0, delta);

    vec3 col = uColor * (0.42 + 0.82 * ndl) + uRimColor * fresnel * 0.72;
    col += vec3(0.98, 0.82, 0.48) * cutGlow * 0.9;

    gl_FragColor = vec4(col, uOpacity);
  }
`;
