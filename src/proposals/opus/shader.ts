// The section, in one fragment shader. Every pixel is a point of a vertical cut through the
// ground, in meters. Away from the lamp the cut is an engineering drawing (hatches, contacts);
// inside the lamp's cone it turns into matter (relief, albedo, glints). The ambient uniform turns
// all of it into matter at the end.

export const vertex = /* glsl */ `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

export const MAX_POKES = 6;

export const fragment = /* glsl */ `#version 300 es
precision highp float;
out vec4 outColor;

uniform vec2 uRes;
uniform vec2 uCam;      // camera center, world meters
uniform float uVH;      // view height, meters
uniform float uTime;
uniform vec3 uLamp;     // lamp world x, y and intensity
uniform float uAmb;     // 0: drawing, 1: all matter
uniform float uVel;     // camera vertical speed, m/s (motion blur)
uniform float uStake;   // survey stake visibility
uniform float uClick;   // hard band glow
uniform float uCrt;     // fossil screen glow
uniform float uMotion;  // 0 with reduced motion
uniform vec4 uPoke[${MAX_POKES}]; // x, y, start time, kind (1 sand, 2 hard)

const float PI = 3.14159265;
float aaLine(float d, float px, float w) { return 1.0 - smoothstep(w * px * 0.5, (w * 0.5 + 1.0) * px, d); }

// ---------- noise ----------
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash12(i), b = hash12(i + vec2(1, 0)), c = hash12(i + vec2(0, 1)), d = hash12(i + vec2(1, 1));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 3; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return s / 0.875;
}
// Distance to the nearest cell edge (cracks).
float cracks(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  float d1 = 8.0, d2 = 8.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(x, y);
    vec2 o = hash22(i + g);
    float d = length(g + o - f);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
  }
  return d2 - d1;
}

// ---------- layout ----------
// Contacts between layers (world y as a function of x).
float bTop(float x)   { return 0.025 * sin(x * 0.9) + 0.015 * vnoise(vec2(x * 3.0, 1.0)); }
float b1(float x)     { return -1.0 + 0.07 * (vnoise(vec2(x * 0.8, 3.0)) - 0.5); }
float b2(float x)     { return -4.0 + 0.04 * (vnoise(vec2(x * 1.3, 5.0)) - 0.5); }
float b3(float x)     { return -4.32 + 0.05 * sin(x * 0.85 + 0.6) + 0.02 * (vnoise(vec2(x * 2.0, 7.0)) - 0.5); }
float b4(float x)     { return -6.6 + 0.16 * (vnoise(vec2(x * 0.5, 9.0)) - 0.5); }
float b5(float x)     { return -10.6 + 0.22 * (vnoise(vec2(x * 0.35, 11.0)) - 0.5) + 0.08 * sin(x * 1.7); }

// The contacts depend on x only: computed once per pixel column sample.
struct Bounds { float top, c1, c2, c3, c4, c5; };
Bounds boundsAt(float x) { return Bounds(bTop(x), b1(x), b2(x), b3(x), b4(x), b5(x)); }
int layerOf(float y, Bounds b) {
  if (y > b.top) return -1;
  if (y > b.c1) return 0;
  if (y > b.c2) return 1;
  if (y > b.c3) return 2;
  if (y > b.c4) return 3;
  if (y > b.c5) return 4;
  return 5;
}

// ---------- signed distances ----------
float sdBox(vec2 p, vec2 c, vec2 h) { vec2 d = abs(p - c) - h; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
float sdRound(vec2 p, vec2 c, vec2 h, float r) { return sdBox(p, c, h - r) - r; }
float sdSeg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h); }

// The footing (2012 to 2019): a column on a sloped pad.
float sdFooting(vec2 p) {
  float col = sdBox(p, vec2(0.0, -8.03), vec2(0.17, 1.12));
  float pad = sdBox(p, vec2(0.0, -9.47), vec2(0.95, 0.18));
  // sloped top of the pad, from the column to the edges
  float t = clamp(abs(p.x) / 0.95, 0.0, 1.0);
  float slopeTop = mix(-9.12, -9.29, smoothstep(0.18, 1.0, t));
  float slope = max(max(p.y - slopeTop, -9.29 - p.y), abs(p.x) - 0.95);
  return min(col, min(pad, slope));
}

