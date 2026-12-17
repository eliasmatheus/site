// The Horizon, computed per pixel, in two programs that swap and never stack: one of them
// draws each frame (controller.ts picks it by the scene's progress).
//
// DEPARTURE: the ringed planet against the light, the wormhole, its tunnel and a still sky
// with a far-off star in it.
// HOLE: that star seen closer and closer, a soft glow and then the black hole in focus: rays
// bent around a Schwarzschild hole, a disk of gas with Doppler brightening, diffuse glow and
// the photon ring; up close, the disk's clouds as the camera skims over them.
//
// Both draw the far-off light and its sky the same way, so the swap is invisible.
// WebGL1 fragment shaders, no libraries.

import { SKY_ENCODE } from './starfield';

export const VERTEX = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }';

const COMMON = `
precision highp float;
const float SKY_GAIN = ${((1 / SKY_ENCODE) * 1.6).toFixed(3)};
uniform vec2 uRes; uniform float uTime; uniform float uClock;
uniform float uDist, uTilt, uYaw, uRoll, uFov, uWarp, uSteps;
uniform vec2 uShift;
// The view turned off the hole (radians, right and up), the passage's own orientation: the
// camera no longer has to face the hole's center, so the shadow can sit off to one side and
// grow out of the frame by its own edge (review of #137, the skim).
uniform vec2 uLook;
uniform float uStar, uFocus;
// The exposure before the tone mapping (frame.ts, gain).
uniform float uGain;
// The planet's own catalogue (starfield.ts, bake), once in a cube map, and the turn from the
// black hole's frame to the planet's: the sky through the wormhole, past it and round the hole
// is the one the planet's camera saw. uSkyOn 0 until the map is baked.
uniform samplerCube uSky;
uniform mat3 uSkyRot;
uniform float uSkyOn;

float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  float a = hash(vec3(i,1.0)), b = hash(vec3(i+vec2(1,0),1.0)), c = hash(vec3(i+vec2(0,1),1.0)), d = hash(vec3(i+vec2(1,1),1.0));
  return mix(mix(a,b,f.x), mix(c,d,f.x), f.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++){ s += a*noise(p); p *= 2.03; a *= 0.5; } return s; }

vec3 stars(vec3 d){
  vec3 col = vec3(0.0);
  for (int k = 0; k < 2; k++){
    float sc = k == 0 ? 90.0 : 220.0;
    vec3 c = floor(d * sc), f = fract(d * sc) - 0.5;
    float h = hash(c + float(k)*7.0);
    float star = step(0.94, h) * smoothstep(0.3, 0.0, length(f)) * (0.6 + 0.4*hash(c+3.0));
    col += star * mix(vec3(1.0,0.88,0.75), vec3(0.75,0.85,1.0), hash(c+5.0)) * (k == 0 ? 1.0 : 0.5);
  }
  return col;
}

// The camera around the hole: where it sits, the screen point shifted and rolled, and the ray
// through it.
vec3 holeCam(){ return vec3(sin(uYaw) * cos(uTilt), sin(uTilt), -cos(uYaw) * cos(uTilt)) * uDist; }
vec2 holeUv(vec2 uv0){
  float cr = cos(uRoll), sr = sin(uRoll);
  return mat2(cr, sr, -sr, cr) * (uv0 - uShift);
}
vec3 holeRay(vec3 cam, vec2 uv){
  vec3 fw = normalize(-cam), rt = normalize(cross(vec3(0,1,0), fw)), up = cross(fw, rt);
  // Turned off the hole: first round its up (to the right), then round the new right (up).
  float cy = cos(uLook.x), sy = sin(uLook.x);
  vec3 fw1 = fw * cy + rt * sy, rt1 = rt * cy - fw * sy;
  float cp = cos(uLook.y), sp = sin(uLook.y);
  vec3 fw2 = fw1 * cp + up * sp, up2 = up * cp - fw1 * sp;
  return normalize(fw2 + uFov * (uv.x * rt1 + uv.y * up2));
}

// What is left of the far-off point (frame.ts, pointLeft): none once the shadow's radius on
// screen reaches 1.5 rendered pixels, so the point never shines through it.
float pointLeft(){
  float px = 2.6 / (uDist * uFov) * uRes.y;
  return (1.0 - uFocus) * (1.0 - smoothstep(0.5, 1.5, px));
}

// The hole from very far: all its light in one point, a star like the others, only brighter,
// with a warm halo (the lens's own glow). It stays a point; as the camera closes in, the
// ray-marched hole takes its place (uFocus), the lens bending the sky round it first.
vec3 farLight(vec2 uv){
  float px = 1.0 / uRes.y;
  float r = length(uv);
  float twinkle = 1.0 + 0.08 * sin(uTime * 2.3);
  vec3 c = vec3(1.0, 0.92, 0.8) * exp(-r * r / (2.0 * px * px * 1.4)) * 5.0;
  c += vec3(1.0, 0.86, 0.66) * (exp(-r / 0.012) * 0.35 + exp(-r / 0.05) * 0.06);
  return c * twinkle * uStar * pointLeft();
}

// The still sky's camera, where we come out of the wormhole and first see the star (frame.ts,
// the black hole's camera at Q_START): looking along FAR_FW (yaw 0.5, tilt 0.055), with a 0.95
// lens rolled -0.48, the star 0.3 right of the middle and 0.12 up on a desktop.
const vec3 FAR_FW = vec3(-0.479, -0.055, 0.876);
const float FAR_FOV = 0.95, FAR_ROLL = -0.48;
const vec2 FAR_SHIFT = vec2(0.3, 0.12);

// Keyframe 10's nebula, fixed in the sky: blue-grey dust above the star with a warm amber lane
// through it. Drawn in the still sky's screen units (fractions of the height from the middle)
// and pinned to a direction, so every view of that sky (the rest after the tunnel, the still
// sky, the black hole's lens) sees the same cloud in the same place.
vec3 nebula(vec3 d){
  float k = dot(d, FAR_FW);
  if (k < 0.3) return vec3(0.0);
  vec3 rt = normalize(cross(vec3(0.0, 1.0, 0.0), FAR_FW)), up = cross(FAR_FW, rt);
  vec2 v = vec2(dot(d, rt), dot(d, up)) / (k * FAR_FOV);
  // Back to the still sky's screen: undo the lens's roll, then its shift.
  float cr = cos(FAR_ROLL), sr = sin(FAR_ROLL);
  vec2 uv = vec2(cr * v.x + sr * v.y, -sr * v.x + cr * v.y) + FAR_SHIFT;
  // Its center, up and a little right of the middle; the haze falls off in an ellipse.
  vec2 p = uv - vec2(0.17, 0.32);
  vec2 e = p * vec2(2.7, 3.0);
  float haze = exp(-dot(e, e));
  if (haze < 0.004) return vec3(0.0);
  // Dust sheared diagonally; the amber lane runs just under the cloud's middle, tilted.
  float dust = fbm(vec2(p.x * 6.0 + p.y * 3.0, p.y * 8.0) + 12.6);
  float amber = smoothstep(0.43, 0.7, dust) * exp(-abs(p.y + 0.09 + p.x * 0.3) * 9.0);
  return haze * (vec3(0.15, 0.27, 0.38) * dust + vec3(0.34, 0.2, 0.095) * amber);
}

// The faint, fine stars of keyframe 10: a dense grid (330 cells per unit, about two pixels on a
// desktop), one cell in ten lit, under a pixel each.
vec3 fineSky(vec3 d){
  vec3 c = floor(d * 330.0), f = fract(d * 330.0) - 0.5;
  float h = hash(c + 13.0);
  return vec3(0.66, 0.76, 0.88) * step(0.9, h) * max(0.0, 1.0 - dot(f, f) * 8.0) * (0.12 + 0.2 * fract(h * 37.0));
}

// The planet's catalogue in a direction (starfield.ts encodes it at SKY_ENCODE). One star is a
// texel or two of the map: it is brought up to read as the points the planet's sky draws.
vec3 catalogue(vec3 d){
  return textureCube(uSky, uSkyRot * d).rgb * SKY_GAIN;
}

// The sky past the wormhole, by direction, so the black hole's lens can bend it: the planet's
// own stars, fine unresolved ones, a few small galaxies, keyframe 10's nebula. Both programs
// draw it the same way.
vec3 skyDir(vec3 d){
  vec3 c = (uSkyOn > 0.5 ? catalogue(d) : stars(d) * 0.9) + fineSky(d);
  c += nebula(d);
  // Small galaxies: one cell in 25 of a 12-per-unit grid holds a soft warm blob.
  vec3 cell = floor(d * 12.0), f = fract(d * 12.0) - 0.5;
  c += vec3(1.0, 0.82, 0.62) * step(0.96, hash(cell + 21.0)) * exp(-dot(f, f) * 400.0) * 0.5;
  return c;
}

// The star's anamorphic streak (keyframe 10): a thin horizontal line through it on screen and
// a warm glow, on top of farLight's point. uv0 is the screen; the star sits at uShift.
vec3 starStreak(vec2 uv0){
  vec2 s = uv0 - uShift;
  float line = exp(-abs(s.y) * 880.0 - abs(s.x) * 8.0);
  float glow = exp(-length(s) * 96.0);
  return (vec3(0.53, 0.73, 0.93) * line * 0.64 + vec3(1.0, 0.9, 0.67) * glow * 0.35) * uStar * pointLeft();
}

// The sky past the wormhole as the camera sees it, unbent.
vec3 holeSky(vec2 uv0){
  return skyDir(holeRay(holeCam(), holeUv(uv0)));
}
`;

