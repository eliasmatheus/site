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
  // Sink the foot of the opening just beneath the waterline.
  destination.y = 2.5;
  const uniforms = {
    clock: { value: 0 },
    silver: { value: 0 },
    veil: { value: 0 },
    gain: { value: 1 },
  };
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
      uniform float clock,veil,gain,silver;
      float hash(vec2 st){
        vec3 m=fract(st.xyx*.1031);
        m+=dot(m,m.yzx+33.33);
        return fract((m.x+m.y)*m.z);
      }
      float mist(vec2 st){
        vec2 i=floor(st),f=fract(st);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                   mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      void main(){
        float r=length(p);
        float d=abs(r-2.8);
        float aa=max(fwidth(r)*.6,.001);
        float core=1.-smoothstep(.029-aa,.029+aa,d);
        float halo=.81*exp(-d*10.)+.14*exp(-d*2.1)+.018*exp(-d*.65);
        float bank=exp(-.46*pow(abs(p.y+2.5),2.)-.069*p.x*p.x);
        vec3 amber=vec3(1.,.254,.062);
        vec3 light=vec3(5.,2.3,1.04)*core+amber*(halo+.092*bank);
        // Parallax between distant backscatter and a moving bank of vapour.
        // Only the inner lobe goes white. Leave dark space around the rim.
        if(veil>.001){
          vec2 q=p-vec2(-.56,.28);
          vec2 wind=vec2(clock*.42,clock*.09);
          float farBank=mist(mat2(.8,.6,-.6,.8)*p*vec2(.87,1.38)-wind);
          float nearBank=mist(mat2(.92,-.39,.39,.92)*p*vec2(2.1,3.9)+wind*1.8+farBank);
          float fog=.59*farBank+.29*nearBank+.12*mist(p*9.-wind*2.7);
          float depth=smoothstep(.07,.96,fog);
          float focus=exp(-dot(q,q)*.93);
          float pool=exp(-dot(q,q)*.21);
          float aperture=1.-smoothstep(2.48,2.88,r);
          float density=veil*veil*veil;
          light+=aperture*density*(vec3(5.,2.65,1.1)*focus*(1.24-depth)
                 +vec3(1.4,.41,.112)*pool*(.1+1.14*depth)
                 +vec3(.26,.106,.048)*depth);
          light+=amber*exp(-d*1.8)*veil*(.3+depth*.62);
        }
        light=mix(light,vec3(.52,.8,1.)*light.r,silver);
        gl_FragColor=vec4(light*gain*(1.-smoothstep(8.,11.,r)),1.);
      }`,
    }),
  );
  const along = new T.Vector3(Math.cos(0.56), 0, -Math.sin(0.56));
  gate.rotation.y = 0.56;
  return {
    gate,
    update(f: Frame) {
      gate.visible = f.k < lift + 0.32;
      if (!gate.visible) return;
      // Keep the plane through lift. A wider opening in portrait lets him
      // cross left of centre and keeps the right jamb in the opening shot.
      const portrait = f.camera.aspect < 1;
      gate.position.copy(destination).addScaledVector(along, portrait ? 3 : 0);
      gate.scale.setScalar(portrait ? 1.83 : 1);
      uniforms.clock.value = reduced ? 0 : f.time * 0.35;
      uniforms.silver.value = smooth(f.k, lift - 0.08, lift + 0.09);
      uniforms.veil.value = crossing(f.k);
      uniforms.gain.value = 1 - smooth(f.k, lift + 0.02, lift + 0.24);
    },
  };
}
