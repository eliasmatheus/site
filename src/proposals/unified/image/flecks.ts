import * as T from 'three';
import { pointerUniforms, POINTER_GLSL } from '../core/pointer';
import { bandAt } from '../core/bands';
import { STOPS, STOP_KNOT, knotIndex } from '../core/journey';
import type { Frame } from '../core/stage';

// Material caught in the exposure: spray, ground steel, sparks, tiny
// pieces of vellum, then facets and the conductor's falling gold dust.
const fleckStyle: Record<string, readonly [number, number]> = {
  portrait: [0, 0.88],
  circles: [1, 0.82],
  click: [0, 0.58],
  months: [1, 0.72],
  pages: [2, 1],
  inside: [2, 0.86],
  rigor: [3, 0.75],
  conductor: [0, 0.67],
  photograph: [0, 0.37],
  next: [1, 0.58],
};

export function driftingLight(count: number) {
  const points = new Float32Array(count * 3);
  let seed = 421;
  for (let i = 0; i < points.length; i++) {
    seed = (seed * 16807) % 2147483647;
    points[i] = seed / 2147483647;
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(points, 3));
  const u = {
    ...pointerUniforms,
    clock: { value: 0 },
    strength: { value: 0 },
    tint: { value: new T.Color() },
    kind: { value: 0 },
    spray: { value: 0 },
    origin: { value: new T.Vector3() },
  };
  const material = new T.ShaderMaterial({
    uniforms: u,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `
      uniform vec3 origin, tint;
      ${POINTER_GLSL}
      uniform float strength, clock, kind,spray;
      varying vec3 glint;
      varying vec2 spin;
      void main(){
        float phase=position.x*82.+clock*.42;
        float seed=fract(position.z*71.);
        vec3 p=origin+(position-.5)*vec3(16.,10.,18.);
        p+=vec3(.44*sin(phase),.39*cos(phase+position.y*5.),.24*cos(phase));
        p=mix(p,origin+(position-.5)*vec3(6.,5.,7.)+vec3(.19*cos(phase),.24*sin(phase),0.),spray);
        p+=pointerPush(p);
        vec4 eye=viewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*eye;
        float z=-eye.z;
        float gain=smoothstep(.7,2.3,z)*(1.-smoothstep(10.,18.,z));
        float roll=phase+seed*5.;
        spin=vec2(cos(roll),sin(roll));
        gl_PointSize=clamp((12.+84.*pow(seed,5.))/max(.1,z),1.5,24.);
        gl_PointSize*=1.-.55*spray;
        glint=mix(tint,vec3(1.),.18*seed)*(.65+.35*sin(phase*2.))*strength*gain;
        glint*=mix(.26,1.,smoothstep(.04,.29,length(gl_Position.xy/max(.1,z))));
      }`,
    fragmentShader: `
      varying vec3 glint;
      varying vec2 spin;
      uniform float kind;
      void main(){
        vec2 p=mat2(spin.x,-spin.y,spin.y,spin.x)*(gl_PointCoord-.5);
        float r=length(p);
        float mask=exp(-r*r*28.);
        if(kind>.5) mask=exp(-abs(p.y)*16.)*(1.-smoothstep(.14,.45,abs(p.x)));
        if(kind>1.5) mask=1.-smoothstep(.26,.35,max(abs(p.x),abs(p.y)*1.5));
        if(kind>2.5) mask=1.-smoothstep(.028,.094,abs(abs(p.x)+abs(p.y)-.3));
        gl_FragColor=vec4(glint, mask);
      }`,
  });
  const field = new T.Points(geo, material);
  field.frustumCulled = false;
  const anchors = STOPS.map((stop, i) => ({ k: STOP_KNOT[i] ?? 0, style: fleckStyle[stop.id] }));
  return {
    field,
    update(f: Frame) {
      field.visible = false;
      if (!count) return;
      const spray = 1 - T.MathUtils.smoothstep(Math.abs(f.k - knotIndex('lift')), 0.09, 0.55);
      u.spray.value = spray;
      if (spray > 0) {
        field.visible = true;
        u.clock.value = f.time;
        u.kind.value = 0;
        u.strength.value = 3.2 * spray;
        u.origin.value.copy(f.body);
        u.tint.value.set(0xffc480);
        return;
      }
      for (const { k, style } of anchors) {
        if (!style) continue;
        const weight = 1 - T.MathUtils.smoothstep(Math.abs(k - f.k), 0.23, 1.04);
        if (weight <= 0) continue;
        field.visible = true;
        u.clock.value = f.time;
        u.strength.value = style[1] * weight;
        u.kind.value = style[0];
        // The photograph pulls back hundreds of metres. Keep a few grains
        // near the lens so the distant colour bands stay legible.
        const distance = f.camera.position.distanceTo(f.body);
        u.origin.value.copy(f.camera.position).lerp(f.body, 1 / Math.max(1, distance / 8));
        bandAt(k === knotIndex('click') ? k + 0.3 : k, u.tint.value);
        break;
      }
    },
  };
}