const DISK = `
uniform float uNear, uFlow;
// The disk's outer edge (radii): 14 in orbit, closing in as the camera falls into the hole,
// so the sky shows dark at the sides and its stars can be followed out (review of #137).
uniform float uOuter;
// Skimming the gas in the passage (0 to 1): a local gain that takes the cream down off its
// tops and keeps the dark channels between the veins open, so the surface reads in depth.
uniform float uVein;
// How much of the light bent round the hole shows (1 in orbit): skimming it, the bent image of
// the disk is a thin hot arc on the shadow's edge, not a wall of light (shader, hole()).
uniform float uBent;

// fbm that drops the octaves finer than a pixel: fw is a pixel's width in p's units. Without it
// the disk's streaks alias into a moire where the disk is seen edge on.
float fbmAA(vec2 p, float fw){
  float s = 0.0, a = 0.5, f = 1.0;
  for (int i = 0; i < 4; i++){
    float k = clamp(1.5 - fw * f * 1.5, 0.0, 1.0);
    s += a * (k > 0.0 ? mix(0.5, noise(p), k) : 0.5);
    p *= 2.03; f *= 2.03; a *= 0.5;
  }
  return s;
}

// The clouds close by, at a distance along the orbit from the camera's place and a radius.
float cloudAt(float along, float rr, float fa, float fp){
  vec2 c = vec2(along * 0.9, rr * 5.0);
  float fw = max(fa * 0.9, fp * 5.0);
  float bank = fbmAA(c * vec2(0.5, 1.0) + 2.0, fw);
  float puff = fbmAA(c * 2.6 + bank * 1.8, fw * 2.6);
  float wisp = fbmAA(vec2(along * 0.4, rr * 24.0) + puff * 1.2, max(fa * 0.4, fp * 24.0));
  return bank * 0.5 + puff * 0.4 + wisp * 0.3;
}

/** The innermost stable orbit (3 Schwarzschild radii): the disk's inner edge. */
const float ISCO = 3.0;

// Gas in the disk. It shines most at its inner edge, by the shadow, and fades outwards (the
// emission falls with the radius from the innermost stable orbit, as in a thin disk), hotter
// and whiter inside, cooler and redder out; streaks along the orbit, drifting clumps. fp is a
// pixel's footprint on the disk across the radius, fa along the orbit (in radii). Up close
// (uNear), the camera skimming over it, the streaks turn into banks of cloud rushing past.
vec3 disk(vec3 hit, float rr, vec3 rayDir, vec3 cam, float fp, float fa, out float alpha){
  // The gas does not stop at the last stable orbit: inside it, it falls in, still hot, so the
  // disk's light (and its lensed images) runs right up to the shadow, with no dark band.
  float edge = smoothstep(1.7, 2.4, rr);
  float fade = 1.0 - smoothstep(uOuter * 0.46, uOuter, rr);
  alpha = 0.0;
  if (edge * fade < 0.002) return vec3(0.0);
  float spin = uTime * 2.4 / pow(rr, 1.5);
  float phi = atan(hit.z, hit.x) - spin;
  vec2 ring = vec2(cos(phi), sin(phi));
  // Footprint in each noise's own units: the radial term, then the ring term (ring * k moves
  // k units per radian, and fa / rr radians per pixel).
  float fr = fa / rr;
  float streak = fbmAA(vec2(rr * 3.2, 0.0) + ring * 2.0, max(fp * 3.2, fr * 2.0));
  float fine = fbmAA(vec2(rr * 8.0, 3.0) + ring * 5.5 + vec2(0.0, uTime * 0.15), max(fp * 8.0, fr * 5.5));
  float clumps = fbmAA(ring * 7.0 + rr * 1.6 - uTime * 0.08, max(fp * 1.6, fr * 7.0));
  float n = streak * 0.5 + fine * 0.35 + clumps * 0.35;
  // Emission: brightest just outside the innermost stable orbit, falling as r^-2.
  float emit = min(pow(ISCO / rr, 2.0), 1.8) * edge;
  vec3 orbit = normalize(vec3(-hit.z, 0.0, hit.x));
  float beta = sqrt(0.5 / rr);
  float dop = 1.0 / (1.0 - beta * dot(orbit, -normalize(rayDir)));
  float boost = pow(clamp(dop, 0.35, 2.3), 3.0) * sqrt(max(0.0, 1.0 - 1.0 / rr));
  // Temperature falls as r^-3/4: white hot inside, then gold, then a dim red-brown.
  float temp = pow(ISCO / rr, 0.75);
  vec3 hot = vec3(1.0, 0.96, 0.9), warm = vec3(1.0, 0.74, 0.46), cool = vec3(0.55, 0.3, 0.16);
  vec3 base = mix(cool, mix(warm, hot, smoothstep(0.62, 0.95, temp)), smoothstep(0.3, 0.7, temp));
  // Thick and bright inside, thin and dim out: the outer disk lets the stars through.
  alpha = clamp(emit * 1.5 + 0.06, 0.0, 0.97) * edge * fade * (0.55 + 0.6 * n);
  vec3 col = base * emit * (0.45 + 1.3 * n) * boost * 4.2 * fade;
  if (uNear > 0.001) {
    // Measured from the camera's own place round the hole: the arc along the orbit (the
    // angle's seam falls opposite, behind the hole) and the radius. uFlow moves the clouds.
    float da = mod(atan(hit.z, hit.x) - atan(cam.z, cam.x) + 3.14159, 6.28318) - 3.14159;
    float cloud = cloudAt(da * rr + uFlow, rr, fa, fp);
    // Falling in, the lens shows that seam on the far side's image over the shadow, a step
    // across the streaks: towards it the clouds blend with the same ones seen from the other
    // side, which meet them halfway at the seam.
    float seam = smoothstep(2.6, 3.14159, abs(da));
    if (seam > 0.0) {
      float other = cloudAt((da - sign(da) * 6.28318) * rr + uFlow, rr, fa, fp);
      cloud = mix(cloud, other, 0.5 * seam);
    }
    // Lit from the hot inner disk: the tops bright cream, the gaps between them gold and brown.
    vec3 cream = vec3(1.0, 0.94, 0.82), gold = vec3(0.92, 0.7, 0.44), deep = vec3(0.36, 0.25, 0.16);
    deep *= 1.0 - 0.8 * uVein;
    gold = mix(gold, vec3(0.62, 0.45, 0.3), uVein);
    float lo = mix(0.28, 0.42, uVein), hi = mix(0.62, 0.72, uVein);
    vec3 cc = mix(deep, mix(gold, cream, smoothstep(0.5, 0.8, cloud)), smoothstep(lo, hi, cloud));
    cc *= (0.35 + 1.6 * emit) * mix(1.0, boost, 0.35) * 1.15;
    // The local gain: the bright tops come down the most, the channels stay dark.
    cc *= 1.0 - uVein * 0.55 * smoothstep(0.4, 0.8, cloud);
    // Only near the camera: far off the clouds are finer than a pixel and the streaks hold.
    // uNear past 1 widens the patch (falling in, review of #137): its edge stays out of view
    // instead of drawing a circle across the streaks.
    float nr = max(1.0, uNear);
    float w = min(1.0, uNear) * smoothstep(8.0 * nr, 2.0 * nr, length(hit.xz - cam.xz));
    col = mix(col, cc, w);
    // Skimming it, the whole surface a step down: the veins read, not a white sheet.
    col *= 1.0 - 0.45 * uVein;
    alpha = mix(alpha, edge * fade * smoothstep(mix(0.22, 0.36, uVein), 0.5, cloud), w);
  }
  return col * alpha;
}

// The hole: each ray integrated past it, bent, picking up the disk where it crosses it (the
// direct image and the lensed ones above and below, with the same light), the glow of the gas
// round it, the photon ring and the sky it bends. From very far the steps grow with the
// distance, so the same march draws the star at thousands of radii.
vec3 hole(vec2 uv0){
  vec2 uv = holeUv(uv0);
  vec3 cam = holeCam();
  vec3 v = holeRay(cam, uv);
  vec3 col = vec3(0.0);
  vec3 p = cam;
  vec3 hv = cross(p, v); float h2 = dot(hv, hv);
  // A ray that passes further than 20 radii never meets the disk (it ends at 15) and is only
  // bent a little: turn it towards the hole by the weak-field angle, 2 / b, and skip the march.
  // From far away that is nearly every pixel; only the hole's own neighbourhood is marched.
  if (h2 > 400.0) {
    vec3 toward = -cam - dot(-cam, v) * v;
    return skyDir(normalize(v + normalize(toward) * 2.0 / sqrt(h2)));
  }
  float a = 0.0; bool captured = false;
  // One shadow: a ray heading in with an impact parameter under the critical one (3*sqrt(3)/2)
  // falls in, whether or not the march gets it to the horizon in its steps. Without this, rays
  // that ran out of steps painted the sky inside the shadow, and a second, smaller dark circle
  // (the ones that did reach the horizon) showed inside the first.
  bool falls = h2 < 6.75 && dot(cam, v) < 0.0;
  float haze = 0.0;
  // How much gas the ray met before it passed the hole (on its way in): that gas is in front
  // of the photon ring and hides it; what it meets after is the lensed image behind.
  float front = 0.0; bool passed = false;
  // How much of what the ray meets after its turn counts. The march gains a little energy at
  // each step, so rays just inside the shadow's edge turn back out before they reach 1.6 and
  // paint the disk's far side inside the shadow; where they stop turning, that image was cut
  // off sharply, an arc across the streaks (review of #137). It fades out instead as the turn
  // comes down to 1.6, where the ray is taken as fallen. It is 1 well before the shadow's edge
  // (the turn is near 1.8 to 1.9 there), so nothing outside it changes; rays that fall
  // without turning get none, and the shadow's center stays black.
  float lens = falls ? 0.0 : 1.0;
  // uBent dims only the light that really went round the hole: a ray passing far from it (a
  // large impact parameter) is a straight view of the gas, and stays whole.
  float bentB = mix(uBent, 1.0, smoothstep(3.2, 6.5, sqrt(h2)));
  vec3 prev = p;
  // A pixel's angle, and the path travelled: a pixel's width at the disk is about their product.
  float pix = uFov / uRes.y;
  float travelled = 0.0;
  for (int i = 0; i < 260; i++){
    if (float(i) >= uSteps) break;
    float r2 = dot(p, p), r = sqrt(r2);
    if (r < 1.0 || (falls && r < 1.6)) { captured = true; break; }
    // Outward bound and past the disk (and its glow), nothing more to meet: what is left of
    // the bending is small.
    if (!passed && dot(p, v) > 0.0) {
      passed = true; front = a;
      // The turn's radius on the last step's segment, so it moves smoothly from pixel to pixel
      // instead of by whole steps.
      vec3 d = p - prev;
      float turn = length(prev + d * clamp(-dot(prev, d) / max(dot(d, d), 1e-6), 0.0, 1.0));
      lens = smoothstep(1.6, 1.75, turn);
    }
    if (dot(p, v) > 0.0 && r > max(16.0, min(uDist + 10.0, 24.0))) break;
    float dt = r > 24.0 ? 0.12 * r : clamp(0.08 * r, 0.035, 1.6);
    // Diffuse glow: light scattered by gas just above and below the inner disk.
    float rr0 = length(p.xz);
    haze += exp(-abs(p.y) * 2.6) * pow(ISCO / max(rr0, ISCO), 2.0) * smoothstep(1.9, 2.6, rr0) * dt;
    vec3 acc = -1.5 * h2 * p / (r2 * r2 * r);
    vec3 pn = p + v * dt;
    v += acc * dt;
    if (p.y * pn.y < 0.0) {
      float k = p.y / (p.y - pn.y);
      vec3 hit = mix(p, pn, k);
      float rr = length(hit.xz);
      if (rr > 1.6 && rr < 15.0) {
        vec3 vn = normalize(v);
        float fa = (travelled + dt * k) * pix;
        // Seen edge on, a pixel spans much more of the radius.
        float fp = fa / max(abs(vn.y), 0.04);
        float al; vec3 dc = disk(hit, rr, v, cam, fp, fa, al);
        // Before or after its nearest point, by the hit itself, not by the step: deciding by the
        // step drew a staircase along the gas's far edge.
        float after = smoothstep(-0.1, 0.1, dot(normalize(hit), vn));
        float w = mix(1.0, lens * bentB, after) * (1.0 - a);
        col += dc * w; a += al * w;
      }
    }
    travelled += dt;
    prev = p;
    p = pn;
    if (a > 0.98) break;
  }
  // Out of steps before it reached the disk: far from the hole the ray is all but straight, so
  // meet the plane along it. Skimming the gas, rays near its horizon need the most steps; cut
  // off by whole steps, the horizon showed as a staircase against the sky.
  if (!captured && !falls && a < 0.98 && p.y * v.y < 0.0) {
    vec3 vn = normalize(v);
    float k = -p.y / vn.y;
    vec3 hit = p + vn * k;
    float rr = length(hit.xz);
    if (rr > 1.6 && rr < 15.0) {
      float fa = (travelled + k) * pix;
      float fp = fa / max(abs(vn.y), 0.04);
      float al; vec3 dc = disk(hit, rr, v, cam, fp, fa, al);
      float w = (passed ? lens * bentB : 1.0) * (1.0 - a);
      col += dc * w; a += al * w;
    }
  }
  if (!passed) front = a;
  captured = captured || falls;
  vec3 bg = captured ? vec3(0.0) : skyDir(normalize(v));
  col += bg * (1.0 - a);
  // Haze: warm-white glow with a cold blue edge, hugging the inner disk. It goes with the
  // lensed image: none where the ray falls, so the shadow's center stays black, and it fades
  // where that image does instead of stopping at the shadow's edge.
  col += (vec3(1.0, 0.86, 0.68) * 0.05 + vec3(0.25, 0.35, 0.5) * 0.02) * haze * (1.0 - 0.6 * a) * lens * (passed ? bentB : 1.0);
  // Photon ring: rays whose impact parameter sits just outside the critical one (3*sqrt(3)/2)
  // circle the hole before escaping and draw a thin, hot line on the shadow's edge.
  float b = sqrt(h2);
  // About a pixel wide whatever the distance, so it reads as a line against the glow.
  float rw = max(0.012, 1.2 * uDist * uFov / uRes.y);
  float ring = exp(-pow(abs(b - 2.6) / rw, 2.0)) + 0.3 * exp(-pow(abs(b - 2.63) / (rw * 4.0), 2.0));
  // A thin, hot line drawn on the shadow's edge, over the lensed glow that hugs it; the gas in
  // front of the hole hides it.
  col += vec3(1.0, 0.88, 0.55) * ring * lens * 1.4 * (1.0 - front);
  return col;
}
`;

