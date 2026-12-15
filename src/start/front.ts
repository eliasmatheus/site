/**
 * The Start's front pass (src/start/main.ts draws it over the painted plateau): the coast at
 * night and its launch, the path, the traveller and the plateau's foreground, premultiplied, so
 * the plateau shows where nothing of this covers it. Layers back to front (Astra's handoff of
 * 14/12/2026): the coast with the sky above it, the gold strip of the reflection on the water,
 * the cold steam behind the pad, the pad, the rocket and its jet, the low steam with its warm
 * edge, the path, the traveller, the bush on the path's right edge over him, the plateau's
 * leaves and grass. Then a soft vignette and a fine grain, as the plateau has.
 *
 * Every placement comes from src/start/launch.ts, as uniforms in device px (y down).
 */

/** How far the traveller's own frame reaches below the painting's (his feet are below it). */
export const HERO_EXT = 1.35;

export const FRONT = (iw: number, ih: number): string => `
precision highp float;
uniform sampler2D uHero, uFg, uHero3D;
uniform sampler2D uCoast, uPath, uPad, uRocket, uLight, uSteamB, uSteamF;
uniform float uUse3D, uHeroExp, uPaint, uOnlyHero;
uniform vec2 uHeroRes;
uniform vec2 uFeet;
uniform vec2 uRes;
uniform vec4 uFront;  // offset x, offset y, scale, depth (device px, y down)
uniform vec2 uPar;    // parallax, device px at depth 1
uniform float uTime, uPx, uTopFade;
// The launch (launch.ts): each layer's top left, scale and opacity, in device px.
uniform vec4 uCoastP, uPathP, uPadP;
uniform vec2 uCoastSize, uPathSize;
uniform float uWarm, uBush, uFgA, uLaunchOn;
uniform vec2 uFgShift; // the plateau's foreground moves with the painting as the lens tilts
uniform vec4 uHeroT;   // his feet at A (x, y) and now (z, w)
uniform vec2 uHeroK;   // his scale against A, his opacity
uniform vec4 uRocketP; // x, engine y, height, opacity
uniform vec4 uIgn;     // core, steam, reflection, climb
uniform vec2 uRefl;    // the reflection's top and bottom (px)
const vec2 IMG = vec2(${iw}.0, ${ih}.0);
const float EXT = ${HERO_EXT};

float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

vec2 toImg(vec2 screen, vec4 l, float depth) { return (screen - l.xy - uPar * depth) / l.z; }
vec2 tex(vec2 img) { return vec2(img.x / IMG.x, 1.0 - img.y / IMG.y); }
bool inside(vec2 img) { return img.x >= 0.0 && img.y >= 0.0 && img.x <= IMG.x && img.y <= IMG.y; }
/** The traveller's own frame: the painting's, longer at the bottom. */
vec2 texH(vec2 img) { return vec2(img.x / IMG.x, 1.0 - img.y / (IMG.y * EXT)); }
bool insideH(vec2 img) { return img.x >= 0.0 && img.y >= 0.0 && img.x <= IMG.x && img.y <= IMG.y * EXT; }

/**
 * A layer (premultiplied) at its place: p = top left, scale, opacity; size in its px. Sampled
 * everywhere and masked after: a texture read inside a branch that changes from pixel to pixel
 * picks a wrong mip level at the edge, a line around the layer.
 */
vec4 layer(sampler2D t, vec2 screen, vec4 p, vec2 size) {
  vec2 img = (screen - p.xy) / p.z;
  vec4 c = texture2D(t, vec2(img.x / size.x, 1.0 - img.y / size.y));
  float inside = step(0.0, img.x) * step(0.0, img.y) * step(img.x, size.x) * step(img.y, size.y);
  return c * inside * p.w;
}
/** A cell of the light atlas (512 by 1024, no mips): its rect, from the top left. */
vec4 atlas(vec2 uv, vec4 rect) {
  float inside = step(0.0, uv.x) * step(0.0, uv.y) * step(uv.x, 1.0) * step(uv.y, 1.0);
  // Kept two texels inside the cell: its neighbours never bleed in.
  vec2 px = clamp(rect.xy + uv * rect.zw, rect.xy + 2.0, rect.xy + rect.zw - 2.0);
  return texture2D(uLight, vec2(px.x / 512.0, 1.0 - px.y / 1024.0)) * inside;
}
vec4 over(vec4 acc, vec4 src) { return src + acc * (1.0 - src.a); }
/** Light added the way a screen blend adds it, premultiplied. */
vec4 screenOn(vec4 acc, vec3 light) { return vec4(acc.rgb + light * (1.0 - acc.rgb), max(acc.a, max(light.r, max(light.g, light.b)))); }

void main() {
  vec2 screen = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec4 acc = vec4(0.0);

  if (uLaunchOn > 0.5) {
    // 1. The coast, and above its top the night going on: its top row, deeper with height, and
    // fixed points of stars (no texture more).
    if (uCoastP.w > 0.001) {
      vec2 img = (screen - uCoastP.xy) / uCoastP.z;
      vec2 uv = vec2(img.x / uCoastSize.x, 1.0 - img.y / uCoastSize.y);
      vec3 c = texture2D(uCoast, uv).rgb;
      // Above its top edge (the sampler clamps to that row there), deeper with height.
      c *= img.y < 0.0 ? exp(img.y / (uCoastSize.y * 0.5)) : 1.0;
      // Stars over the sky only: the dark, blue, top part.
      float sky = smoothstep(0.42, 0.3, img.y / uCoastSize.y);
      vec2 cell = floor(screen / (3.0 * uPx));
      float star = step(0.9975, h1(cell)) * (0.35 + 0.65 * h1(cell + 7.1));
      c += vec3(0.85, 0.9, 1.0) * star * sky * 0.55;
      // The dusk's amber at B, the night's blue at C.
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      vec3 warm = c * vec3(1.32, 0.98, 0.72) + vec3(0.09, 0.04, 0.0) * (1.0 - l) * sky;
      c = mix(c, warm, uWarm);
      acc = vec4(c * uCoastP.w, uCoastP.w);
    }
    // The pad's foot on the screen (its bottom centre) and its size.
    vec2 padSize = vec2(768.0, 512.0) * uPadP.z;
    vec2 padFoot = uPadP.xy + vec2(padSize.x * 0.5, padSize.y * 0.975);
    float core = uIgn.x;
    // 2. The gold strip of the reflection, down the water from the pad: two passes, wide and narrow.
    // From the water's edge below the pad to the near shore at most (reflection in launch.ts):
    // never over the dry beach or the leaves in front. Faded over its last tenth.
    if (uIgn.z > 0.001 && uRefl.y > uRefl.x + 1.0) {
      float len = uRefl.y - uRefl.x;
      float onWater = 1.0 - smoothstep(uRefl.y - len * 0.1, uRefl.y, screen.y);
      for (int k = 0; k < 2; k++) {
        float wide = k == 0 ? 1.6 : 0.65;
        float wdt = padSize.y * 0.45 * wide;
        vec2 uv = vec2((screen.x - padFoot.x) / wdt + 0.5, (screen.y - uRefl.x) / len);
        vec4 r = atlas(uv, vec4(0.0, 0.0, 256.0, 512.0));
        acc = screenOn(acc, r.rgb * (k == 0 ? 0.45 : 0.9) * uCoastP.w * onWater);
      }
    }
    // 3. The cold steam behind the pad, opening to the left.
    if (uIgn.y > 0.001) {
      float s = mix(0.45, 1.0, uIgn.y);
      float wdt = padSize.x * 1.55 * s;
      vec2 size = vec2(1024.0, 384.0);
      float k = wdt / size.x;
      vec2 at = vec2(padFoot.x - wdt * 0.5 - padSize.x * 0.3 * uIgn.y, padFoot.y - 370.0 * k);
      acc = over(acc, layer(uSteamB, screen, vec4(at, k, uIgn.y * uCoastP.w), size));
    }
    // 4. The pad: towers, flag, fixed lights.
    acc = over(acc, layer(uPad, screen, uPadP, vec2(768.0, 512.0)));
    // 5. The rocket and its jet, the jet's halo.
    if (uRocketP.w > 0.001 && uRocketP.z > 0.5) {
      float h = uRocketP.z;
      vec4 rp = vec4(uRocketP.x - h * 0.1, uRocketP.y - h, h / 640.0, uRocketP.w);
      if (core > 0.001) {
        float jh = h * (0.55 + 1.1 * uIgn.w) * core;
        vec2 uv = vec2((screen.x - uRocketP.x) / (jh * 0.5) + 0.5, (screen.y - uRocketP.y) / max(jh, 1.0));
        acc = screenOn(acc, atlas(uv, vec4(256.0, 0.0, 256.0, 512.0)).rgb * core * uRocketP.w);
      }
      acc = over(acc, layer(uRocket, screen, rp, vec2(128.0, 640.0)));
    }
    if (core > 0.001) {
      float hs = padSize.y * (0.9 + 0.6 * uIgn.w) * core;
      vec2 uv = (screen - vec2(uRocketP.x, uRocketP.y)) / hs + 0.5;
      acc = screenOn(acc, atlas(uv, vec4(0.0, 512.0, 512.0, 512.0)).rgb * core * 0.9 * uCoastP.w);
    }
    // 6. The low steam over the towers' feet, opening to the right.
    if (uIgn.y > 0.001) {
      float s = mix(0.5, 1.0, uIgn.y);
      float wdt = padSize.x * 1.35 * s;
      vec2 size = vec2(1024.0, 384.0);
      float k = wdt / size.x;
      vec2 at = vec2(padFoot.x - wdt * 0.5 + padSize.x * 0.22 * uIgn.y, padFoot.y - 250.0 * k);
      acc = over(acc, layer(uSteamF, screen, vec4(at, k, uIgn.y * uCoastP.w), size));
    }
    // 7. The path.
    acc = over(acc, layer(uPath, screen, uPathP, uPathSize));
  }

  // 8. The traveller (what he adds, premultiplied, kept for ?silhouette): where the painting
  // draws him at A, then smaller, his feet on the path.
  vec4 heroOut = vec4(0.0);
  vec2 heroScreen = uHeroT.xy + (screen - uHeroT.zw) / max(uHeroK.x, 1e-3);
  vec2 heroImg = toImg(heroScreen, uFront, uFront.w);
  if (uHeroK.y > 0.001) {
    if (uUse3D > 0.5) {
      // Rendered in the painting's own frame: linear light, filmic curve, then sRGB.
      if (insideH(heroImg)) {
        vec4 h = texture2D(uHero3D, texH(heroImg));
        if (h.a > 0.001) {
          // Painted like the rest: a small Kuwahara (each pixel takes the calmest corner).
          vec2 px = 1.0 / uHeroRes;
          vec2 uv = texH(heroImg);
          vec4 best = h; float minVar = 1e9;
          for (int k = 0; k < 4; k++) {
            vec2 dir = vec2(k == 1 || k == 3 ? 1.0 : -1.0, k >= 2 ? 1.0 : -1.0);
            vec4 m = vec4(0.0); vec3 s2 = vec3(0.0);
            for (int j = 0; j <= 2; j++) for (int i = 0; i <= 2; i++) {
              vec4 c = texture2D(uHero3D, uv + vec2(float(i), float(j)) * dir * px * uPaint);
              m += c; s2 += c.rgb * c.rgb;
            }
            m /= 9.0; s2 /= 9.0;
            vec3 v = abs(s2 - m.rgb * m.rgb);
            float var = v.r + v.g + v.b;
            if (var < minVar) { minVar = var; best = m; }
          }
          h = best;
          vec3 c = h.rgb / max(h.a, 1e-3) * uHeroExp;
          c = clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0);
          c = pow(c, vec3(1.0 / 2.2));
          // Into the painting's air: warmer, the blacks lifted a little towards the dusk.
          c = c * vec3(1.0, 0.93, 0.86) + vec3(0.035, 0.025, 0.04) * (1.0 - c);
          heroOut = vec4(c * h.a, h.a) * uHeroK.y;
        }
      }
    } else {
      // The painted one, breathing (the chest rises: a stretch up from the feet).
      vec2 img = uFeet + (heroImg - uFeet) / vec2(1.0, 1.0 + 0.0035 * sin(uTime * 1.5));
      if (inside(img)) heroOut = texture2D(uHero, tex(img)) * uHeroK.y;
    }
    // The bush on the path's right edge, in front of him once he walks behind it.
    vec4 bush = layer(uPath, screen, uPathP, uPathSize);
    float behind = uBush >= 0.0 && uLaunchOn > 0.5 ? step(uBush, screen.x) : 0.0;
    heroOut *= 1.0 - bush.a * behind;
    acc = over(acc, heroOut);
  }

  // 9. The plateau's foreground, nearest: leaves and grass in the wind.
  if (uFgA > 0.001) {
    vec2 fgImg = toImg(screen - uFgShift, uFront, uFront.w * 1.6);
    // On phones the land starts below the sky. Anchor the crown to the viewport
    // instead, with just the outer branches reaching past the navigation.
    bool canopy = uTopFade > 0.5 && screen.y < 0.32 * uRes.y;
    if (canopy) {
      fgImg = vec2(305.0, 24.0) + (screen - uFgShift - uPar * 1.6) / (0.46 * uPx);
    }
    float tree = (1.0 - smoothstep(60.0, 380.0, fgImg.y)) * smoothstep(80.0, 500.0, fgImg.x);
    float grass = smoothstep(900.0, 620.0, fgImg.y) * smoothstep(560.0, 900.0, fgImg.y + 300.0);
    float sway = tree * 3.0 + grass * 2.0;
    fgImg += sway * vec2(
      sin(uTime * 1.3 + fgImg.y * 0.02 + fgImg.x * 0.011) + 0.5 * sin(uTime * 2.9 + fgImg.x * 0.05),
      0.4 * cos(uTime * 1.1 + fgImg.x * 0.017));
    if (inside(fgImg)) {
      vec4 f = texture2D(uFg, tex(fgImg));
      if (fgImg.y < 420.0 && fgImg.x < 900.0) {
        // Recover leaf edges from the next mip levels, keeping colour premultiplied.
        vec4 soft = texture2D(uFg, tex(fgImg), 2.0);
        float alpha = smoothstep(0.10, 0.90, f.a);
        vec3 pigment = f.rgb / max(f.a, 0.01);
        vec3 nearby = soft.rgb / max(soft.a, 0.01);
        f = vec4(clamp(pigment + 0.65 * (pigment - nearby), 0.0, 1.0) * alpha, alpha);
      }
      if (canopy) f *= 0.7 * (1.0 - smoothstep(110.0, 250.0, fgImg.y));
      else if (uTopFade > 0.5) f *= smoothstep(480.0, 560.0, fgImg.y);
      f *= uFgA;
      acc = over(acc, f);
      heroOut *= 1.0 - f.a;
    }
  }
  if (uOnlyHero > 0.5) {
    gl_FragColor = heroOut;
    return;
  }

  // Finish, as the plateau's: a soft vignette and a fine grain, where this pass draws.
  vec2 c = gl_FragCoord.xy / uRes - 0.5;
  acc.rgb *= mix(1.0, 0.7, smoothstep(0.3, 0.85, length(c * vec2(uRes.x / uRes.y, 1.0)) / max(uRes.x / uRes.y, 1.0) * 1.3));
  acc.rgb += (h1(gl_FragCoord.xy + fract(uTime * 7.0)) - 0.5) * 0.03 * acc.a;
  gl_FragColor = acc;
}`;