// The fossil: a late 90s monitor seen from the front.
const vec2 CRT = vec2(0.0, -12.55);
float sdCrt(vec2 p) {
  float body = sdRound(p, CRT, vec2(0.38, 0.32), 0.05);
  float stand = sdRound(p, CRT + vec2(0.0, -0.37), vec2(0.17, 0.05), 0.015);
  return min(body, stand);
}
float sdScreen(vec2 p) { return sdRound(p, CRT + vec2(0.0, 0.03), vec2(0.29, 0.23), 0.07); }

// ---------- materials ----------
// 1 when a lamination is several pixels thick, 0 when it would alias.
float gFine = 1.0;
struct Mat { vec3 alb; float h; float spec; float hatch; vec3 emit; };

// Laminations of the 2021 to 2026 layer: cross-bedded (tangled) below, planar (straight) above.
float laminaPhase(vec2 p, out float setLine) {
  float top = b1(p.x), bot = b2(p.x);
  float t = clamp((p.y - bot) / (top - bot), 0.0, 1.0);
  float straight = smoothstep(0.2, 0.85, t);
  float setH = 0.42;
  float k = floor(p.y / setH);
  float s = fract(p.y / setH);
  float dir = hash12(vec2(k, 3.0)) > 0.5 ? 1.0 : -1.0;
  float ang = mix(0.55 + 0.25 * hash12(vec2(k, 9.0)), 0.0, straight);
  float trough = 0.35 * sin(p.x * 1.1 + k * 2.3) * (1.0 - straight);
  float q = p.y - dir * ang * (p.x + trough) * (0.6 + 0.4 * s);
  setLine = (1.0 - straight) * (1.0 - smoothstep(0.0, 0.03, min(s, 1.0 - s)));
  return q * 34.0;
}

// ---------- the drawing: cheap, no noise beyond what the pattern needs ----------
vec3 tint(int L) {
  if (L == 0) return vec3(0.18, 0.12, 0.08);
  if (L == 1) return vec3(0.50, 0.43, 0.32);
  if (L == 2) return vec3(0.62, 0.60, 0.56);
  if (L == 3) return vec3(0.74, 0.60, 0.39);
  if (L == 4) return vec3(0.45, 0.24, 0.15);
  return vec3(0.23, 0.22, 0.22);
}

// A repeating line, antialiased in pixels and faded out before it can alias.
float hatchLine(float phase, float period, float px) {
  float f = fract(phase);
  float d = min(f, 1.0 - f) * period;
  return aaLine(d, px, 0.9) * smoothstep(3.0, 7.0, period / px);
}

float hatchAt(int L, vec2 p, float px) {
  if (L == 0) {
    vec2 g = p * vec2(9.0, 14.0); vec2 c = floor(g); vec2 f = fract(g);
    return step(0.55, hash12(c)) * aaLine(abs(f.y - 0.5) / 14.0, px, 0.9) * step(0.2, f.x) * step(f.x, 0.65);
  }
  if (L == 1) {
    float setLine;
    float q = laminaPhase(p, setLine);
    return hatchLine(q / 3.0, 3.0 / 34.0, px) * 0.8 + setLine * 0.6;
  }
  if (L == 2) {
    float per = 1.0 / (12.0 * 1.4142);
    return max(hatchLine((p.x + p.y) * 12.0, per, px), hatchLine((p.x - p.y) * 12.0, per, px));
  }
  if (L == 3) {
    vec2 g = p * 18.0; vec2 c = floor(g); vec2 o = hash22(c);
    float d = length(fract(g) - (0.2 + 0.6 * o)) / 18.0;
    return (1.0 - smoothstep(0.003, 0.003 + px, d)) * step(0.35, hash12(c + 7.0));
  }
  if (L == 4) {
    vec2 g = p * vec2(7.0, 10.0); float row = floor(g.y);
    float fx = fract(g.x + 0.5 * mod(row, 2.0));
    return hatchLine(g.y + 0.5, 0.1, px) * step(0.15, fx) * step(fx, 0.7);
  }
  float q = p.y * cos(0.42) + p.x * sin(0.42);
  return hatchLine(q * 3.0 + 0.35 * sin(p.x * 1.3 + p.y * 0.7), 1.0 / 3.0, px);
}