const DEPARTURE = `
uniform vec2 uWormC; uniform float uWormR, uIn, uCabin, uReveal, uPhone;
uniform vec3 uSExp;
uniform float uDawn, uPlanet, uPan, uCalm, uStill, uFlash, uSFov, uStarExp, uDetail;
uniform vec2 uTunC; uniform vec3 uCock;
// The tunnel's frame on screen once we are in: its near rim's center and radius (fractions of
// the height). Fixed to the screen, so the wall can run past the edges.
uniform vec3 uTube;
uniform vec3 uSCam, uSFw, uSRt, uSUp, uSunDir;

// Screen-space stars, for the wormhole views.
vec3 stars2(vec2 q, float sc){
  vec2 c = floor(q * sc), f = fract(q * sc) - 0.5;
  float h = hash(vec3(c, 4.0));
  float s = step(0.968, h) * smoothstep(0.3, 0.0, length(f)) * (0.4 + 0.6 * hash(vec3(c, 9.0)));
  return s * mix(vec3(1.0, 0.86, 0.7), vec3(0.72, 0.84, 1.0), hash(vec3(c, 2.0)));
}

vec3 cockpit(vec2 uv, vec3 c, float on){
  // The ship's window along the bottom (uCock: its top edge over the bottom, its half width,
  // its center): a dark frame catching a little of the tunnel, a thin lit edge. It rises from
  // under the bottom edge (on, 0 to 1), it does not fade in.
  if (on <= 0.0) return c;
  float edge = -0.5 + (uCock.x + 0.01) * on - 0.01 - max(0.0, abs(uv.x - uCock.z) - uCock.y) * 0.9;
  float px = 1.0 / uRes.y;
  float below = smoothstep(edge + px, edge - px, uv.y);
  float lip = exp(-pow((uv.y - edge) / (1.5 * px), 2.0)) * 0.4 + exp(-pow((uv.y - edge + 0.012) / (1.2 * px), 2.0)) * 0.15;
  float glassOn = 1.0;
  c = mix(c, vec3(0.01, 0.013, 0.022) + c * 0.06, below * glassOn) + vec3(0.55, 0.62, 0.72) * lip * glassOn;
  return c;
}

// A cell on the tube wall, elongated in depth and carried towards the viewer: one cell in four
// (seed over 0.74) holds a beam, at a random place across the cell, a fifth of a cell wide,
// brightest in the middle of its length.
float speedLines(float column, float depth){
  vec2 cell = floor(vec2(column, depth));
  float seed = hash(vec3(cell, 8.0));
  float across = (fract(column) - mix(0.2, 0.8, seed)) * 5.0;
  float tail = max(0.0, 1.0 - 2.0 * abs(fract(depth) - 0.5));
  float beam = max(0.0, 1.0 - abs(across));
  return step(0.74, seed) * beam * beam * tail * tail * seed;
}

// A point of light in one cell in 25 (seed over 0.96), about a fifth of the cell across.
float fineStars(vec2 cell, float seed){
  vec2 point = fract(cell) - 0.5;
  return step(0.96, seed) * max(0.0, 1.0 - dot(point, point) * 24.0);
}

// The painted layers (layers.ts), once they are on the GPU: uLayers 1. Units 0 to 2.
uniform sampler2D uWall, uStreaks, uGlow;
uniform float uLayers;
// How far the wall has run past the camera, in texture heights: time and the scroll's
// progress through the tunnel (controller.ts).
uniform float uTubeV;

/** The texture once round the tube: 2048 texels for 2 pi. */
const float TWO_PI = 6.28318;
/**
 * Depth per texture height, so the wall's texels are square: a 2048 x 1024 layer spans 2 pi
 * round a unit-radius tube, so its 1024 rows span pi of depth.
 */
const float DEPTH_PER_V = 3.14159;
/** Rings down the tube: the bands repeat this many times more often than square texels give. */
const float RINGS = 1.6;
/** The wall's contrast and exposure, so the painted glass reads like keyframe 09's. */
const float WALL_GAMMA = 1.5;
const float WALL_GAIN = 1.7;
/** The additive layers' strength (LAYERS.md: streaks 0.7 to 1, glow 1 to 1.25). */
const float STREAKS = 0.8;
const float GLOW = 1.25;
/** How far the glow reaches from the far end, in units of the mouth's radius. */
const float GLOW_SPAN = 0.32;

// u round the wall without a seam. atan jumps from pi to -pi on the left of the tube, and a
// lookup across the jump takes the smallest mipmap: a line of blur. Two u's, one jumping on the
// left and one on the right (the same texel under REPEAT); each 2x2 block of pixels takes the
// one that does not jump inside it (Tarini's trick, OES_standard_derivatives).
float wallU(float angle){
  float u1 = angle / TWO_PI + 0.5;
#ifdef DERIVATIVES
  float u2 = fract(u1 + 0.5) - 0.5;
  return fwidth(u1) < fwidth(u2) - 0.001 ? u1 : u2;
#else
  return u1;
#endif
}

// The tunnel from the painted layers (LAYERS.md): the wall's glass mapped round the tube (u)
// and down it (v), its amber and silver bands wrapping the tube as rings; the streaks added on
// top, stretched and running faster; the far end's glow added last; then the cockpit.
vec3 paintedTunnel(vec2 ray, float angle, float z, float resolve){
  float v = z / DEPTH_PER_V * RINGS;
  // A gentle twist round the tube that travels down it (LAYERS.md: 0.05 of a turn). Upright,
  // the bands also spiral in towards the far end (keyframe 09's phone frame): 0.1 of a turn
  // per unit of depth.
  float u = wallU(angle) + 0.05 * sin(v * 3.0 + uClock * 0.6) + uPhone * 0.1 * z;
  vec3 wall = texture2D(uWall, vec2(u, v + uTubeV)).rgb;
  // The painting is soft; the frame's glass is darker between its bright bands.
  wall = pow(wall, vec3(WALL_GAMMA)) * WALL_GAIN;
  vec3 col = vec3(0.006, 0.014, 0.029) + wall * resolve;
  // The streaks run down the wall at 1.6 times its speed, stretched 1.75 times along it,
  // and die away in the calm.
  vec3 streak = texture2D(uStreaks, vec2(u, v / 1.75 + uTubeV * 1.6)).rgb;
  col += streak * STREAKS * resolve * (1.0 - uCalm);
  // The glow spans GLOW_SPAN of the mouth's radius either side of the far end; flashes in the
  // jolts, as the procedural one does.
  col += texture2D(uGlow, 0.5 + ray / (2.0 * GLOW_SPAN)).rgb * GLOW * (1.0 + uFlash * 1.4)
    * (1.0 - uCalm);
  return col;
}

// A curved cylindrical wall in perspective, seen from inside: the near rim (center m, radius
// R, past the screen's edges) and the far end off its center by uTunC (in units of R), where
// the tube curves away (keyframe 09). zoom > 1 flies out through the far end (the calm).
vec3 tunnel(vec2 uv, vec2 m, float R, float zoom){
  vec2 end = m + uTunC * R;
  vec2 ray = (uv - end) / (R * zoom);
  // Bend the view towards the far end as the ray nears the rim, so the rim stays on the mouth.
  vec2 t = ray + uTunC * smoothstep(0.0, 1.0, length(ray));
  float r = max(length(t), 0.002);
  vec2 around = t / r;
  float angle = atan(t.y, t.x);

  // Ray distance to a unit-radius wall (1 / r), less 0.9 so the rim (r about 1) is at depth 0.
  // Adding 0.11 to r caps the far end at about 8 instead of an infinity at the center.
  float z = 1.0 / (r + 0.11) - 0.9;
  // The far end resolves into its glow: the wall fades out under about a seventh of the radius.
  float resolve = smoothstep(0.048, 0.145, r);
  // Past the near rim (depth under -0.4, only on screens wider than 16:10) the wall would be
  // stretched into a smear as depth tends to -0.9: it falls into the dark there instead.
  float near = mix(0.35, 1.0, smoothstep(-0.6, -0.4, z));
  if (uLayers > 0.5) return paintedTunnel(ray, angle, z, resolve) * near;

  // The procedural tunnel, until the painted layers are in. The wall runs past at 0.44 units
  // of depth per unit of clock.
  float travel = uClock * 0.44;
  float along = z + travel;
  // A slow wobble round and down the tube, two sines (noise showed seams between its cells).
  float bend = sin(angle * 3.0 + z * 1.6) * 0.17 + sin(angle * 5.0 - z) * 0.07;
  // Ribs on a log scale of depth so the far ones stay apart in projection: about 7 ribs per
  // doubling of depth, scrolling 3.2 times faster than the wall, wobbled with it.
  float phase = log2(1.0 + max(z, 0.0) * 3.5) * 7.3 + travel * 3.2 + bend * 3.8;
  float rib = 0.5 + 0.5 * cos(phase);
  // A broad rib and a thin highlight on its forward edge, a little ahead of the rib's crest
  // (0.75 rad); the 32nd power keeps it a line.
  float lip = 0.5 + 0.5 * cos(phase + 0.75);
  float fine = lip * lip;
  fine *= fine;
  fine *= fine * fine;

  // Two scales of dust mapped around the wall (3.1 cells round) and stretched along it, drifting
  // a little round the tube as it runs.
  vec2 sky = around * 3.1 + vec2(along * 0.92, -along * 0.36);
  float cloud = noise(sky + 7.0);
  float dust = noise(sky * 4.2 + 3.0);
  // A galaxy band winding round the wall, its width ragged by the clouds, with dark dust lanes.
  float band = around.y - 0.54 * sin(z * 1.32 + around.x * 2.4) + (cloud - 0.5) * 0.54;
  float gal = exp(-abs(band) * 6.6) * (0.32 + dust * 0.68);
  float lane = smoothstep(0.24, 0.56, abs(band + (dust - 0.5) * 0.52) * 4.0);
  gal *= 0.4 + 0.6 * lane;
  // A warm strip of sky caught higher on the near wall, about 0.8 deep, slanting with x.
  float reflected = abs(z - 0.78 - 0.38 * around.x - cloud * 0.27 - bend);
  float sweep = smoothstep(0.10, 0.68, around.y) * max(0.0, 1.0 - reflected * 4.0);
  float dustLight = sweep * sweep * (0.14 + 0.76 * dust);

  // Amber on the lower right of the tube, silver-blue on the upper left, ragged by the clouds;
  // a grazing sheen twice round the wall, and sharper catches along the ribs.
  float warm = smoothstep(-0.38, 0.67, around.x * 0.61 - around.y * 0.47 + (cloud - 0.5) * 0.97);
  vec3 silver = vec3(0.65, 0.84, 1.0);
  vec3 amber = vec3(1.0, 0.72, 0.42);
  vec3 glass = mix(vec3(0.22, 0.53, 0.85), vec3(0.95, 0.51, 0.24), warm);
  vec3 highlight = mix(silver, amber, warm);
  float facing = 0.5 + 0.5 * cos(angle * 2.0 - z * 0.83 + bend * 2.3);
  float sheen = smoothstep(0.13, 0.92, facing);
  float ribLight = (0.10 + 0.24 * dust + 0.36 * sheen) * rib * rib;
  float edgeLight = (0.15 + 0.72 * sheen) * fine;
  vec3 col = vec3(0.006, 0.014, 0.029);
  col += glass * (0.032 + sheen * 0.11 + gal * 0.47 + ribLight * resolve);
  col += highlight * (edgeLight * resolve + gal * gal * (0.45 + rib * 0.31));
  col += mix(amber, silver, dust) * (0.62 + 0.36 * rib) * dustLight;
  // The gaps between ribs a quarter darker.
  col *= 0.77 + 0.23 * rib;

  // Light trails, about 90 cells round the tube (76 upright, where the tube is narrower on
  // screen) and one per unit of depth: shallow cells make them run down the tube.
  float grain = mix(90.0, 76.0, uPhone);
  float trails = speedLines(angle * grain + bend, along * 0.94);
  // Fine stars on the wall: 47 cells round, 14 per unit of depth.
  vec2 stars = vec2(angle * 47.0, along * 14.0);
  float seed = hash(vec3(floor(stars), 2.0));
  col += highlight * (fineStars(stars, seed) * 0.54 + trails * (0.27 + sheen * 0.78 + gal * 0.52)) * resolve;

  // Blue-white light at the end, falling off over about a twelfth of the radius, brighter in a
  // jolt, with a small horizontal flare through the glass (30 times wider than tall).
  vec3 blue = vec3(0.46, 0.74, 1.0);
  float glow = exp(-r * 12.0);
  vec2 flare = ray * vec2(9.0, 270.0);
  col += blue * (glow * (0.96 + uFlash * 1.4) + glow * glow * glow * 9.0) * (1.0 - uCalm);
  col += blue * (0.72 / (1.0 + dot(flare, flare))) * (1.0 - uCalm);
  return col * near;
}

// The calm's end, where the visitor gets the scroll back (CALM_END): the still sky itself, the
// same image as the next stop, with the last streaks of the tunnel fading at the edges
// (keyframe 10). The star and its streak are drawn on top by main().
vec3 calmSky(vec2 uv){
  vec3 col = holeSky(uv);
  // Streaks only near the edges: past about a third of the height from the middle, 96 cells
  // round, 8 per unit out from the center, crawling out as the clock winds down.
  float edge = smoothstep(0.32, 0.48, max(abs(uv.y), abs(uv.x) * uRes.y / uRes.x));
  float r = length(uv);
  col += vec3(0.27, 0.38, 0.51) * speedLines(atan(uv.y, uv.x) * 96.0, r * 8.0 - uClock * 0.22)
    * edge * 0.46 * (1.0 - uStill);
  return col;
}

// Inside the tube, from the plunge to the calm. In the calm the camera flies out through the
// far end: the tube rushes past (it zooms in up to 14 times, faster and faster) and the far
// end opens into a hole onto the still sky, growing until it fills the view (keyframe 10).
vec3 tubeView(vec2 uv){
  float k = uCalm;
  vec3 col = tunnel(uv, uTube.xy, uTube.z, mix(1.0, 14.0, k * k));
  if (k <= 0.0) return col;
  // The hole, in the tunnel's own units round the far end: from a twentieth of the radius to a
  // quarter, past the corners of the view once the tube has zoomed in.
  vec2 end = uTube.xy + uTunC * uTube.z;
  // On a screen wider than a 16:10 desktop the far end, right of center, leaves the left
  // corners further than the hole's reach: past 1.8 tube radii from it (the farthest corner at
  // 1440x900) the hole drifts towards the middle as it opens and grows to match, so it reaches
  // every corner together. At 16:10 and upright the two factors are 1 and nothing moves.
  vec2 view = vec2(0.5 * uRes.x / uRes.y, 0.5);
  float reach = uTube.z * 1.8;
  float wide = length(abs(end) + view) / reach;
  vec2 c = end * (1.0 - clamp((wide - 1.0) * 3.0, 0.0, 1.0) * smoothstep(0.2, 0.8, k));
  float grow = max(1.0, length(abs(c) + view) / reach);
  float r = length(uv - c) / (uTube.z * mix(1.0, 14.0, k * k) * grow);
  float e = mix(0.05, 0.26, k);
  float hole = (1.0 - smoothstep(e * 0.7, e, r)) * smoothstep(0.0, 0.12, k);
  // The far end's light spills through the opening and lines its edge, fading as we come out,
  // so the hole reads as light opening onto the sky, not as a dark disc.
  float fade = (1.0 - k) * (1.0 - k);
  vec3 spill = vec3(0.46, 0.74, 1.0) * (exp(-r / e * 2.2) * 0.9 + exp(-pow((r - e * 0.85) / (e * 0.18), 2.0)) * 0.6) * fade;
  return (hole > 0.0 ? mix(col, calmSky(uv), hole) : col) + spill;
}

// The wormhole bends our sky: a star seen near the sphere is really further in, pushed out
// along the radius by R^2 / r (the same law the catalogue's stars follow, starfield.ts),
// softened to 0.85 so the arcs by the rim stay short.
vec2 lensUv(vec2 uv){
  vec2 d = uv - uWormC;
  float r = length(d);
  if (uWormR <= 0.0 || r <= uWormR) return uv;
  return uv - d / r * uWormR * uWormR / r * 0.85;
}

// Through the sphere (keyframe 08, "-alt"): the sky on the other side, the still sky we come
// out into, all of it squeezed in: straight through at the center, turning further towards the
// rim until it looks back the way we came. Dark, the far side's dusty nebula and its stars.
vec3 farSide(vec2 n, float r){
  // The angle from straight through: 0 at the center, about 3 rad (looking back) at the rim,
  // turning faster towards it.
  float th = r * r * 2.5 + r * 0.45;
  vec3 rt = normalize(cross(vec3(0.0, 1.0, 0.0), FAR_FW)), up = cross(FAR_FW, rt);
  vec3 dir = cos(th) * FAR_FW + sin(th) * (n.x * rt + n.y * up);
  // Dust over the far side's nebula: a stereographic-like map of the direction, so the fbm
  // has no seam, brightest towards the cloud.
  vec2 dq = dir.xz / (1.3 + dir.y);
  float haze = pow(fbm(dq * 2.4 + 11.0), 3.0) * smoothstep(-0.2, 0.6, dot(dir, normalize(vec3(-0.9, 0.25, 0.2))));
  vec3 c = skyDir(dir) * 1.7 + vec3(0.9, 0.72, 0.56) * haze * 0.35;
  // Packed towards the rim it would fizz: it fades into a dark band first.
  return c * (1.0 - smoothstep(0.72, 0.95, r)) + vec3(0.008, 0.01, 0.016);
}

// The ringed planet in 3D: a sphere of radius 1 at the origin, rings on the plane y = 0 from
// 1.24 to 2.27, the star far away along uSunDir (behind the planet, so it is backlit). The
// camera flies a real path (controller.ts), so passing under the rings has true parallax.
// Stars as points: each one about a pixel wide whatever the zoom (a long lens does not make
// stars bigger), brightness spread like magnitudes. uStarExp is the camera's exposure: with
// a bright planet in frame the stars drop out, as in a real photograph.
vec3 pointStars(vec3 rd){
  float pix = uSFov / uRes.y;
  vec3 col = vec3(0.0);
  for (int k = 0; k < 2; k++){
    float sc = k == 0 ? 40.0 : 110.0;
    vec3 c = floor(rd * sc);
    float h = hash(c + float(k) * 7.0);
    if (h < (k == 0 ? 0.82 : 0.9)) continue;
    vec3 sd = normalize((c + vec3(hash(c + 1.0), hash(c + 2.0), hash(c + 3.0))) / sc);
    float d = length(rd - sd);
    float mag = pow(hash(c + 5.0), 4.0);
    float core = exp(-pow(d / (pix * 0.9), 2.0));
    vec3 tint = mix(vec3(1.0, 0.86, 0.72), vec3(0.78, 0.86, 1.0), hash(c + 9.0));
    col += tint * core * (0.25 + 2.6 * mag);
  }
  return col * uStarExp;
}

// The rings' radial profile, read off the film's first view of the planet (each pixel of the
// rings traced back to its radius on the ring plane): a dim C ring, the B ring brightening
// outwards, the narrow dark Cassini Division, the A ring, and the thin F ring outside.
float ringDensity(float rr, float fp){
  float c = 0.19 * smoothstep(1.27, 1.31, rr) * (1.0 - smoothstep(1.44, 1.47, rr))
    * (1.0 - 0.35 * exp(-pow((rr - 1.395) / 0.012, 2.0)));
  float b = mix(0.66, 1.0, clamp((rr - 1.53) / 0.36, 0.0, 1.0))
    * smoothstep(1.45, 1.53, rr) * (1.0 - smoothstep(1.915, 1.94, rr));
  float a = mix(0.5, 0.78, clamp((rr - 1.94) / 0.29, 0.0, 1.0))
    * smoothstep(1.935, 1.955, rr) * (1.0 - smoothstep(2.235, 2.255, rr));
  float f = 0.17 * exp(-pow((rr - 2.3) / 0.008, 2.0));
  float d = c + b + a + f;
  // Ringlets, each kept only while it is wider than a pixel (fp: a pixel's width across the
  // rings), so a long lens shows them and nothing shimmers.
  float k1 = clamp(1.0 - fp * 420.0 / 3.0, 0.0, 1.0);
  float k2 = clamp(1.0 - fp * 1400.0 / 3.0, 0.0, 1.0);
  float k3 = clamp(1.0 - fp * 700.0 * 4.0 / 3.0, 0.0, 1.0);
  // The many ringlets the film shows even from afar.
  d *= 1.0 - 0.2 * k1 * (b + a) * (0.5 + 0.5 * sin(rr * 420.0) * sin(rr * 170.0 + 1.0));
  // Close by, the fine ringlets show.
  d *= 1.0 - uDetail * 0.45 * k2 * (0.5 + 0.5 * sin(rr * 1400.0) * sin(rr * 530.0 + 2.0));
  d *= 1.0 - uDetail * 0.35 * k3 * (fbm(vec2(rr * 700.0, 0.5)) - 0.25);
  // In the close-up, the ringlets the film shows: a few pixels each, light and dark.
  float rl = 0.0;
  for (int i = 0; i < 4; i++) {
    float fq = 70.0 * pow(2.0, float(i));
    rl += clamp(1.0 - fp * fq * 1.2, 0.0, 1.0) * (noise(vec2(rr * fq, 3.1 + float(i) * 7.0)) - 0.5) / (1.0 + float(i) * 0.5);
  }
  d *= 1.0 + uSExp.z * 0.9 * rl;
  return clamp(d, 0.0, 1.0);
}

// Saturn is squashed: the polar radius is 0.902 of the equatorial one. The first hit on the
// planet along a ray, or 1e9.
const float FLAT = 0.902;
float hitPlanet(vec3 ro, vec3 rd){
  vec3 o = vec3(ro.x, ro.y / FLAT, ro.z), d = vec3(rd.x, rd.y / FLAT, rd.z);
  float a = dot(d, d), b = dot(o, d), h = b * b - a * (dot(o, o) - 1.0);
  if (h <= 0.0) return 1e9;
  float t = (-b - sqrt(h)) / a;
  return t > 0.0 ? t : 1e9;
}

vec3 saturn(vec2 uv){
  vec3 ro = uSCam;
  vec3 rd = normalize(uSFw + uSFov * (uv.x * uSRt + uv.y * uSUp));
  vec3 L = uSunDir;
  vec2 ul = lensUv(uv);
  vec3 col = pointStars(normalize(uSFw + uSFov * (ul.x * uSRt + ul.y * uSUp)));
  // The planet.
  float ts = hitPlanet(ro, rd);
  // The rings.
  float tr = abs(rd.y) > 1e-5 ? -ro.y / rd.y : -1.0;
  vec3 pr = ro + rd * tr;
  float rr = length(pr.xz);
  float ring = (tr > 0.0 && rr > 1.24 && rr < 2.33) ? ringDensity(rr, tr * uSFov / uRes.y / max(abs(rd.y), 0.002)) : 0.0;
  if (ts < 1e8) {
    vec3 p = ro + rd * ts;
    vec3 n = normalize(vec3(p.x, p.y / (FLAT * FLAT), p.z));
    // The backlit crescent, matched to the film's first view: light wraps well past the
    // terminator (film license; the true sliver would be a few pixels), saturated near the
    // edge and falling off exponentially into the night side.
    float ndl = dot(n, L);
    float u = max(0.042 - ndl, 0.0);
    float lit = exp(-6.2 * u - 26.0 * u * u);
    // The day side keeps a gentle gradient towards the subsolar point.
    lit *= mix(1.0, 1.35, smoothstep(0.04, 0.9, ndl)) * 3.9;
    // The close-up's light, read off the film's close-up frames: brightness grows about as
    // ndl^1.45 from the terminator, with only a thin soft edge into the night.
    float near = (5.4 * pow(max(ndl, 0.0), 1.45) + 0.03 * smoothstep(-0.06, 0.02, ndl)) / 0.8;
    lit = mix(lit, near, uSExp.z);
    // The rings' shadow on the planet.
    float tsh = -p.y / L.y;
    vec3 q = p + L * tsh;
    float rq = length(q.xz);
    if (tsh > 0.0 && rq > 1.24 && rq < 2.33) lit *= pow(1.0 - ringDensity(rq, 0.01) * 0.85, 1.6);
    float lon = atan(p.z, p.x);
    float band = 0.5 + 0.5 * sin(p.y * 26.0 + sin(p.y * 7.0) * 1.6 + fbm(vec2(lon * 2.0, p.y * 9.0)) * 1.4);
    // Close by, finer bands and storms in the clouds.
    band += uDetail * 0.25 * (fbm(vec2(lon * 14.0, p.y * 70.0)) - 0.5) + uDetail * 0.12 * sin(p.y * 160.0);
    // Close by, the clouds turn tactile: long streaks drawn out along the latitudes, eddies
    // where bands shear, and a fine grain.
    float warp = fbm(vec2(lon * 3.0, p.y * 30.0));
    float swirl = fbm(vec2(lon * 2.0 + warp * 1.4, p.y * 70.0)) - 0.5;
    float streak = fbm(vec2(lon * 4.0 + warp * 0.6, p.y * 260.0)) - 0.5;
    float grain = fbm(vec2(lon * 25.0, p.y * 900.0)) - 0.5;
    band += uDetail * (0.16 * swirl + 0.34 * streak + 0.12 * grain);
    // In the close-up the bands are soft: the light's falloff carries the picture.
    band = mix(band, 0.62 + (band - 0.5) * 0.35, uSExp.z);
    vec3 albedo = mix(vec3(0.72, 0.6, 0.48), vec3(0.98, 0.92, 0.84), clamp(band, 0.0, 1.0));
    // A little olive where the light grazes towards the terminator.
    albedo *= mix(vec3(0.9, 0.86, 0.66), vec3(1.0), smoothstep(0.0, 0.7, ndl + 0.15));
    // Dramatic light: the night side is black.
    // The very edge is a little softer, as in the film (the haze at the limb).
    lit *= smoothstep(-0.02, 0.16, dot(n, -rd));
    col = albedo * mix(mix(vec3(0.97, 0.91, 0.96), vec3(1.0, 0.93, 0.86), uDetail), vec3(1.24, 1.02, 0.9), uSExp.z) * lit * uSExp.x;
    // Light through the thin upper atmosphere, strongest looking towards the star.
    float rim = pow(1.0 - max(dot(n, -rd), 0.0), 5.0);
    col += vec3(1.0, 0.88, 0.7) * rim * (0.2 + 1.6 * pow(max(dot(rd, L), 0.0), 2.0)) * smoothstep(-0.05, 0.35, dot(n, L));
    // Faint reflected light on the night limb, only in the reverse angle.
    col += vec3(0.11,0.09,0.08)*rim*(1.0-smoothstep(1.6,2.0,length(ro)));
    // With the Sun just behind the limb (06, ten o'clock), the haze there lights up: one cream
    // edge on the dark globe, fading round the limb as it turns away from the Sun.
    float edge = pow(1.0 - max(dot(n, -rd), 0.0), 8.0) * pow(max(dot(rd, L), 0.0), 300.0);
    col += vec3(1.0, 0.9, 0.76) * edge * 3.0 * (1.0 - uSExp.z);
  } else {
    // The star, where nothing covers it.
    float sd = max(dot(rd, L), 0.0);
    // The Sun: from Saturn a hard, tiny disc (about 3.4 arcminutes) and a little glow; the
    // flare canvas adds the rest.
    float sa = acos(clamp(sd, -1.0, 1.0));
    float pix = uSFov / uRes.y;
    col += vec3(1.0, 0.96, 0.9) * (exp(-pow(sa / max(pix * 1.6, 0.0005), 2.0)) * 8.0 + exp(-sa / 0.006) * 0.05);
  }
  if (ring > 0.0 && tr < ts) {
    // The planet's shadow across the rings.
    vec3 o2 = vec3(pr.x, pr.y / FLAT, pr.z), d2 = vec3(L.x, L.y / FLAT, L.z);
    float a2 = dot(d2, d2), b2 = dot(o2, d2), h2 = b2 * b2 - a2 * (dot(o2, o2) - 1.0);
    float shade = (h2 > 0.0 && -b2 + sqrt(h2) > 0.0) ? 0.12 : 1.0;
    // From the lit side the rings scatter light back; from below they glow through,
    // brightest looking towards the star.
    float litSide = step(0.0, ro.y * L.y);
    float fwd = pow(max(dot(rd, L), 0.0), 4.0);
    // From the lit side the rings scatter sunlight back; from below only a little light
    // gets through the thinner parts.
    vec3 tint = mix(vec3(0.93, 0.78, 0.76), vec3(1.0, 0.72, 0.6), uSExp.z);
    // Close up, only the dense rings glow; the thin C ring is a dark veil.
    tint *= mix(1.0, smoothstep(0.25, 0.6, ring), uSExp.z);
    vec3 ringCol = tint * (litSide * (0.7 + 0.6 * fwd) + (1.0 - litSide) * (0.33 + 0.12 * fwd)) * shade;
    // Seen almost edge-on, a line of sight crosses far more of the rings: even the thin C ring
    // turns nearly opaque and darkens the clouds behind it.
    float alpha = ring * 0.9;
    alpha = mix(alpha, 1.0 - pow(1.0 - alpha, clamp(0.1 / max(abs(rd.y), 0.001), 1.0, 10.0)), uSExp.z);
    col = mix(col, ringCol * uSExp.y, alpha);
  }
  return col;
}

// One sky from the planet to the still sky. The wormhole grows in the planet's sky, bending its
// stars; the plunge opens it into the tunnel's mouth; the tunnel's far end opens onto the
// still sky past it. Each pixel draws only what it shows.
vec3 departure(vec2 uv){
  if (uStill > 0.999) return holeSky(uv);
  if (uCalm >= 0.999) return calmSky(uv);
  vec2 d = uv - uWormC;
  float R = uWormR;
  float r = R > 0.0 ? length(d) / R : 1e3;
  float px = R > 0.0 ? 1.0 / (uRes.y * R) : 1.0;
  vec3 col;
  if (r < 1.0) {
    col = vec3(0.0);
    // The opening onto the tunnel spreads from the core out (uIn, the plunge's one radial
    // coordinate), its edge soft over a third of the sphere: inside it the tunnel, drawn in the
    // sphere's own frame (uTube), outside it the glass and the far side. Past the border it is
    // all tunnel.
    float edgeR = -0.25 + 1.6 * uIn;
    float open = uIn >= 0.999 ? 1.0 : 1.0 - smoothstep(edgeR - 0.35, edgeR, r);
    if (open < 0.999) {
      float a = atan(d.y, d.x);
      vec2 n = vec2(cos(a), sin(a));
      vec3 glass = farSide(n, r);
      // The glass catches the light: a faint reflection across its upper left.
      glass += vec3(0.55, 0.6, 0.68) * 0.06 * smoothstep(0.55, 0.92, r) * pow(max(0.0, dot(n, vec2(-0.6, 0.8))), 3.0);
      col = glass * (1.0 - open);
    }
    if (open > 0.001) col += tubeView(uv) * open;
  } else {
    // Outside: the planet's sky, dimmed in a dark ring hugging the sphere (what would be
    // there is bent away), with its stars drawn into short arcs close to the rim. It stays as
    // it is through the plunge: the real sky has no galaxy band this way (the wormhole is 52
    // degrees off the galactic plane), and the mouth grows over all of it.
    {
      vec3 sky = saturn(uv);
      if (R > 0.0) {
        // A quarter of a radius of dark round the rim, and the arcs of lensed stars from just
        // off it out to about a third of a radius.
        sky *= mix(0.15, 1.0, smoothstep(1.0, 1.25, r));
        float halo = smoothstep(1.01, 1.05, r) * (1.0 - smoothstep(1.12, 1.35, r));
        if (halo > 0.0) for (int k = 0; k < 2; k++){
          float fk = float(k);
          float a = atan(d.y, d.x);
          // Two layers of arcs: long round the rim (few cells per turn), short out from it
          // (many per unit of log r), creeping round slowly.
          vec2 arcs = vec2(a * (1.4 + fk * 0.9) + uClock * 0.03, log(r) * (34.0 + fk * 16.0)) + fk * 4.3;
          sky += stars2(arcs, 9.0) * halo * (1.8 - fk * 0.6) * uReveal;
        }
      }
      col = sky;
    }
  }
  // Once inside, skip the rim work in pixels far from its narrow highlight (0.17 of a radius).
  if (R > 0.0 && (uIn < 0.999 || abs(r - 1.0) < 0.17)) {
    float a = atan(d.y, d.x);
    // The rim, glass: a fine line that catches the light in two places and fades between,
    // a softer edge just inside it (the glass's thickness). Once through it is the mouth's
    // edge, brighter, and in the calm it fades.
    // The light catches it upper left (2.2 rad) and, fainter and tighter, lower right (-0.9).
    float catchLight = pow(0.5 + 0.5 * cos(a - 2.2), 3.0) + 0.7 * pow(0.5 + 0.5 * cos(a + 0.9), 6.0);
    // The line about a pixel wide; the glass's inner edge 1.8% of a radius in, softer.
    float w = max(px * 1.1, 0.002);
    float line = exp(-pow((r - 1.0) / w, 2.0));
    float inner = exp(-pow((r - 0.982) / max(px * 2.5, 0.006), 2.0));
    // The exposed glass lip is thinner after crossing; the rim still clips at the viewport.
    float visibleRim = 1.0 - smoothstep(0.12, 0.17, abs(r - 1.0));
    float amp = mix(1.0, 0.85, uIn) * mix(1.0, visibleRim, step(0.999, uIn));
    col += vec3(0.82, 0.87, 0.95) * (line * (0.12 + 0.7 * catchLight) + inner * 0.12 * (0.3 + catchLight)) * amp * uReveal;
    col += vec3(0.5, 0.58, 0.7) * exp(-abs(r - 1.0) / 0.03) * 0.06 * (0.4 + catchLight) * amp;
    // From far it is a tiny bright point dead ahead, before it is big enough to show anything
    // (gone once its radius passes 8% of the height).
    float far = 1.0 - smoothstep(0.015, 0.08, R);
    col += vec3(0.95, 0.93, 1.0) * (exp(-length(d) * 420.0) * 2.2 + exp(-length(d) * 60.0) * 0.12) * far;
  }
  // The ship's window frame over the whole view, from the plunge until the calm opens.
  return cockpit(uv, col, uCabin);
}
`;

