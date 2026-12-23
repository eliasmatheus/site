import { openingEclipse } from './eclipse';
/**
 * The sky: a storm over the sea at the start (blue, silver-edged cloud bands, a thin coral line on
 * the horizon, stars in the gaps), and above the cloud a clear sky that turns to dawn. The real
 * stars to magnitude 6.5 (the site's catalogue, public/data/stars-j2000.bin) and the Milky Way on
 * the galactic plane, turned to a Brazilian latitude.
 *
 * Owner: Astra (the image). First version by Opus: a dome, so the sky survives a camera that
 * climbs and turns (the flat matte of round 2 did not).
 */
import { bandAt } from '../core/bands';
import { brightestExit } from './exits';
import { knotIndex } from '../core/journey';
import { daylight, naveLight } from './look';
import * as THREE from 'three';
import panorama from './storm.webp?url';
import type { StageModule } from '../core/stage';

const DEG = Math.PI / 180;

function equatorialToLocal(latDeg: number, lstHours: number, yawDeg: number): THREE.Matrix4 {
  const phi = latDeg * DEG;
  const th = lstHours * 15 * DEG;
  const m = new THREE.Vector3(Math.cos(th), Math.sin(th), 0);
  const e = new THREE.Vector3(-Math.sin(th), Math.cos(th), 0);
  const z = new THREE.Vector3(0, 0, 1);
  const up = m.clone().multiplyScalar(Math.cos(phi)).addScaledVector(z, Math.sin(phi));
  const north = m.clone().multiplyScalar(-Math.sin(phi)).addScaledVector(z, Math.cos(phi));
  const r = new THREE.Matrix4();
  r.set(e.x, e.y, e.z, 0, up.x, up.y, up.z, 0, -north.x, -north.y, -north.z, 0, 0, 0, 0, 1);
  return new THREE.Matrix4().makeRotationY(yawDeg * DEG).multiply(r);
}

const EQ_TO_GAL = new THREE.Matrix3().set(
  -0.0548755604,
  -0.8734370902,
  -0.4838350155,
  0.4941094279,
  -0.44482963,
  0.7469822445,
  -0.867666149,
  -0.1980763734,
  0.4559837762,
);

const VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0);
  gl_Position = p.xyww;
}`;

const FRAGMENT = /* glsl */ `
uniform mat3 uLocalToGal;
uniform sampler2D uClouds;
uniform vec3 uSun, uBand;
uniform float uStrength, uHome;
uniform vec3 uFog,uExitTint;
uniform vec3 uExitAxis;
uniform float uSpace, uBasin, uDay, uPhase;
uniform vec4 uEclipse;
uniform vec3 uDiamond;
uniform float uBlackout,uNave, uStorm, uDawn, uStars, uFogMix, uTime, uCool;
varying vec3 vDir;
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * noise(p); p *= 2.03; a *= 0.5; } return s; }
void main() {
  vec3 d = normalize(vDir);
  float e = d.y;
  float up = clamp(e, 0.0, 1.0);
  vec2 hz = normalize(vec2(d.x, d.z) + 1e-5);
  float ahead = max(dot(hz, normalize(vec2(-0.2, -1.0))), 0.0);

  // Six mirrored sectors meet continuously around the azimuth. Above the
  // cloud deck let the real star field take over, including at the pole.
  float az = atan(hz.x,-hz.y);
  float longitude = (az + 0.46) * (3.0 / 3.14159265) + 0.5;
  // One sky, the same inside the church and out (Elias, 20/12): no stretch, no lift in the nave.
  float lat = asin(up);
  float drift = sin(uTime * 0.055 + lat * 13.) * .004;
  vec2 uv = vec2(longitude + drift, 0.05 + lat * 1.75);
  vec3 cloud = texture2D(uClouds, uv).rgb;
  float gaps = smoothstep(.11, .37, lat);
  vec3 night = vec3(.002,.005,.014);
  vec3 storm = mix(cloud * vec3(.57,.72,.83) + night * .65,night,gaps);
  storm += vec3(.099,.024,.008) * exp(-abs(e - .003)*230.) * pow(ahead,4.);

  // A low sea bank scatters the light across the horizon beyond each
  // threshold. Reuse cloud detail for the folds, even in the mirror.
  if(uBasin>.001){
    float bank=exp(-abs(e)*12.)*uBasin;
    float alignment=max(0.,dot(d,uExitAxis));
    vec3 mist=vec3(.028,.052,.088)+uExitTint*pow(alignment,14.);
    storm=mix(storm,mist*(.78+cloud.g),.83*bank);
  }

  storm=mix(storm,vec3(dot(storm,vec3(.21,.72,.07)))*vec3(.69,.91,1.15),uNave);
  // Narrow hot core inside a much wider aureole, offset from the limb.
  float angle = length(d-uSun);
  vec3 dusk = mix(vec3(.16,.11,.18),vec3(.008,.008,.046),smoothstep(-.09,.48,e));
  dusk += vec3(.05,.015,.057)*exp(-abs(e-.09)*7.);
  float rise = smoothstep(.45,1.,uDawn);
  vec3 dawn = dusk + vec3(1.,.36,.123)*exp(-abs(e)*23.)*(.24+.74*ahead);
  dawn += rise * (vec3(.96,.32,.12)*exp(-angle*6.) + vec3(1.,.64,.29)*exp(-angle*28.)*3. +
    vec3(5.,4.,2.)*(1.-smoothstep(.014,.016,angle)));
  vec3 col = mix(storm, dawn, uDawn)*(0.28 + .72*max(uStorm,uDawn));

  // Grazing light catches the underside of the same banks we flew through.
  // The active exposure band supplies the hue, leaving dark sky above.
  float veil = exp(-abs(e - .09 - .13 * hz.x) * 4.6);
  vec3 vapour = texture2D(uClouds, vec2(longitude + drift, .09 + .8 * abs(e-.06))).rgb;
  float ridge = dot(vapour, vec3(.21,.72,.07));
  vec3 ink = vec3(.003,.005,.018) + uBand * (.018 + veil * (.092 + .58 * ridge));
  col = mix(col, ink, uStrength);

  // Same squall as the opening, now lit from below by the rising sun.
  vec3 morning = mix(vec3(.89,.33,.126),vec3(.025,.072,.155),smoothstep(-.04,.36,e));
  morning += vec3(1.,.73,.48) * ridge * (1. - smoothstep(.15,.68,e)) * 1.45;
  morning += vec3(1.,.56,.21) * (1.5*exp(-angle*10.) + 4.*(1.-smoothstep(.017,.02,angle)));
  col = mix(col,morning,uHome);

  // Look through the doorway into daylight before the camera starts climbing.
  if(uDay>.001){
    float clear=smoothstep(-.06,.295,e);
    vec3 day=mix(vec3(.77,.44,.19),vec3(.028,.208,.337),clear);
    day+=vec3(1.,.89,.66)*ridge*.74;
    col=mix(col,day,uDay);
  }

  // A single occultation on the dome, also visible to the mirrored camera.
  // The broken edge of the corona borrows detail from the existing storm.
  if(uPhase>.001){
    float altitude=length(d-uEclipse.xyz);
    float limb=altitude-uEclipse.w;
    float jewel=length(d-uDiamond);
    vec3 fire=mix(vec3(1.,.205,.056),vec3(1.,.73,.36),uDay);
    float glare=exp(-jewel*23.);
    float scatter=exp(-max(0.,limb)*6.);
    vec3 background=col;
    col+=fire*(1.-.55*uDay)*(.058+.76*ridge+.24*cloud.r)*scatter;
    float outside=smoothstep(-.001,.001,limb);
    vec3 shadow=mix(vec3(.004,.002,.006),vec3(.003,.007,.012),uDay);
    col=mix(shadow+fire*(.001+ridge*.006),col,outside);
    float corona=exp(-abs(limb)*115.)*(.23+2.*ridge+.45*cloud.r+.8*uDay);
    // In daylight the ring burns white and throws rays: a black disc in a crown, not a grey ball.
    float rays=.5+.5*sin(atan(d.x-uEclipse.x,d.y-uEclipse.y)*23.+cloud.g*6.);
    col+=vec3(1.,.86,.62)*uDay*outside*(exp(-limb*16.)*(.2+.25*rays)+exp(-limb*5.)*.08);
    col+=fire*(corona+glare*(.115+outside*.78));
    col+=vec3(1.,.72,.39)*(5.*exp(-jewel*210.)+.92*exp(-jewel*62.));
    col=mix(background,col,uPhase);
  }

  // The accretion disk is the only sunrise at In time.
  col=mix(col,vec3(.001,.002,.004)+ridge*vec3(.022,.028,.04),uSpace);
  // The Milky Way, through the gaps.
  if(uStars>.01 && e>0. && uDay<.99 && (uPhase<.01 || length(d-uEclipse.xyz)>uEclipse.w)){
    vec3 g = uLocalToGal * d;
    float b = asin(clamp(g.z, -1.0, 1.0));
    float l = atan(g.y, g.x);
    float core = exp(-l * l / 0.35);
    float w = 0.09 + 0.06 * core;
    float milky = exp(-(b / w) * (b / w)) * (0.35 + 0.65 * core);
    if(milky>.001){
      milky *= (fbm(g * 12.0) * 0.6 + fbm(g * 34.0) * 0.5) * (0.55 + 0.9 * fbm(g * 140.0));
      col += mix(vec3(0.6, 0.66, 0.9), vec3(1.0, 0.84, 0.7), core) * milky * 0.085 * uStars * smoothstep(0.0, 0.3, e) * mix(1.0, gaps, uStorm)*(1.-uDay);
    }
  }

  // The first job's dusk is blue and grey with one orange line at the horizon and the sun: the
  // violet of the dawn sky turns cold above, the warm stays low and towards the sun.
  if(uCool>.001){
    float lum=dot(col,vec3(.21,.72,.07));
    vec3 cold=lum*vec3(.35,.61,.98)+vec3(.009,.02,.04);
    float warm=exp(-max(e,0.)*16.)*(.35+.65*ahead)+exp(-angle*7.);
    // The disk's edge over a few pixels at any resolution, so it does not shimmer.
    vec3 fire=vec3(1.,.18,.025)*(.3*exp(-angle*9.) + 1.55*(1.-smoothstep(.012,.018,angle)));
    col=mix(col,cold + fire + vec3(.19,.046,.009)*warm*exp(-angle*3.),uCool);
  }
  col = mix(col, uFog, (1.-uSpace)*(1.0 - smoothstep(-0.08, -0.006, e)));
  col = mix(col, uFog, uFogMix);
  gl_FragColor = vec4(col*(1.-.97*uBlackout), 1.0);
  #include <colorspace_fragment>
}`;

const STAR_VERTEX = /* glsl */ `
attribute float aMag;
attribute float aBv;
uniform float uPx, uGain;
varying vec3 vCol;
varying float vA;
void main() {
  vec3 local = normalize((modelMatrix * vec4(position, 0.0)).xyz);
  vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0);
  gl_Position = p.xyww;
  float flux = pow(10.0, -0.4 * (aMag - 1.0));
  float air = smoothstep(-0.01, 0.2, local.y);
  vA = clamp(pow(flux, 0.42) * 1.6, 0.0, 3.0) * air * uGain;
  vA *= smoothstep(6.6, 4.2, aMag + (1.0 - air) * 2.0);
  gl_PointSize = max(1.5, uPx * clamp(1.3 + log2(1.0 + flux), 1.3, 3.8));
  float t = clamp((aBv + 0.3) / 1.9, 0.0, 1.0);
  vCol = t < 0.3 ? mix(vec3(0.66, 0.76, 1.0), vec3(1.0, 0.98, 0.95), t / 0.3)
                 : mix(vec3(1.0, 0.98, 0.95), vec3(1.0, 0.7, 0.42), (t - 0.3) / 0.7);
}`;

const STAR_FRAGMENT = /* glsl */ `
varying vec3 vCol;
varying float vA;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  gl_FragColor = vec4(vCol * vA * (1.0 - smoothstep(0.35, 1.0, d)), 1.0);
}`;

/**
 * The sun of the first job at knot position `k`: off to the east as he dives, swinging round over
 * the far shore as he arrives, then setting behind it while he stands beside the bridge. The sky
 * draws it, and the cumulus of the dive (stages/cumulus.ts) is lit from the same place.
 */
export function bridgeSunAt(k: number, out: THREE.Vector3): THREE.Vector3 {
  const approach = THREE.MathUtils.smoothstep(k, knotIndex('descend'), knotIndex('rebuildIn'));
  const azimuth = THREE.MathUtils.lerp(1.19, 0.06, approach);
  const altitude =
    0.032 - 0.42 * THREE.MathUtils.smoothstep(k, knotIndex('rebuildIn'), knotIndex('rebuild'));
  return out.set(Math.sin(azimuth), altitude, -Math.cos(azimuth)).normalize();
}

export const sky: StageModule = {
  id: 'env:sky',
  owner: 'astra',
  async create({ renderer }) {
    const texture = await new THREE.TextureLoader().loadAsync(panorama);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.MirroredRepeatWrapping;
    const group = new THREE.Group();
    const toLocal = equatorialToLocal(-13, 15.2, 168);
    const localToGal = EQ_TO_GAL.clone().multiply(
      new THREE.Matrix3().setFromMatrix4(toLocal).transpose(),
    );
    const uniforms = {
      uLocalToGal: { value: localToGal },
      uClouds: { value: texture },
      uSun: { value: new THREE.Vector3() },
      uFog: { value: new THREE.Color() },
      uBand: { value: new THREE.Color() },
      uExitAxis: { value: new THREE.Vector3() },
      uExitTint: { value: new THREE.Color() },
      uSpace: { value: 0 },
      uBasin: { value: 0 },
      uDay: { value: 0 },
      uPhase: { value: 0 },
      uEclipse: { value: new THREE.Vector4() },
      uDiamond: { value: new THREE.Vector3() },
      uHome: { value: 0 },
      uStrength: { value: 0 },
      uBlackout: { value: 0 },
      uCool: { value: 0 },
      uNave: { value: 0 },
      uStorm: { value: 1 },
      uDawn: { value: 0 },
      uStars: { value: 1 },
      uFogMix: { value: 0 },
      uTime: { value: 0 },
    };
    const emberNow = new THREE.Vector3();
    // High and to the right above the deck, clear of his body (Opus, integration).
    const sunbreak = new THREE.Vector3(0.38, 0.27, -1).normalize();
    const adWide = new THREE.Vector3(-0.26, 0.34, -1).normalize();
    const adTall = new THREE.Vector3(-0.2, 0.62, -1).normalize();
    const horizon = new THREE.Vector3(-0.38, 0.064, -1).normalize();
    const bridgeSun = new THREE.Vector3();
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(900, 48, 24),
      new THREE.ShaderMaterial({
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms,
      }),
    );
    dome.renderOrder = -2;
    dome.frustumCulled = false;
    group.add(dome);

    const starUniforms = { uPx: { value: renderer.getPixelRatio() }, uGain: { value: 0.6 } };
    const stars = new THREE.Points(
      new THREE.BufferGeometry(),
      new THREE.ShaderMaterial({
        vertexShader: STAR_VERTEX,
        fragmentShader: STAR_FRAGMENT,
        uniforms: starUniforms,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        transparent: true,
      }),
    );
    stars.renderOrder = -1;
    stars.frustumCulled = false;
    stars.matrixAutoUpdate = false;
    stars.matrix.copy(toLocal);
    group.add(stars);
    void fetch('/data/stars-j2000.bin')
      .then((r) => r.arrayBuffer())
      .then((buf) => {
        const f = new Float32Array(buf);
        const n = Math.floor(f.length / 5);
        const pos = new Float32Array(n * 3);
        const mag = new Float32Array(n);
        const bv = new Float32Array(n);
        for (let i = 0; i < n; i++) {
          pos[i * 3] = (f[i * 5] ?? 0) * 800;
          pos[i * 3 + 1] = (f[i * 5 + 1] ?? 0) * 800;
          pos[i * 3 + 2] = (f[i * 5 + 2] ?? 0) * 800;
          mag[i] = f[i * 5 + 3] ?? 9;
          bv[i] = f[i * 5 + 4] ?? 0.6;
        }
        stars.geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        stars.geometry.setAttribute('aMag', new THREE.BufferAttribute(mag, 1));
        stars.geometry.setAttribute('aBv', new THREE.BufferAttribute(bv, 1));
      })
      .catch(() => undefined);

    return {
      group,
      update(f) {
        group.position.copy(f.camera.position);
        const m = f.mood;
        uniforms.uSun.value.set(-282, 420, -1040).sub(f.camera.position).normalize();
        const home = THREE.MathUtils.smoothstep(f.k, knotIndex('photograph'), knotIndex('descent'));
        uniforms.uHome.value = home;
        uniforms.uSun.value.lerp(horizon, home).normalize();
        // The first job: a real dusk over the bridge, the sun low on the far shore, the sky free of
        // the trip's ink from the descent until the thread has lifted him into the night.
        const dusk =
          THREE.MathUtils.smoothstep(f.k, knotIndex('test') + 0.2, knotIndex('descend')) *
          (1 - THREE.MathUtils.smoothstep(f.k, knotIndex('rebuildOut'), knotIndex('thread') + 0.4));
        uniforms.uSun.value.lerp(bridgeSunAt(f.k, bridgeSun), dusk).normalize();
        bandAt(f.k, uniforms.uBand.value);
        uniforms.uStrength.value =
          f.colour *
            (1 - dusk) *
            (1 - THREE.MathUtils.smoothstep(f.k, knotIndex('rebuildOut'), knotIndex('thread'))) +
          0.04 *
            THREE.MathUtils.smoothstep(f.k, knotIndex('thread'), knotIndex('scale')) *
            (1 - THREE.MathUtils.smoothstep(f.k, knotIndex('scale'), knotIndex('dawnIn')));
        uniforms.uNave.value = naveLight(f.k);
        const basin =
          THREE.MathUtils.smoothstep(f.k, knotIndex('apse'), knotIndex('bay')) *
          (1 - THREE.MathUtils.smoothstep(f.k, knotIndex('shore'), knotIndex('roof')));
        uniforms.uBasin.value = basin;
        if (basin > 0) {
          const exit = brightestExit();
          uniforms.uExitAxis.value.subVectors(exit.position, f.camera.position).normalize();
          uniforms.uExitTint.value.copy(exit.color).multiplyScalar(0.125 * exit.power.value);
        }
        uniforms.uBlackout.value = f.lampOut;
        uniforms.uCool.value = dusk;
        const smooth = THREE.MathUtils.smoothstep;
        uniforms.uSpace.value =
          smooth(f.k, knotIndex('rebuildOut'), knotIndex('scale')) *
          (1 - smooth(f.k, knotIndex('dawn') + 0.4, knotIndex('photograph')));
        const emberPhase = 1 - smooth(f.k, knotIndex('lift') - 0.5, knotIndex('lift'));
        const day = daylight(f.k);
        const diamondPhase =
          smooth(f.k, knotIndex('burst') - 0.55, knotIndex('above')) *
          // Whole and opaque all the way across the deck, then gone before the boards.
          (1 - smooth(f.k, knotIndex('gate3'), knotIndex('pages')));
        // At the ad's place the storm keeps its eclipse, outside the portal, up and to the left
        // (neon/02; Opus, integration).
        const adPhase =
          smooth(f.k, knotIndex('shore') - 0.4, knotIndex('roof')) *
          // Gone before the portal: seen from the other side it would hang loose in the day.
          (1 - smooth(f.k, knotIndex('cloud') + 0.2, knotIndex('cloud') + 0.32));
        const tall = f.camera.aspect < 1;
        openingEclipse(emberNow, tall, f.s);
        const axis =
          f.k < knotIndex('lift')
            ? emberNow
            : adPhase > 0.001
              ? f.camera.aspect < 1
                ? adTall
                : adWide
              : sunbreak;
        const radius = axis === sunbreak ? 0.084 : axis === emberNow ? (tall ? 0.11 : 0.083) : 0.07;
        uniforms.uPhase.value = Math.min(1, emberPhase + diamondPhase + adPhase);
        uniforms.uEclipse.value.set(axis.x, axis.y, axis.z, radius);
        uniforms.uDiamond.value
          .set(-axis.z, 0, axis.x)
          .normalize()
          .multiplyScalar(radius)
          .add(axis)
          .normalize();
        uniforms.uDay.value = day;
        uniforms.uStorm.value = m.storm;
        uniforms.uDawn.value = m.dawn;
        uniforms.uStars.value = m.stars;
        uniforms.uTime.value = f.time;
        uniforms.uFog.value.copy(f.fogColor).multiplyScalar(1 - 0.72 * f.half);
        // Inside the cloud the sky is only fog.
        const y = f.camera.position.y;
        const inside =
          THREE.MathUtils.smoothstep(y, 30, 42) * (1 - THREE.MathUtils.smoothstep(y, 64, 74));
        // The tide darkens the sky, but leaves its storm and its horizon (was 0.97: a black bay).
        uniforms.uFogMix.value = Math.max(inside * m.clouds * 0.95, 0.3 * f.half);
        starUniforms.uGain.value =
          (1 - day) *
          (1 - f.half) *
          (1 - 0.9 * f.lampOut) *
          (0.1 + 0.9 * m.stars) *
          (1 - 0.6 * m.storm);
        stars.visible = m.stars > 0.01 && day < 0.99;
      },
    };
  },
};