vec3 emitAt(int L, vec2 p) {
  if (L != 2 || uClick <= 0.0) return vec3(0.0);
  float mid = (b2(p.x) + b3(p.x)) * 0.5;
  float seam = exp(-abs(p.y - mid) * 26.0);
  float flick = 0.85 + 0.15 * sin(uTime * 9.0 + p.x * 3.0);
  return vec3(1.0, 0.78, 0.52) * seam * uClick * 2.2 * flick;
}

Mat material(int L, vec2 p) {
  Mat m; m.spec = 0.0; m.hatch = 0.0; m.emit = vec3(0.0);
  if (L == 0) {            // topsoil, 2026
    float n = fbm(p * 4.0);
    m.alb = mix(vec3(0.13, 0.09, 0.06), vec3(0.22, 0.15, 0.10), n);
    float roots = 1.0 - smoothstep(0.0, 0.012, abs(sin(p.x * 2.6 + fbm(p * 1.7) * 5.0 + p.y * 2.0) * 0.08));
    roots *= smoothstep(-0.9, -0.1, p.y);
    m.alb = mix(m.alb, vec3(0.32, 0.24, 0.16), roots * 0.6);
    m.h = 0.014 * fbm(p * 11.0) + 0.006 * vnoise(p * 45.0) + 0.004 * roots;
    // hatch: short dashes (organic soil)
    vec2 g = p * vec2(9.0, 14.0); vec2 c = floor(g); vec2 f = fract(g);
    float on = step(0.55, hash12(c));
    m.hatch = on * (1.0 - smoothstep(0.03, 0.09, abs(f.y - 0.5))) * step(0.2, f.x) * step(f.x, 0.65);
  } else if (L == 1) {     // laminated silt, 2021 to 2026
    float setLine;
    float q = laminaPhase(p, setLine);
    float lam = fract(q);
    float band = hash12(vec2(floor(q), 1.0));
    m.alb = mix(vec3(0.42, 0.36, 0.27), vec3(0.58, 0.50, 0.37), mix(0.5, band, gFine));
    m.alb = mix(m.alb, vec3(0.30, 0.28, 0.25), step(0.82, band) * 0.6 * gFine);
    float ridge = smoothstep(0.0, 0.18, lam) * (1.0 - smoothstep(0.82, 1.0, lam));
    m.h = 0.0045 * ridge + 0.003 * vnoise(p * 60.0) - 0.006 * setLine;
    m.spec = 0.08;
    float lineQ = fract(q / 3.0);
    m.hatch = (1.0 - smoothstep(0.0, 0.09, min(lineQ, 1.0 - lineQ))) * 0.8 + setLine;
  } else if (L == 2) {     // hard band, 2020
    float n = fbm(p * 7.0);
    m.alb = mix(vec3(0.52, 0.50, 0.47), vec3(0.72, 0.70, 0.66), n);
    float vein = 1.0 - smoothstep(0.0, 0.05, abs(fbm(p * 5.0 + 3.0) - 0.5));
    m.alb = mix(m.alb, vec3(0.88, 0.84, 0.76), vein * 0.5);
    m.h = 0.016 * fbm(p * 16.0) + 0.006 * vein;
    m.spec = 0.35;
    // hatch: dense crossed diagonals (rock)
    float a = fract((p.x + p.y) * 22.0), b = fract((p.x - p.y) * 22.0);
    m.hatch = 1.0 - smoothstep(0.0, 0.12, min(min(a, 1.0 - a), min(b, 1.0 - b)));
  } else if (L == 3) {     // fine sand, 2019 to 2020
    float grain = hash12(floor(p * 140.0));
    float dune = fract((p.y + 0.5 * p.x * (hash12(vec2(floor(p.y / 0.7), 4.0)) > 0.5 ? 1.0 : -1.0)) * 11.0);
    float n = fbm(p * 3.0);
    m.alb = mix(vec3(0.66, 0.53, 0.33), vec3(0.80, 0.67, 0.45), n) * (0.88 + 0.2 * grain);
    m.alb *= 0.94 + 0.06 * smoothstep(0.0, 0.3, dune);
    m.h = 0.004 * grain + 0.004 * vnoise(p * 30.0) + 0.002 * smoothstep(0.0, 0.2, dune);
    m.spec = 0.05;
    // hatch: stipple (sand)
    vec2 g = p * 18.0; vec2 c = floor(g); vec2 o = hash22(c);
    float d = length(fract(g) - (0.2 + 0.6 * o));
    m.hatch = (1.0 - smoothstep(0.05, 0.11, d)) * step(0.35, hash12(c + 7.0));
  } else if (L == 4) {     // stiff clay, 2012 to 2019
    float n = fbm(p * 2.5);
    m.alb = mix(vec3(0.38, 0.19, 0.12), vec3(0.52, 0.29, 0.18), n);
    float cr = cracks(p * 3.2 + vec2(fbm(p * 2.0)));
    float crack = 1.0 - smoothstep(0.0, 0.05, cr);
    m.alb *= 1.0 - 0.55 * crack;
    m.h = 0.01 * fbm(p * 7.0) - 0.012 * crack + 0.003 * vnoise(p * 50.0);
    m.spec = 0.12;
    // hatch: staggered dashes (clay)
    vec2 g = p * vec2(7.0, 10.0); float row = floor(g.y);
    float fx = fract(g.x + 0.5 * mod(row, 2.0));
    m.hatch = (1.0 - smoothstep(0.04, 0.1, abs(fract(g.y) - 0.5))) * step(0.15, fx) * step(fx, 0.7);
  } else {                 // bedrock, late 90s to 2011
    float ang = 0.42;
    float q = p.y * cos(ang) + p.x * sin(ang);
    float fol = fract(q * 9.0 + fbm(p * 1.6) * 2.2);
    float n = fbm(p * 2.2);
    m.alb = mix(vec3(0.16, 0.16, 0.17), vec3(0.30, 0.29, 0.28), n);
    m.alb *= 0.85 + 0.25 * smoothstep(0.2, 0.6, fol);
    m.h = 0.012 * smoothstep(0.0, 0.5, fol) * (1.0 - smoothstep(0.5, 1.0, fol)) + 0.008 * fbm(p * 9.0);
    // mica glints
    float g = hash12(floor(p * 90.0));
    m.spec = 0.25 + 1.6 * step(0.985, g);
  }
  return m;
}