const TONE = `
vec3 tone(vec3 col){
  col = 1.0 - exp(-col * 1.2);
  return pow(col, vec3(0.9));
}
`;

/**
 * The departure, and the star in its still sky (unbent: this program has no ray marcher).
 * With OES_standard_derivatives the painted tunnel's u has no seam (shader.ts, wallU).
 */
export const departureFragment = (derivatives: boolean): string => `${
  derivatives ? '#extension GL_OES_standard_derivatives : enable\n#define DERIVATIVES 1\n' : ''
}${COMMON}${DEPARTURE}${TONE}
void main(){
  vec2 uv0 = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  vec3 col = departure(uv0) * uDawn;
  if (uStar > 0.0) col += farLight(holeUv(uv0)) + starStreak(uv0);
  gl_FragColor = vec4(tone(col * uGain), 1.0);
}`;

/** The black hole, ray marched from the star onwards: the lens, the disk, the skim. */
export const HOLE_FRAGMENT = `${COMMON}${DISK}${TONE}
void main(){
  vec2 uv0 = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  // uGain: E, linear, before the tone (the plunge's and, from the orbit on, the passage's).
  vec3 col = hole(uv0) + farLight(holeUv(uv0)) + starStreak(uv0);
  gl_FragColor = vec4(tone(col * uGain), 1.0);
}`;

