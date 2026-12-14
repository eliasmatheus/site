/**
 * The Earth departure's one full-screen program (WebGL1): the planet in close orbit, its thin
 * atmosphere and the Sun grazing the limb. The stars are the Horizon's catalogue, drawn after
 * it (../horizon/starfield.ts), and the ship goes on a 2D canvas on top (../ship.ts).
 *
 * Per pixel: the ray from the camera meets the sphere or misses it. On the sphere, the map
 * (NASA's Blue Marble, cropped to the part of the world the shot can see, texture.ts): the
 * clear ground in its colour, the clouds in its alpha (as clear sky), lit by the Sun with a soft terminator,
 * a glint on open water and a blue haze growing to the limb. Off it, the atmosphere's thin
 * rim, brighter towards the Sun, and the warm glow where the Sun sits just past the limb. No
 * flare streak: that belongs to the ringed planet.
 */
export const VERTEX = `
attribute vec2 p;
void main(){ gl_Position = vec4(p, 0.0, 1.0); }`;

export const UNIFORMS = [
  'uRes',
  'uCam',
  'uFw',
  'uRt',
  'uUp',
  'uFov',
  'uSun',
  'uGlow',
  'uSpin',
  'uMap',
  'uLon',
  'uLat',
] as const;
export type Uniform = (typeof UNIFORMS)[number];