// Concrete of the footing.
Mat concrete(vec2 p) {
  Mat m; m.emit = vec3(0.0);
  float n = fbm(p * 9.0);
  float pore = smoothstep(0.78, 0.86, vnoise(p * 55.0)) * 0.8;
  m.alb = mix(vec3(0.50, 0.49, 0.46), vec3(0.62, 0.61, 0.58), n) * (1.0 - 0.4 * pore);
  m.h = 0.004 * n - 0.004 * pore;
  m.spec = 0.1;
  vec2 g = p * 16.0; vec2 c = floor(g); vec2 o = hash22(c);
  m.hatch = (1.0 - smoothstep(0.04, 0.09, length(fract(g) - o))) * step(0.5, hash12(c + 3.0));
  return m;
}

// ---------- the whole cut at one point ----------
float heightAt(vec2 p, int L, out Mat m) {
  m = material(L, p);
  float h = m.h;
  if (L == 4) {
    float f = sdFooting(p);
    if (f < 0.0) { m = concrete(p); h = 0.03 + m.h; }
    else h -= 0.02 * (1.0 - smoothstep(0.0, 0.03, f));
  }
  if (L == 5) {
    float c = sdCrt(p);
    if (c < 0.0) {
      m.alb = vec3(0.24, 0.23, 0.22) * (0.9 + 0.2 * fbm(p * 20.0));
      m.spec = 0.3;
      h = 0.035 + 0.003 * vnoise(p * 70.0);
      float s = sdScreen(p);
      if (s < 0.0) {
        vec2 q = (p - CRT) / vec2(0.29, 0.23);
        h += 0.02 * (1.0 - dot(q, q) * 0.5);
        m.alb = vec3(0.08, 0.09, 0.1);
        m.spec = 0.9;
      }
    } else {
      h -= 0.025 * (1.0 - smoothstep(0.0, 0.04, c)); // the mold around the fossil
    }
  }
  // pokes: craters in the sand
  for (int i = 0; i < ${MAX_POKES}; i++) {
    vec4 k = uPoke[i];
    if (k.w != 1.0) continue;
    float age = uTime - k.z;
    float r = 0.11 * smoothstep(0.0, 0.35, age);
    float d = length(p - k.xy);
    h -= 0.05 * (1.0 - smoothstep(r * 0.6, r, d));
    h += 0.008 * smoothstep(r * 0.8, r, d) * (1.0 - smoothstep(r, r * 1.4, d));
  }
  return h;
}


