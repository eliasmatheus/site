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

export const VERTEX = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }';

const COMMON = `
precision highp float;
uniform vec2 uRes; uniform float uTime; uniform float uClock;
uniform float uDist, uTilt, uYaw, uRoll, uFov, uWarp, uSteps;
uniform vec2 uShift;
uniform float uStar, uFocus;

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
  return normalize(fw + uFov * (uv.x * rt + uv.y * up));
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
  return c * twinkle * uStar * (1.0 - uFocus);
}

// The sky past the wormhole, by direction, so the black hole's lens can bend it: fine stars, a
// few small galaxies, a nebula to one side. Both programs draw it the same way.
vec3 skyDir(vec3 d){
  vec3 c = stars(d) * 0.9;
  vec2 q = d.xz / (1.25 + d.y);
  float neb = pow(fbm(q * 3.0 + 11.0), 6.0) * smoothstep(0.35, 0.85, dot(d, normalize(vec3(-0.9, 0.25, 0.2))));
  c += vec3(0.95, 0.78, 0.62) * neb * 0.7;
  vec3 cell = floor(d * 12.0), f = fract(d * 12.0) - 0.5;
  c += vec3(1.0, 0.82, 0.62) * step(0.96, hash(cell + 21.0)) * exp(-dot(f, f) * 400.0) * 0.5;
  return c;
}

// The sky past the wormhole as the camera sees it, unbent.
vec3 holeSky(vec2 uv0){
  return skyDir(holeRay(holeCam(), holeUv(uv0)));
}
`;

const DISK = `
uniform float uNear, uFlow;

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
  float fade = 1.0 - smoothstep(6.5, 14.0, rr);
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
    float along = da * rr + uFlow;
    vec2 c = vec2(along * 0.9, rr * 5.0);
    float fw = max(fa * 0.9, fp * 5.0);
    float bank = fbmAA(c * vec2(0.5, 1.0) + 2.0, fw);
    float puff = fbmAA(c * 2.6 + bank * 1.8, fw * 2.6);
    float wisp = fbmAA(vec2(along * 0.4, rr * 24.0) + puff * 1.2, max(fa * 0.4, fp * 24.0));
    float cloud = bank * 0.5 + puff * 0.4 + wisp * 0.3;
    // Lit from the hot inner disk: the tops bright cream, the gaps between them gold and brown.
    vec3 cream = vec3(1.0, 0.94, 0.82), gold = vec3(0.92, 0.7, 0.44), deep = vec3(0.36, 0.25, 0.16);
    vec3 cc = mix(deep, mix(gold, cream, smoothstep(0.5, 0.8, cloud)), smoothstep(0.28, 0.62, cloud));
    cc *= (0.35 + 1.6 * emit) * mix(1.0, boost, 0.35) * 1.15;
    // Only near the camera: far off the clouds are finer than a pixel and the streaks hold.
    float w = uNear * smoothstep(8.0, 2.0, length(hit.xz - cam.xz));
    col = mix(col, cc, w);
    alpha = mix(alpha, edge * fade * smoothstep(0.22, 0.5, cloud), w);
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
  // A pixel's angle, and the path travelled: a pixel's width at the disk is about their product.
  float pix = uFov / uRes.y;
  float travelled = 0.0;
  for (int i = 0; i < 260; i++){
    if (float(i) >= uSteps) break;
    float r2 = dot(p, p), r = sqrt(r2);
    if (r < 1.0 || (falls && r < 1.6)) { captured = true; break; }
    // Outward bound and past the disk (and its glow), nothing more to meet: what is left of
    // the bending is small.
    if (!passed && dot(p, v) > 0.0) { passed = true; front = a; }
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
        col += dc * (1.0 - a); a += al * (1.0 - a);
      }
    }
    travelled += dt;
    p = pn;
    if (a > 0.98) break;
  }
  if (!passed) front = a;
  captured = captured || falls;
  vec3 bg = captured ? vec3(0.0) : skyDir(normalize(v));
  col += bg * (1.0 - a);
  // Haze: warm-white glow with a cold blue edge, hugging the inner disk; none inside the
  // shadow, which stays black.
  col += (vec3(1.0, 0.86, 0.68) * 0.05 + vec3(0.25, 0.35, 0.5) * 0.02) * haze * (1.0 - 0.6 * a) * (captured ? 0.0 : 1.0);
  // Photon ring: rays whose impact parameter sits just outside the critical one (3*sqrt(3)/2)
  // circle the hole before escaping and draw a thin, hot line on the shadow's edge.
  float b = sqrt(h2);
  // About a pixel wide whatever the distance, so it reads as a line against the glow.
  float rw = max(0.012, 1.2 * uDist * uFov / uRes.y);
  float ring = exp(-pow((b - 2.6) / rw, 2.0)) + 0.3 * exp(-pow((b - 2.63) / (rw * 4.0), 2.0));
  // A thin, hot line drawn on the shadow's edge, over the lensed glow that hugs it; the gas in
  // front of the hole hides it.
  col += vec3(1.0, 0.88, 0.55) * ring * (captured ? 0.0 : 1.0) * 1.4 * (1.0 - front);
  return col;
}
`;

