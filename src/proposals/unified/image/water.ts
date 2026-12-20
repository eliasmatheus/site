/**
 * The sea as a mirror: the scene drawn a second time from the mirrored camera (three's Reflector),
 * rippled in world space, with the glitter of his lamp on the facets. It switches itself off
 * where the mood says there is no water to see (inside and above the cloud), which is where the
 * second half spends its GPU.
 *
 * Owner: Astra (the image). The reflection and the ripple are Astra's round-2 shader; the lamp's
 * glitter is Opus's.
 */
import * as THREE from 'three';
import { knotIndex } from '../core/journey';

import { TIDE_COVER_Y, VIOLET_DOOR_AT } from '../flight/route';
import { createExit, setExitLight } from './exits';
import { emulsion } from './neon';
import { reflectedTrail } from './return';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import type { StageModule } from '../core/stage';

export const water: StageModule = {
  id: 'env:water',
  owner: 'astra',
  create({ mobile, reduced, renderer }) {
    const uniforms = {
      textureMatrix: { value: null },
      tDiffuse: { value: null },
      color: { value: null },
      uTouch: { value: new THREE.Vector4() },
      uResponse: { value: new THREE.Vector4() },
      uHalf: { value: 0 },
      uEmber: { value: 0 },
      uBearing: { value: 0 },
      uBay: { value: 0 },
      clock: { value: 0 },
      uLampPos: { value: new THREE.Vector3() },
      uLampDir: { value: new THREE.Vector3(0, -1, 0) },
      uLampColor: { value: new THREE.Color() },
      uLamp: { value: 0 },
      uFog: { value: 0 },
      uFogColor: { value: new THREE.Color() },
    };
    const sea = new Reflector(new THREE.PlaneGeometry(4400, 4400), {
      textureWidth: mobile ? 320 : 800,
      textureHeight: mobile ? 540 : 500,
      multisample: 0,
      shader: {
        name: 'Mirror',
        uniforms,
        vertexShader: /* glsl */ `
uniform mat4 textureMatrix;
varying vec4 projected;
varying vec3 world;
varying vec4 screen;
void main() {
  world = (modelMatrix * vec4(position, 1.0)).xyz;
  projected = textureMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  screen=gl_Position;
}`,
        fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse, uShore;
uniform vec4 uTouch;
uniform vec4 uResponse; uniform float uHalf,uBay,uEmber,uBearing;
uniform float clock, uLamp, uFog;

uniform vec3 uLampPos, uLampDir, uLampColor, uFogColor;
varying vec4 projected;
varying vec3 world;
varying vec4 screen;
float hash(vec2 p) { return fract(52.982 * fract(dot(p, vec2(0.06711, 0.005838)))); }
float wave(vec2 p) {
  vec2 f = fract(p), i = floor(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y) - 0.5;
}
float ripples(vec2 q, float t) { return wave(q + vec2(t, t)) + wave(q * 0.41 - t) * 0.75 + wave(q * 2.5 + t) * 0.38; }
void main() {
  vec2 p = world.xz * vec2(2.0, 15.0);
  float t = clock * 0.65;
  float ripple = ripples(p, t);
  float swell=0.;
  vec2 uv = projected.xy / projected.w;
  float dist = length(cameraPosition - world);
  uv += vec2(0.008, 0.073) * ripple / (1.0 + dist * 0.045);
  if(uEmber>.001){
    swell=wave(p*vec2(.43,.18)-vec2(t*.24,t*.65))*uEmber;
    uv+=vec2(.075,.18)*(swell+.45*ripple*uEmber)/(1.+dist*.055);
  }
  float caustic=0.;
  if(uTouch.z>.002){
    vec2 d=(screen.xy/screen.w-uTouch.xy)*vec2(uTouch.w,1.65);
    float r=length(d);
    float waveFront=sin(73.*r-clock*6.+ripple);
    caustic=waveFront*uTouch.z*(1.-smoothstep(.035,.32,r));
    uv+=vec2(-.013,.029)*caustic*d/max(.025,r);
  }
  // The mirror uses the water itself as its oblique near plane. Its
  // depth tends to zero where reflected rocks meet the actual surface.
  float foam=0.;
  if(uBay>.001){
    vec2 mirror=projected.xy/projected.w;
    float z=texture2D(uShore,mirror).x;
    float height=z*projected.w;
    float contact=1.-smoothstep(.05,.95,height);
    uv=mix(uv,mirror,contact*.88);
    float sheet=max(0.,height+.075*ripple);
    float rings=.5+.5*cos(36.*sheet-2.8*clock+3.8*ripple);
    foam=contact*(.46+max(-.42,ripple))*(.7*exp(-sheet*19.)+.31*rings*rings);
  }
  vec3 c = texture2D(tDiffuse, uv).rgb;
  // Stagger the bright reflection across the facet slopes. Keep the
  // mirror underneath intact so stars and the horizon do not smear.
  if(uBay>.001){
    vec2 slope=vec2(.016,.051)*ripple/(1.+.026*dist);
    vec3 nearGlint=texture2D(tDiffuse,uv+slope).rgb;
    vec3 farGlint=texture2D(tDiffuse,uv-1.65*slope).rgb;
    vec3 glint=max(nearGlint,farGlint);
    float shine=smoothstep(.095,.78,max(glint.r,glint.b));
    c+=glint*shine*(.48+.36*ripple)*uBay;
  }
  vec3 col = mix(0.39, 0.73, smoothstep(0., 70., dist)) * c + vec3(0.002, 0.006, 0.012) * (1.0 + ripple);
  if(uEmber>.001){
    vec3 ray=normalize(world-cameraPosition);
    // The diamond scatters into a narrow, broken column across the swell.
    float offset=ray.x+uBearing*ray.z+.069*ripple+.068*swell;
    float facets=smoothstep(.05,.62,ripple+.44*swell);
    col+=vec3(1.,.405,.18)*uEmber*exp(-abs(offset)*24.)*(.035+1.06*facets);
  }
  col*=1.+uEmber*(.68*ripple-.16);
  col+=vec3(.27,.36,.46)*foam*uBay;
  // His lamp on the water: a soft pool where the beam lands, and glitter on the facets.
  if(uLamp>.001){
    float e = 0.05;
    float hx = ripples(p + vec2(e, 0.0), t) - ripples(p - vec2(e, 0.0), t);
    float hz = ripples(p + vec2(0.0, e), t) - ripples(p - vec2(0.0, e), t);
    vec3 n = normalize(vec3(-hx * 0.35, 1.0, -hz * 0.05));
    vec3 toL = uLampPos - world;
    float ld = length(toL);
    vec3 l = toL / ld;
    vec3 v = normalize(cameraPosition - world);
    float cone = smoothstep(0.8, 0.97, dot(-l, uLampDir));
    float fall = 1.0 / (1.0 + ld * ld * 0.02);
    float spec = pow(max(dot(n, normalize(l + v)), 0.0), 160.0) * 10.0;
    col += uLampColor * uLamp * fall * (0.2 * cone + spec * (0.2 + 0.8 * cone));
  }
  col+=vec3(.24,.39,.52)*pow(max(0.,caustic),4.);
  float f = uFog * dist * 0.38;
  col = mix(col, uFogColor, 1.0 - exp(-f * f));
  col*=1.-.5*uHalf;
  if(uResponse.w>0.){
    float radius=length(world.xz-uResponse.xy);
    float crest=abs(radius-uResponse.z+.19*ripple);
    col+=vec3(1.,.29,.052)*uResponse.w*(exp(-crest*3.)+.16*exp(-crest*.5))*(1.+ripple);
  }
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`,
      },
    });
    sea.rotation.x = -Math.PI / 2;
    const mat = sea.material as THREE.ShaderMaterial;
    const target = sea.getRenderTarget();
    target.depthTexture = new THREE.DepthTexture(target.width, target.height);
    mat.uniforms['uShore'] = { value: target.depthTexture };
    const group = new THREE.Group();
    const next = createExit(0, true);
    const trail = reflectedTrail();
    // A small spray at the answer itself, before the larger cloud above.
    const spray = emulsion(reduced ? 0 : mobile ? 1200 : 2400);
    const forward = new THREE.Vector3();
    group.add(sea, next, trail.mesh, spray.points);
    return {
      group,

      update(f) {
        trail.update(f);
        const reveal = THREE.MathUtils.smoothstep(
          f.k,
          knotIndex('descent') - 0.35,
          knotIndex('home') - 0.15,
        );
        next.visible = reveal > 0;
        if (next.visible) {
          next.position.set(...VIOLET_DOOR_AT);
          // In portrait the breathing pack sweeps across the left horizon.
          // Keep the lintel above it, with both jambs inside the narrow sky.
          if (f.camera.aspect < 1) {
            const halfWidth =
              (f.camera.position.z - next.position.z) / f.camera.projectionMatrix.elements[0];
            next.position.x = -0.8 * halfWidth;
            next.scale.set(Math.min(1, 0.078 * halfWidth), 1.55, 1);
          } else {
            next.scale.setScalar(1);
          }
          next.lookAt(0, 0, 0);
          setExitLight(next, reveal);
        }
        const answer = THREE.MathUtils.smoothstep(f.click, 0.76, 0.96);
        const energy =
          answer * (1 - THREE.MathUtils.smoothstep(f.k, knotIndex('above'), knotIndex('gate1')));
        spray.update(f.time, energy, 0.27 * renderer.getPixelRatio());
        if (energy > 0) {
          f.camera.getWorldDirection(forward);
          spray.points.position.copy(f.body).addScaledVector(forward, 4);
          spray.points.scale.setScalar(0.21 + 0.23 * answer);
        }
        const on = f.mood.water > 0.01;
        sea.visible = on;
        if (!on) return;
        sea.position.set(f.camera.position.x, TIDE_COVER_Y * f.half, f.camera.position.z);
        const u = mat.uniforms;
        if (u['uHalf']) u['uHalf'].value = f.half;
        u['uResponse']?.value.set(
          f.body.x,
          f.body.z,
          (mobile ? 26 : 15) * (1 - answer),
          answer * (1 - THREE.MathUtils.smoothstep(f.k, knotIndex('runs'), knotIndex('burst'))),
        );
        u['uTouch']?.value.set(f.pointer.ndc.x, f.pointer.ndc.y, f.pointer.active, f.camera.aspect);
        if (u['uBearing']) u['uBearing'].value = f.camera.aspect < 1 ? 0.012 : -0.34;
        if (u['uEmber'])
          u['uEmber'].value = 1 - THREE.MathUtils.smoothstep(f.k, 1, knotIndex('lift'));
        if (u['uBay'])
          u['uBay'].value =
            1 - THREE.MathUtils.smoothstep(f.k, knotIndex('shore'), knotIndex('roof'));
        if (u['clock']) u['clock'].value = f.time;
        u['uLampPos']?.value.copy(f.lampPos);
        u['uLampDir']?.value.copy(f.lampDir);
        u['uLampColor']?.value.copy(f.lampColor);
        if (u['uLamp']) u['uLamp'].value = f.lamp * f.mood.water;
        if (u['uFog']) u['uFog'].value = f.fog;
        u['uFogColor']?.value.copy(f.fogColor).multiplyScalar(1 - 0.55 * f.half);
      },
    };
  },
};