vec3 sky(vec2 p, float px) {
  float t = clamp(p.y / 6.0, 0.0, 1.0);
  vec3 c = mix(vec3(0.085, 0.07, 0.06), vec3(0.03, 0.03, 0.04), pow(t, 0.6));
  // stars
  vec2 g = p * 9.0; vec2 cell = floor(g);
  float h = hash12(cell);
  if (h > 0.93) {
    vec2 o = hash22(cell + 5.0);
    float d = length(fract(g) - o) / 9.0;
    float tw = 0.6 + 0.4 * sin(uTime * (1.0 + 3.0 * h) + h * 40.0) * uMotion;
    c += vec3(0.95, 0.9, 0.82) * (1.0 - smoothstep(0.0, px * 1.2, d)) * tw * smoothstep(0.2, 1.5, p.y);
  }
  // distant ridge
  float ridge = 0.32 + 0.12 * fbm(vec2(p.x * 0.18, 2.0)) + 0.05 * sin(p.x * 0.07);
  if (p.y < ridge) c = mix(c, vec3(0.045, 0.04, 0.035), 0.9);
  c += vec3(0.6, 0.35, 0.18) * 0.05 * exp(-max(p.y, 0.0) * 1.2);
  // dawn, at the end
  vec3 dawn = mix(vec3(0.95, 0.62, 0.40), vec3(0.20, 0.22, 0.30), smoothstep(0.0, 5.5, p.y));
  if (p.y < ridge) dawn = vec3(0.16, 0.12, 0.10);
  c = mix(c, dawn, uAmb * 0.85);
  return c;
}

// The survey stake with its flagging tape. Returns color and coverage.
vec4 stake(vec2 p, float px, vec3 lit) {
  vec4 o = vec4(0.0);
  float post = sdBox(p, vec2(0.0, 0.25), vec2(0.032, 0.7));
  float tip = max(sdBox(p, vec2(0.0, -0.5), vec2(0.032, 0.06)), abs(p.x) - 0.032 * clamp((p.y + 0.56) / 0.1, 0.0, 1.0));
  float d = min(post, tip);
  if (d < px) {
    float grain = 0.85 + 0.15 * vnoise(vec2(p.x * 200.0, p.y * 12.0));
    vec3 wood = vec3(0.62, 0.48, 0.30) * grain;
    float side = 0.75 + 0.25 * smoothstep(-0.03, 0.03, p.x);
    o = vec4(wood * side * (0.16 + 1.2 * lit), 1.0 - smoothstep(-px, px, d));
  }
  // tape: a ribbon tied near the top, moving in the wind
  float x0 = 0.032, y0 = 0.86;
  float s = (p.x - x0) / 0.78;
  if (s > 0.0 && s < 1.0) {
    float wind = uTime * 3.2 * uMotion;
    float cy = y0 - 0.1 * s * s + 0.07 * s * sin(s * 6.0 - wind) + 0.015 * sin(s * 15.0 - wind * 1.7) * s;
    float w = 0.042 * (1.0 - 0.4 * s);
    float d2 = abs(p.y - cy) - w;
    float a = 1.0 - smoothstep(-px, px, d2);
    float fold = 0.75 + 0.25 * sin(s * 7.0 - wind + 1.2);
    vec3 tape = vec3(1.0, 0.36, 0.12) * fold;
    o.rgb = mix(o.rgb, tape * (0.35 + 0.9 * lit), a);
    o.a = max(o.a, a);
  }
  return o;
}