const DEPARTURE = `
uniform vec2 uWormC; uniform float uWormR, uIn, uReveal;
uniform vec3 uSExp;
uniform float uDawn, uPlanet, uPan, uCalm, uStill, uFlash, uSFov, uStarExp, uDetail;
uniform vec2 uTunC; uniform vec3 uCock;
uniform vec3 uSCam, uSFw, uSRt, uSUp, uSunDir;

// Screen-space stars, for the wormhole views.
vec3 stars2(vec2 q, float sc){
  vec2 c = floor(q * sc), f = fract(q * sc) - 0.5;
  float h = hash(vec3(c, 4.0));
  float s = step(0.968, h) * smoothstep(0.3, 0.0, length(f)) * (0.4 + 0.6 * hash(vec3(c, 9.0)));
  return s * mix(vec3(1.0, 0.86, 0.7), vec3(0.72, 0.84, 1.0), hash(vec3(c, 2.0)));
}

// The tunnel (keyframe 09), seen through a wide lens from near its wall: rings of light wheel
// past, the universe is smeared along the walls in silver-blue and amber, sparks streak out of
// the far end, a blue-white glare a little right of center. At the bottom, the ship's window.
vec3 tunnel(vec2 uv){
  // The tube bends: the nearer a ring (the further out on screen), the further left its
  // center, so the far end sits off to the right of the big rings round us.
  float r0 = length(uv - uTunC);
  vec2 t = uv - (uTunC + vec2(-0.32, -0.05) * smoothstep(0.0, 0.9, r0));
  float r = length(t), a = atan(t.y, t.x);
  // Depth along the tube, and the same rushing towards us.
  float z = 0.42 / (r + 0.015);
  float zz = z + uClock * 4.0;
  float go = 1.0 - uCalm;
  // A slow twist, so the walls wheel as they pass.
  float tw = a + z * 0.06 + uClock * 0.12 * go;
  vec2 around = vec2(cos(tw), sin(tw));
  // The universe smeared on the walls: long streaks of galaxies, dark dust lanes across them.
  // Near the far end the walls are finer than a pixel: they give way to its glare.
  float wallW = smoothstep(0.04, 0.18, r);
  float smear = fbm(around * 2.2 + vec2(zz * 0.05, -zz * 0.035));
  float dust = fbm(around * 5.0 + vec2(3.0 + zz * 0.11, zz * 0.08));
  vec3 c = vec3(0.008, 0.018, 0.045) + vec3(0.05, 0.08, 0.15) * smear * wallW;
  // Amber galaxies on one side of the tube, silver-blue on the other, as in the frame.
  float warm = smoothstep(-0.4, 0.8, around.x * 0.8 - around.y * 0.5 + (fbm(around * 1.4 + 6.0) - 0.5) * 1.6);
  vec3 gal = mix(vec3(0.55, 0.72, 1.0), vec3(1.0, 0.62, 0.3), warm);
  c += gal * smoothstep(0.42, 0.75, smear) * 1.5 * smoothstep(0.3, 0.6, dust) * wallW;
  c += vec3(0.9, 0.85, 0.8) * stars2(vec2(tw * 9.0, zz * 0.4), 8.0) * 0.8 * wallW;
  // Rings of light, one after another down the tube: evenly spaced in depth, so each is a
  // little smaller than the last, and each only part of a turn.
  float ph = -log(r) * 20.0 + uClock * 9.0 + (smear - 0.5) * 2.6 + sin(a * 2.0 + z * 0.3) * 0.9;
  // Wide, glossy bands, the walls' own light wrapped round them, with a bright crest.
  float ring = pow(0.5 + 0.5 * cos(ph), 4.0) * (0.35 + 0.9 * smear) + pow(0.5 + 0.5 * cos(ph), 30.0) * 0.5;
  float arc = smoothstep(0.3, 0.7, fbm(around * 1.3 + floor(ph / 6.2832 + 0.5) * 1.7));
  vec3 ringCol = mix(vec3(0.62, 0.78, 1.0), vec3(1.0, 0.7, 0.42), warm * 0.85);
  c += ringCol * ring * arc * 1.4 * go * wallW;
  // Sparks out of the far end.
  for (int k = 0; k < 2; k++){
    float bins = k == 0 ? 60.0 : 140.0;
    float u = (a / 6.2832 + 0.5) * bins;
    float lane = floor(u), across = abs(fract(u) - 0.5) * 2.0;
    float zk = z * (k == 0 ? 0.5 : 0.85) + uClock * (k == 0 ? 2.6 : 4.2) + hash(vec3(lane, 1.0, float(k))) * 9.0;
    float cell = floor(zk), along = fract(zk);
    float h = hash(vec3(lane, cell, 3.0 + float(k)));
    float on = step(k == 0 ? 0.9 : 0.95, h);
    float streak = on * pow(1.0 - across, 8.0) * smoothstep(0.0, 0.1, along) * smoothstep(0.8, 0.2, along);
    vec3 tint = mix(vec3(0.72, 0.86, 1.0), vec3(1.0, 0.7, 0.4), step(0.6, hash(vec3(lane, cell, 8.0))));
    c += tint * streak * (k == 0 ? 0.9 : 0.5) * go;
  }
  // Through the mouth's wall, the universe outside passes on both sides: a galaxy band
  // stretched flat by the speed, cream and amber with dark dust lanes, blue-white stars.
  vec2 bq = vec2((uv.x - uTunC.x) * 1.3 - uClock * 0.6 * sign(uv.x - uTunC.x), (uv.y - uTunC.y * 0.6) * 9.0);
  float band = exp(-pow((uv.y - uTunC.y * 0.6) / 0.13, 2.0)) * smoothstep(0.28, 0.7, abs(uv.x - uTunC.x));
  float bandTex = fbm(bq + 4.0) * (0.45 + 0.75 * smoothstep(0.35, 0.65, fbm(bq * vec2(1.0, 2.4) + 9.0)));
  vec3 bandCol = mix(vec3(0.95, 0.72, 0.46), vec3(1.0, 0.95, 0.88), smoothstep(0.5, 0.8, bandTex));
  c += bandCol * band * smoothstep(0.3, 0.75, bandTex) * 0.9 * mix(1.0, 0.4, uCalm);
  c += vec3(0.75, 0.86, 1.0) * stars2(vec2(bq.x * 0.6, bq.y * 2.2) + 2.0, 40.0) * band * 2.0;
  // Lit from the far end, darker towards the screen's edge.
  c *= 0.5 + 0.7 * exp(-r * 1.6);
  // The far end: a blue-white glare with a few rays; in the calm it opens and softens.
  float open = mix(0.07, 0.1, uCalm);
  float rays = pow(fbm(vec2(a * 6.0, 1.7) + uClock * 0.05), 4.0);
  c += vec3(0.7, 0.86, 1.0) * (exp(-r / open) * mix(2.4, 0.7, uCalm) + exp(-r / (open * 3.0)) * mix(0.25, 0.12, uCalm));
  c += vec3(0.7, 0.85, 1.0) * rays * exp(-r * 4.0) * 0.3 * go;
  // The calm: the walls go dark and still.
  c *= 1.0 - 0.8 * uCalm * smoothstep(0.05, 0.3, r);
  c += vec3(0.8, 0.9, 1.0) * uFlash * 0.2;
  // The ship's window along the bottom (uCock: its top edge over the bottom, its half width,
  // its center): a dark frame catching a little of the tunnel, a thin lit edge.
  float edge = -0.5 + uCock.x - max(0.0, abs(uv.x - uCock.z) - uCock.y) * 0.9;
  float px = 1.0 / uRes.y;
  float below = smoothstep(edge + px, edge - px, uv.y);
  vec3 frameCol = vec3(0.01, 0.013, 0.022) + c * 0.06;
  float lip = exp(-pow((uv.y - edge) / (1.5 * px), 2.0)) * 0.5 + exp(-pow((uv.y - edge + 0.012) / (1.2 * px), 2.0)) * 0.18;
  c = mix(c, frameCol, below * (1.0 - uStill)) + vec3(0.55, 0.62, 0.72) * lip * (1.0 - uStill);
  return c;
}

// The wormhole bends our sky: a star seen near the sphere is really further in, pushed out
// along the radius (the same law the catalogue's stars follow, starfield.ts).
vec2 lensUv(vec2 uv){
  vec2 d = uv - uWormC;
  float r = length(d);
  if (uWormR <= 0.0 || r <= uWormR) return uv;
  return uv - d / r * uWormR * uWormR / r * 0.85;
}

// A wormhole is a sphere (keyframe 08, its "-alt" version): dark and subtle, a lens more than a
// window. Through it, the sky on the other side (the still sky we come out into), all of it
// squeezed in, the far side's stars and its dusty nebula packed towards the rim; a thin silver
// rim; round it, a dark ring and our own stars bent outward, drawn into fine arcs.
vec3 wormhole(vec2 uv, vec3 sky){
  // Not out yet (the camera is still at the planet): only the sky.
  if (uWormR <= 0.0) return sky;
  vec2 d = uv - uWormC;
  float R = uWormR;
  float r = length(d) / R;
  float a = atan(d.y, d.x);
  vec2 around = vec2(cos(a), sin(a));
  // A pixel in units of the sphere's radius.
  float px = 1.0 / (uRes.y * R);
  vec3 col;
  if (r < 1.0) {
    // Straight through at the center; towards the rim the rays turn further and further,
    // until they look back the way we came.
    float th = r * r * 2.5 + r * 0.45;
    vec3 cam = holeCam();
    vec3 fw = normalize(-cam), rt = normalize(cross(vec3(0, 1, 0), fw)), up = cross(fw, rt);
    vec3 dir = cos(th) * fw + sin(th) * (around.x * rt + around.y * up);
    vec3 far = skyDir(dir);
    // Packed towards the rim the far sky would fizz: it fades into a dark band first.
    // The far side's dust, squeezed and smeared by the lens: a dim warm haze.
    vec2 dq = dir.xz / (1.3 + dir.y);
    float haze = pow(fbm(dq * 2.4 + 11.0), 3.0) * smoothstep(-0.2, 0.6, dot(dir, normalize(vec3(-0.9, 0.25, 0.2))));
    col = (far * 1.7 + vec3(0.9, 0.72, 0.56) * haze * 0.35) * (1.0 - smoothstep(0.72, 0.95, r)) + vec3(0.008, 0.01, 0.016);
    // A faint sheen across the glassy face, brighter to one side.
    col += vec3(0.5, 0.55, 0.62) * 0.03 * smoothstep(0.5, 0.95, r) * (0.6 + 0.4 * dot(around, vec2(0.7, 0.7)));
    // The rim's echo just inside it.
    col += vec3(0.75, 0.8, 0.88) * exp(-pow((r - 0.965) / max(px * 1.2, 0.004), 2.0)) * 0.18;
  } else {
    // Our own sky (the planet's, bent by lensUv), dimmed in a dark ring hugging the sphere:
    // what would be there is bent away.
    col = sky * mix(0.15, 1.0, smoothstep(1.0, 1.3, r));
    // Close to the rim, our stars are drawn out round it into fine arcs.
    float halo = smoothstep(1.02, 1.08, r) * exp(-(r - 1.0) * 2.6);
    for (int k = 0; k < 3; k++){
      float fk = float(k);
      vec2 arcs = vec2(a * (1.2 + fk * 0.9) + uClock * 0.03, log(r) * (30.0 + fk * 14.0)) + fk * 4.3;
      col += stars2(arcs, 9.0) * halo * (2.6 - fk * 0.6);
    }
  }
  // The rim: a hairline of silver, a touch brighter where it catches the light, and a soft
  // glow outside it.
  float lit = 0.75 + 0.25 * sin(a * 2.0 + 0.6);
  col += vec3(0.86, 0.9, 0.96) * exp(-pow((r - 1.0) / max(px * 1.1, 0.003), 2.0)) * 0.95 * lit;
  // The glass has thickness: a second, softer edge just inside, and a smoky band between.
  col += vec3(0.6, 0.66, 0.74) * exp(-pow((r - 0.985) / max(px * 2.5, 0.008), 2.0)) * 0.22 * (1.2 - lit);
  col += vec3(0.55, 0.62, 0.72) * exp(-abs(r - 1.0) / 0.035) * 0.1;
  col *= uReveal;
  col += sky * (1.0 - uReveal) * step(1.0, r);
  // From far it is a tiny bright point dead ahead, before it is big enough to show anything.
  float far = 1.0 - smoothstep(0.015, 0.08, R);
  col += vec3(0.95, 0.93, 1.0) * (exp(-length(d) * 420.0) * 2.2 + exp(-length(d) * 60.0) * 0.12) * far;
  return col;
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
    col = albedo * mix(mix(vec3(1.0, 0.88, 0.74), vec3(1.0, 0.93, 0.86), uDetail), vec3(1.24, 1.02, 0.9), uSExp.z) * lit * uSExp.x;
    // Light through the thin upper atmosphere, strongest looking towards the star.
    float rim = pow(1.0 - max(dot(n, -rd), 0.0), 5.0);
    col += vec3(1.0, 0.88, 0.7) * rim * (0.2 + 1.6 * pow(max(dot(rd, L), 0.0), 2.0)) * smoothstep(-0.05, 0.35, dot(n, L));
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
    vec3 tint = mix(vec3(0.95, 0.74, 0.52), vec3(1.0, 0.72, 0.6), uSExp.z);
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

// One sky from the planet to the wormhole's mouth: the planet's camera keeps flying, and the
// wormhole grows in the same sky, bending its stars, until we are inside.
vec3 departure(vec2 uv){
  vec3 sky = uIn < 0.999 ? saturn(uv) : vec3(0.0);
  vec3 col = uIn < 0.999 && uStill < 0.999 ? wormhole(uv, sky) : vec3(0.0);
  // The plunge: once the sphere fills the view, the tunnel takes over.
  if (uIn > 0.001 && uStill < 0.999) col = mix(col, tunnel(uv), uIn);
  // Past the calm, the still sky on the other side: the one the black hole sits in.
  return uStill > 0.001 ? mix(col, holeSky(uv), uStill) : col;
}
`;

const TONE = `
vec3 tone(vec3 col){
  col = 1.0 - exp(-col * 1.2);
  return pow(col, vec3(0.9));
}
`;

/** The departure, and the star in its still sky (unbent: this program has no ray marcher). */
export const DEPARTURE_FRAGMENT = `${COMMON}${DEPARTURE}${TONE}
void main(){
  vec2 uv0 = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  vec3 col = departure(uv0) * uDawn + farLight(holeUv(uv0));
  gl_FragColor = vec4(tone(col), 1.0);
}`;

/** The black hole, ray marched from the star onwards: the lens, the disk, the skim. */
export const HOLE_FRAGMENT = `${COMMON}${DISK}${TONE}
void main(){
  vec2 uv0 = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  vec3 col = hole(uv0) + farLight(holeUv(uv0));
  gl_FragColor = vec4(tone(col), 1.0);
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
  'uWormC',
  'uWormR',
  'uIn',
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
] as const;
