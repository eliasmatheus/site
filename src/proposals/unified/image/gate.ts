import * as T from 'three';
import { KNOTS } from '../flight/route';
import type { Frame } from '../core/stage';
import { knotIndex } from '../core/journey';

const smooth = T.MathUtils.smoothstep;
export function crossing(k: number) {
  const delta = k - knotIndex('lift');
  return smooth(delta, -0.56, -0.03) * (1 - smooth(delta, 0.01, 0.2));
}

// A single vertical sheet. Its lower edge is clipped by the mirror plane.
// The core, scattering and mist stay on the far side of the traveller.
export function launchGate(reduced: boolean) {
  const lift = knotIndex('lift');
  const destination = new T.Vector3(...(KNOTS[lift]?.at ?? [-9, 3.3, -14.3]));
  const tall = new T.Vector3(0, 2.93, -10.75);
  const uniforms = { clock: { value: 0 }, veil: { value: 0 }, gain: { value: 1 } };
  const gate = new T.Mesh(
    new T.PlaneGeometry(22, 22),
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `
      varying vec2 p;
      void main(){
        p=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `
      varying vec2 p;
      uniform float clock,veil,gain;
      void main(){
        float r=length(p);
        float d=abs(r-4.);
        float aa=max(fwidth(r)*.6,.001);
        float core=1.-smoothstep(.041-aa,.041+aa,d);
        float halo=.98*exp(-d*9.)+.28*exp(-d*1.54)+.044*exp(-d*.42);
        float bank=exp(-.46*pow(abs(p.y+3.25),2.)-.069*p.x*p.x);
        float drift=p.x+.14*sin(p.y*.8+clock);
        float folds=.85+.095*sin(drift*2.3+clock)+.055*sin(drift*5.4+p.y*.4-clock);
        float aperture=1.-smoothstep(3.85,4.18,r);
        vec3 amber=vec3(1.,.254,.062);
        vec3 light=vec3(5.,2.3,1.04)*core+amber*(halo+.092*bank);
        float density=veil*veil*veil;
        light+=aperture*folds*(.018*amber+density*vec3(2.35,.69,.165)*(.38+.62*exp(-r*r*.13)));
        light+=amber*exp(-d*1.9)*veil*.44;
        gl_FragColor=vec4(light*gain*(1.-smoothstep(8.,11.,r)),1.);
      }`,
    }),
  );
  const normal = new T.Vector3();
  return {
    gate,
    update(f: Frame) {
      gate.visible = f.k < lift + 0.32;
      if (!gate.visible) return;
      const slide = f.camera.aspect < 1 ? smooth(f.k, 0.5, 1.45) : 1;
      gate.position.lerpVectors(tall, destination, slide);
      gate.rotation.y = 0.56 * slide;
      normal.set(Math.sin(gate.rotation.y), 0, Math.cos(gate.rotation.y));
      // Carry the veil forward until both shoulders have cleared the threshold.
      gate.position.addScaledVector(
        normal,
        -Math.max(0, normal.dot(f.body) - normal.dot(gate.position) + 1.3),
      );
      uniforms.clock.value = reduced ? 0 : f.time * 0.35;
      uniforms.veil.value = crossing(f.k);
      uniforms.gain.value = 1 - smooth(f.k, lift + 0.02, lift + 0.24);
    },
  };
}