vec3 scene(vec2 p, float px, bool hq, Bounds B) {
  int L = layerOf(p.y, B);
  vec3 lampCol = vec3(1.0, 0.86, 0.68);
  vec3 L3 = vec3(uLamp.xy, 0.9);
  vec2 dv = p - uLamp.xy;
  float fall = uLamp.z * exp(-dot(dv, dv) * 0.85);
  float litAmt = clamp(fall + uAmb, 0.0, 1.0);

  if (L < 0) {
    vec3 c = sky(p, px);
    if (uStake > 0.0 && p.x > -0.1 && p.x < 0.95 && p.y < 1.1) {
      vec4 s = stake(p, px, lampCol * fall * 0.9);
      c = mix(c, s.rgb, s.a * uStake);
    }
    // the cut edge of the ground
    c += vec3(0.75, 0.68, 0.58) * aaLine(abs(p.y - B.top), px, 1.4) * 0.5;
    return c;
  }

  // drawing: dark sheet, layer tint, hatches
  vec3 ink = vec3(0.56, 0.52, 0.46);
  vec3 emit = emitAt(L, p);
  float hh = hatchAt(L, p, px);
  vec3 tn = tint(L);
  if (L == 4 && sdFooting(p) < 0.0) {
    vec2 g = p * 16.0; vec2 c = floor(g);
    hh = (1.0 - smoothstep(0.04, 0.09, length(fract(g) - hash22(c)))) * step(0.5, hash12(c + 3.0));
    tn = vec3(0.55);
  }
  if (L == 5 && sdCrt(p) < 0.0) { hh = 0.0; tn = vec3(0.3); }
  vec3 col = vec3(0.045, 0.04, 0.036) + tn * 0.06 + ink * hh * 0.32 + emit * 0.8;
  float drawW = 1.0 - smoothstep(0.03, 0.55, litAmt);

  // matter: only where there is light to see it
  if (litAmt > 0.02) {
    Mat m;
    float h = heightAt(p, L, m);
    vec3 n = vec3(0.0, 0.0, 1.0);
    if (hq && px < 0.012) {
      float e = max(px * 1.5, 0.004);
      Mat tmp;
      float hx = heightAt(p + vec2(e, 0.0), L, tmp);
      float hy = heightAt(p + vec2(0.0, e), L, tmp);
      n = normalize(vec3(-(hx - h) / e, -(hy - h) / e, 1.0));
    }
    vec3 pos = vec3(p, h);
    vec3 ld = normalize(L3 - pos);
    float diff = max(dot(n, ld), 0.0);
    float sp = pow(max(dot(n, normalize(ld + vec3(0.0, 0.0, 1.0))), 0.0), 48.0) * m.spec;
    vec3 sun = normalize(vec3(-0.5, 0.7, 0.6));
    float day = max(dot(n, sun), 0.0);
    vec3 matter = m.alb * (lampCol * diff * fall * 1.35 + vec3(0.025)) + lampCol * sp * fall;
    matter += uAmb * (m.alb * (0.35 + 0.75 * day) * vec3(1.0, 0.95, 0.88) + sp * 0.3);
    matter += emit;
    col = mix(col, matter, 1.0 - drawW);
  }

  // contacts: bold lines in the drawing, fine seams in the matter
  float dc = min(min(abs(p.y - B.c1), abs(p.y - B.c2)), min(abs(p.y - B.c3), abs(p.y - B.c4)));
  float line = aaLine(dc, px, 1.3);
  float uncLine = aaLine(abs(p.y - B.c5), px, 2.2);
  vec3 contactInk = vec3(0.70, 0.64, 0.55);
  col = mix(col, contactInk, line * (0.55 * drawW + 0.12));
  col = mix(col, vec3(0.86, 0.78, 0.66), uncLine * (0.7 * drawW + 0.18));

  // outlines of the footing and the fossil in the drawing
  if (L == 4) col = mix(col, contactInk, aaLine(abs(sdFooting(p)), px, 1.6) * (0.75 * drawW + 0.1));
  if (L == 5) {
    float c = sdCrt(p);
    col = mix(col, contactInk, aaLine(abs(c), px, 1.6) * (0.8 * drawW + 0.1));
    float s = sdScreen(p);
    if (s < 0.0) {
      vec2 q = (p - CRT - vec2(0.0, 0.03)) / vec2(0.29, 0.23);
      float scan = 0.75 + 0.25 * sin((p.y - uTime * 0.05 * uMotion) * 900.0);
      vec3 glow = vec3(0.62, 0.78, 1.0) * (0.35 + 0.65 * (1.0 - dot(q, q) * 0.45)) * scan;
      vec2 cq = p - (CRT + vec2(-0.23, 0.16));
      float cursor = step(abs(cq.x - 0.016), 0.016) * step(abs(cq.y), 0.022) * step(0.5, fract(uTime * 1.1));
      glow += vec3(0.9, 0.95, 1.0) * cursor * 1.4;
      col += glow * uCrt * 0.75 * (1.0 - smoothstep(-0.02, 0.0, s));
    } else if (s < 0.4) {
      col += vec3(0.45, 0.6, 1.0) * uCrt * 0.18 * exp(-s * 9.0);
    }
  }
  // the buried part of the stake
  if (uStake > 0.0 && L == 0 && abs(p.x) < 0.1 && p.y > -0.7) {
    vec4 s = stake(p, px, lampCol * fall * 0.9);
    col = mix(col, s.rgb, s.a * uStake * 0.85);
  }
  // the column through the cut appears only at the end: the load path
  return col;
}