export const FRAGMENT = `
precision highp float;
uniform vec2 uRes;
uniform vec3 uCam, uFw, uRt, uUp, uSun;
/** Where the warm glow sits on the limb (frame.ts, glow). */
uniform vec3 uGlow;
uniform float uFov, uSpin;
uniform sampler2D uMap;
/** The map's extent, radians: longitude west to east, latitude top to bottom. */
uniform vec2 uLon, uLat;

/** Open water, lit: the keyframe's steel blue (#1B4D7A), linear. */
const vec3 OCEAN = vec3(0.009, 0.05, 0.12);
/** Clouds a soft grey, not paper white: they catch light but never outshine the limb. */
const vec3 CLOUD = vec3(0.5, 0.52, 0.56);
const vec3 RIM = vec3(0.42, 0.66, 1.0);
const vec3 WARM = vec3(1.0, 0.82, 0.55);
/** How dark the night side gets, and where it turns (dot with the glow's direction). */
const float NIGHT = 0.3;
const vec2 DUSK = vec2(-0.1, 0.9);
/** The keyframe's #F0D296 glow on the limb, deeper where it is thick. */
const vec3 AMBER = vec3(1.0, 0.68, 0.32);

/**
 * The map at a point of the sphere: rgb the ground (sRGB), a the clear sky (1 less the
 * clouds; texture.ts). Past the map's edge
 * (never in shot, frame.test.ts) it is open ocean without clouds.
 */
vec4 surface(vec3 n) {
  float lat = asin(clamp(n.y, -1.0, 1.0));
  float lon = atan(-n.z, n.x) + uSpin;
  vec2 uv = vec2((lon - uLon.x) / (uLon.y - uLon.x), (uLat.x - lat) / (uLat.x - uLat.y));
  vec2 e = min(uv, 1.0 - uv);
  float inside = smoothstep(0.0, 0.02, min(e.x, e.y));
  vec4 t = texture2D(uMap, clamp(uv, 0.0, 1.0));
  return mix(vec4(0.05, 0.04, 0.25, 1.0), t, inside);
}

void main(){
  vec2 s = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  vec3 rd = normalize(uFw + uRt * s.x * uFov + uUp * s.y * uFov);
  vec3 ro = uCam;
  float b = dot(ro, rd);
  float c = dot(ro, ro) - 1.0;
  float h = b * b - c;
  // Deep space is not pure black: the keyframe's #05070B.
  vec3 col = vec3(0.00022, 0.00035, 0.0007);
  // Closest pass of the ray to the centre: the atmosphere's height there.
  float tc = max(-b, 0.0);
  vec3 m = ro + rd * tc;
  float hd = length(m);
  vec3 mn = m / max(hd, 1e-4);
  float toGlow = dot(mn, uGlow);

  if (h > 0.0 && -b - sqrt(h) > 0.0) {
    vec3 n = normalize(ro + rd * (-b - sqrt(h)));
    vec4 t = surface(n);
    vec3 g = pow(t.rgb, vec3(2.2));
    // The map's ocean is a flat navy: open water (blue over red, little green) takes the
    // keyframe's steel blue instead, a little lighter where the map has shallows.
    float water = smoothstep(0.02, 0.08, t.b - t.r) * smoothstep(0.3, 0.16, t.g);
    g = mix(g, OCEAN * (0.8 + 2.5 * t.g), water);
    // The land a little quieter than the map, like the film's grade.
    float l = dot(g, vec3(0.2126, 0.7152, 0.0722));
    g = mix(vec3(l), g, 0.95);
    // Thinner than the map's, so the land shows through, never a white sheet.
    float cloud = smoothstep(0.08, 1.0, 1.0 - t.a) * 0.62;
    float ndl = dot(n, uSun);
    // A soft terminator, warmer where the light grazes.
    float day = smoothstep(-0.25, 0.3, ndl);
    vec3 light = mix(vec3(1.0, 0.8, 0.62), vec3(0.98, 0.98, 1.0), smoothstep(-0.1, 0.12, ndl));
    // The night side: away from the glow the face sinks into the dark, so the brightest light
    // is the limb up there and the lower left reads as night (keyframe 05b). Direction of the
    // art, like the glow itself: the Sun alone lights the whole face.
    float dusk = mix(NIGHT, 1.0, smoothstep(DUSK.x, DUSK.y, dot(n, uGlow)));
    col = mix(g, CLOUD, cloud) * day * dusk * light * 1.05;
    // The Sun on open water: a tight glint and a wide sheen, not through clouds.
    vec3 rf = reflect(rd, n);
    float wet = water * (1.0 - cloud) * dusk;
    col += wet * pow(max(dot(rf, uSun), 0.0), 90.0) * vec3(1.0, 0.9, 0.75) * 0.22 * day;
    col += wet * pow(max(dot(rf, uSun), 0.0), 5.0) * vec3(0.62, 0.58, 0.5) * 0.14 * day;
    // Haze: the air thickens towards the limb, lit blue on the day side.
    float mu = max(dot(n, -rd), 0.0);
    float haze = pow(1.0 - mu, 2.6);
    col = mix(col, RIM * 0.9 * smoothstep(-0.05, 0.6, ndl) * dusk, haze * 0.7);
    col += vec3(0.004, 0.014, 0.03) * day * dusk;
    // The glow spills a little warmth onto the air near that limb.
    col += WARM * pow(max(dot(n, uGlow), 0.0), 10.0) * haze * 0.9;
    // Faint glow of the night side, so it is never a hole.
    col += vec3(0.0008, 0.0016, 0.0035) * (1.0 - day);
  }

  // The rim: a thin shell of air outside the limb, silver-blue on the lit side, gone in the
  // shadow. The ray's closest pass decides how much air it crossed.
  if (hd > 0.999 && -b > 0.0) {
    float above = hd - 1.0;
    float lit = smoothstep(-0.35, 0.55, dot(mn, uSun));
    float shell = exp(-above / 0.0055) * 1.35 + exp(-above / 0.028) * 0.22;
    // Brightest towards the glow, faint over the night side.
    col += RIM * shell * lit * mix(0.3, 1.0, smoothstep(DUSK.x, DUSK.y, toGlow));
    // Where the Sun is just past the limb: a short warm glow along it, no streak.
    float grazing = pow(max(toGlow, 0.0), 22.0);
    col += AMBER * grazing * (exp(-above / 0.01) * 4.2 + exp(-above / 0.05) * 1.1 + exp(-above / 0.16) * 0.18);
  }

  // A filmic roll-off, then back to sRGB.
  col *= 1.15;
  col = col / (1.0 + col * 0.55);
  gl_FragColor = vec4(pow(col, vec3(1.0 / 2.2)), 1.0);
}`;
