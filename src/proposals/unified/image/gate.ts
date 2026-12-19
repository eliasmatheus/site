import * as T from 'three';
import { KNOTS } from '../flight/route';
import type { Frame } from '../core/stage';
import { knotIndex } from '../core/journey';

/** Each profile carries three lips along the flight axis. A luminous edge
 * travels down the barrel with the traveller, then fades into the wake. */
export function launchGate(reduced: boolean) {
  const variant = new URLSearchParams(location.search).get('ring');
  const segments = 240;
  const positions: number[] = [];
  const coords: number[] = [];
  const triangles: number[] = [];
  const sides = variant === 'b' ? 6 : variant === 'c' ? 4 : 0;
  const half = Math.PI / (sides || 1);
  for (let layer = 0; layer < 3; layer++) {
    for (let i = 0; i <= segments; i++) {
      const u = i / segments;
      const angle = u * 2 * Math.PI;
      const radius = sides ? (3.19 * Math.cos(half)) / Math.cos((angle % (2 * half)) - half) : 3.14;
      const depth = -layer * 0.83;
      const twist = sides === 4 ? 0.135 * layer : 0;
      const index = positions.length / 3;
      for (const side of [-1, 1]) {
        const r = radius + side * 0.67;
        positions.push(r * Math.cos(angle + twist), r * Math.sin(angle + twist), depth);
        coords.push(u, side, layer);
      }
      if (i < segments)
        triangles.push(index, index + 1, index + 2, index + 1, index + 3, index + 2);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute('aGate', new T.Float32BufferAttribute(coords, 3));
  geo.setIndex(triangles);
  const uniforms = { uTime: { value: 0 }, uCross: { value: 0 }, uGain: { value: 0 } };
  const gate = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
      blending: T.AdditiveBlending,
      vertexShader: `
      attribute vec3 aGate;
      varying vec3 vGate;
      void main(){vGate=aGate;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
      fragmentShader: `
      varying vec3 vGate;
      uniform float uTime,uGain,uCross;
      void main(){
        float lip=vGate.z;
        float d=abs(vGate.y);
        float aa=max(.002,fwidth(d));
        float tick=abs(fract(vGate.x*120.+.5)-.5);
        float marks=(1.-smoothstep(.065,.14,tick))*(1.-smoothstep(.11,.16,abs(vGate.y+.15)));
        float beam=.5+.5*cos(vGate.x*12.56637-uTime*.84-lip*.56);
        float pulse=exp(-abs(uCross-lip)*2.);
        float weight=mix(1.,.2,step(.5,lip))+.82*pulse;
        float cut=abs(fract(vGate.x*${sides || 8}.0+.5)-.5);
        float rim=smoothstep(.003,.019,cut);
        float core=(1.-smoothstep(.014,.02+aa,d))*rim;
        float glow=(exp(-d*5.)*.42+exp(-d*23.)*.76)*(1.-smoothstep(.72,1.,d));
        vec3 fire=vec3(1.,.112,.035)*glow+vec3(2.6,1.1,.48)*core;
        fire+=vec3(.82,.41,.18)*marks*step(1.5,lip);
        gl_FragColor=vec4(fire*(.62+.54*beam)*weight*uGain,1.);
      }`,
    }),
  );
  const smooth = T.MathUtils.smoothstep;
  const lift = knotIndex('lift');
  const destination = new T.Vector3(...(KNOTS[lift]?.at ?? [-9, 3.3, -14.3]));
  const opening = new T.Vector3(-9, 3.3, -14.3);
  const mobile = new T.Vector3(0, 2.93, -10.75);
  const normal = new T.Vector3();
  const offset = new T.Vector3();
  return {
    gate,
    update(f: Frame) {
      // Round 5: the shapes are only behind ?ring=a|b|c; by default the opening keeps the
      // original ellipse (stages/parentheses.ts). Change by Opus, with the coordinator's leave.
      gate.visible = variant !== null && f.k < knotIndex('bay');
      if (!gate.visible) return;
      const shift = smooth(f.k, 0.5, 1.45);
      const open = smooth(f.k, 0, lift);
      gate.position.lerpVectors(f.camera.aspect < 1 ? mobile : opening, destination, shift);
      gate.rotation.y = 0.56 * (f.camera.aspect < 1 ? shift : 1);
      gate.scale.setScalar(0.88 + 0.12 * open);
      normal.set(Math.sin(gate.rotation.y), 0, Math.cos(gate.rotation.y));
      uniforms.uTime.value = reduced ? 0 : f.time;
      uniforms.uCross.value = offset.subVectors(gate.position, f.body).dot(normal) / 0.83;
      uniforms.uGain.value = 1 - smooth(f.k, knotIndex('bay') - 0.48, knotIndex('bay'));
    },
  };
}
