/**
 * The Start's front pass (src/start/main.ts draws it over the plateau and the coast): the path,
 * the traveller, the bush on the path's right edge over him and the plateau's grass and rocks,
 * premultiplied, so what lies behind shows where nothing of this covers it. The coast and the
 * launch are src/start/coast3d.ts; the vignette, the grain and the colour, the finish's.
 *
 * Every placement comes from src/start/launch.ts, as uniforms in device px (y down).
 */

/** How far the traveller's own frame reaches below the painting's (his feet are below it). */
export const HERO_EXT = 1.35;

export const FRONT = (iw: number, ih: number): string => `
precision highp float;
uniform sampler2D uHero, uFg, uHero3D;
uniform sampler2D uPath;
uniform float uUse3D, uHeroExp, uPaint, uOnlyHero;
uniform vec2 uHeroRes;
uniform vec2 uFeet;
uniform vec2 uRes;
uniform vec4 uFront;  // offset x, offset y, scale, depth (device px, y down)
uniform vec2 uPar;    // parallax, device px at depth 1
uniform float uTime, uPx, uTopFade;
// The path (launch.ts): its top left, scale and opacity, in device px.
uniform vec4 uPathP;
uniform vec2 uPathSize;
uniform float uBush, uFgA, uLaunchOn;
uniform vec2 uFgShift; // the plateau's foreground moves with the painting as the lens tilts
// The clearing of the old terrain (main.ts, the plateau's shader): the same front, the same band.
uniform vec4 uLand;
uniform vec2 uClear;
uniform float uSkyOnly, uHorizonY;
uniform vec4 uHeroT;   // his feet at A (x, y) and now (z, w)
uniform vec2 uHeroK;   // his scale against A, his opacity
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
vec4 over(vec4 acc, vec4 src) { return src + acc * (1.0 - src.a); }
void main() {
  vec2 screen = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec4 acc = vec4(0.0);

  if (uLaunchOn > 0.5) {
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

  // 9. The plateau's foreground, nearest: the tree's crown, the grass and the rocks, as the
  // painting has them (Elias, 15/12/2026: the tree stays). Read with its own alpha and its mips,
  // so the leaves keep a soft edge, no halo, no jagged step. A light breeze in the painting's own
  // pixels: nothing at the trunk, a pixel or two at the tips of the branches, so no leaf bends or
  // slides. The grass below sways as before. On a phone the painting's top dissolves into the
  // night above it (main.ts): the crown dissolves with it, one crown and no copy.
  if (uFgA > 0.001) {
    vec2 fgImg = toImg(screen - uFgShift, uFront, uFront.w * 1.6);
    float tips = smoothstep(90.0, 760.0, length(fgImg - vec2(10.0, 170.0)))
      * (1.0 - smoothstep(380.0, 470.0, fgImg.y));
    vec2 breeze = vec2(
      sin(uTime * 0.8 + fgImg.x * 0.004 + fgImg.y * 0.003) + 0.35 * sin(uTime * 1.7 + fgImg.x * 0.009),
      0.45 * sin(uTime * 0.7 + fgImg.x * 0.005));
    float grass = smoothstep(900.0, 620.0, fgImg.y) * smoothstep(470.0, 560.0, fgImg.y);
    vec2 at = fgImg + tips * 1.8 * breeze + grass * 2.0 * vec2(
      sin(uTime * 1.3 + fgImg.y * 0.02 + fgImg.x * 0.011) + 0.5 * sin(uTime * 2.9 + fgImg.x * 0.05),
      0.4 * cos(uTime * 1.1 + fgImg.x * 0.017));
    if (inside(at)) {
      vec4 f = texture2D(uFg, tex(at));
      f *= 1.0 - uTopFade * smoothstep(240.0, 0.0, fgImg.y);
      // Down the path it goes with the old terrain behind it, under the same mist: its keyed
      // blocks have straight edges that only matched the plateau, never shown against the mist.
      float junction = uLand.y + 400.0 * uLand.z;
      float clearAt = uClear.x - max(0.0, uHorizonY - junction) - 2.0 * uClear.y;
      f *= 1.0 - uSkyOnly * smoothstep(clearAt - uClear.y * 1.5, clearAt + uClear.y * 0.5, screen.y);
      f *= uFgA;
      acc = over(acc, f);
      heroOut *= 1.0 - f.a;
    }
  }
  if (uOnlyHero > 0.5) {
    gl_FragColor = heroOut;
    return;
  }

  // The vignette, the grain and the colour are the finish's, once, over everything (main.ts).
  gl_FragColor = acc;
}`;
