import * as T from 'three';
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
  return {
    gate,
    update(f: Frame) {
      gate.visible = f.k < knotIndex('bay');
      if (!gate.visible) return;
      const shift = f.camera.aspect < 1 ? smooth(f.k, knotIndex('helmet'), knotIndex('lift')) : 1;
      const open = smooth(f.k, 0, knotIndex('lift'));
      gate.scale.setScalar(0.9 + 0.1 * open);
      gate.position.set(-7.6 * shift, 3.3, -12);
      uniforms.uTime.value = reduced ? 0 : f.time;
      uniforms.uCross.value = (-12 - f.body.z) / 0.83;
      uniforms.uGain.value = 1 - smooth(f.k, knotIndex('bay') - 0.48, knotIndex('bay'));
    },
  };
}