export const UNIFORMS = [
  'uRes',
  'uTime',
  'uClock',
  'uDist',
  'uTilt',
  'uYaw',
  'uRoll',
  'uFov',
  'uWarp',
  'uSteps',
  'uShift',
  'uLook',
  'uWormC',
  'uWormR',
  'uIn',
  'uPhone',
  'uReveal',
  'uPlanet',
  'uPan',
  'uCalm',
  'uStill',
  'uFlash',
  'uTunC',
  'uCock',
  'uSFov',
  'uSCam',
  'uSFw',
  'uSRt',
  'uSUp',
  'uSunDir',
  'uDawn',
  'uStarExp',
  'uDetail',
  'uSExp',
  'uStar',
  'uFocus',
  'uNear',
  'uFlow',
  'uOuter',
  'uVein',
  'uBent',
  'uLayers',
  'uTubeV',
  'uTube',
  'uGain',
  'uCabin',
  'uSky',
  'uSkyRot',
  'uSkyOn',
] as const;

/** The catalogue's cube map sits on this texture unit, past the painted layers. */
export const SKY_UNIT = 3;

/** The painted layers' samplers, on texture units 0 to 2 in this order (layers.ts). */
export const LAYER_SAMPLERS = ['uWall', 'uStreaks', 'uGlow'] as const;