vec3 grains(vec2 p, float px) {
  vec3 add = vec3(0.0);
  for (int i = 0; i < ${MAX_POKES}; i++) {
    vec4 k = uPoke[i];
    if (k.w == 0.0) continue;
    float age = uTime - k.z;
    if (age < 0.0 || age > 2.0) continue;
    if (k.w == 1.0) {
      // sand pouring out of the face
      if (abs(p.x - k.x) > 0.4 || p.y > k.y + 0.1 || p.y < k.y - 2.4) continue;
      for (int j = 0; j < 14; j++) {
        vec2 hsh = hash22(vec2(float(j), float(i) + k.z));
        float t = age - hsh.x * 0.5;
        if (t < 0.0 || t > 1.3) continue;
        vec2 g = k.xy + vec2((hsh.y - 0.5) * 0.14 + (hsh.x - 0.5) * 0.25 * t, -0.03 - 4.9 * t * t);
        float d = length(p - g);
        add += vec3(0.85, 0.7, 0.48) * (1.0 - smoothstep(0.004, 0.004 + px, d)) * (1.0 - t / 1.3);
      }
    } else {
      // sparks off the hard band
      if (age > 0.6 || length(p - k.xy) > 0.6) continue;
      for (int j = 0; j < 12; j++) {
        vec2 hsh = hash22(vec2(float(j) * 1.7, float(i) + k.z));
        float a = PI * (0.05 + 0.9 * hsh.x);
        vec2 dir = vec2(cos(a), sin(a) * 0.9 - 0.15);
        float v = 0.6 + 1.3 * hsh.y;
        vec2 a0 = k.xy + dir * v * age;
        vec2 a1 = k.xy + dir * v * max(age - 0.05, 0.0);
        float d = sdSeg(p, a0, a1);
        add += vec3(1.0, 0.72, 0.4) * (1.0 - smoothstep(0.0, 0.004 + px, d)) * (1.0 - age / 0.6) * 1.6;
      }
      float ring = abs(length(p - k.xy) - age * 0.6);
      add += vec3(1.0, 0.8, 0.55) * (1.0 - smoothstep(0.0, 0.01 + px, ring)) * (1.0 - age / 0.6) * 0.5;
    }
  }
  return add;
}

void main() {
  vec2 frag = gl_FragCoord.xy;
  float px = uVH / uRes.y;
  vec2 p = uCam + (frag - 0.5 * uRes) * px;

  Bounds B = boundsAt(p.x);
  gFine = smoothstep(2.0, 5.0, (1.0 / 34.0) / px);
  vec3 col;
  float blur = clamp(abs(uVel) * 0.012, 0.0, 0.35) * uMotion;
  if (blur > 0.01) {
    col = (scene(p, px, false, B) + scene(p + vec2(0.0, blur), px, false, B) + scene(p - vec2(0.0, blur), px, false, B)) / 3.0;
  } else {
    col = scene(p, px, true, B);
  }
  col += grains(p, px);

  // vignette, tone, grain
  vec2 uv = frag / uRes;
  float vig = smoothstep(1.25, 0.35, length((uv - 0.5) * vec2(uRes.x / uRes.y, 1.0)));
  col *= 0.55 + 0.45 * vig;
  col = col / (1.0 + col * 0.35);
  col = pow(col, vec3(0.92));
  float g = hash12(frag + fract(uTime * 7.0) * 100.0) - 0.5;
  col += g * 0.022;
  outColor = vec4(col, 1.0);
}
`;
