import * as T from 'three';
import { halfLightAt } from '../core/bands';
import { knotIndex } from '../core/journey';
import type { Frame } from '../core/stage';

// Oblique projection onto the sea. Keep altitude separate from depth so
// the ascent and the dive don't retrace the same line. The reflected
// image contracts with eye height, like a reflection in a curved facet.
export function reflectedTrail() {
  const steps = 1024;
  const geometry = new T.PlaneGeometry(1, 1, 1, steps);
  const pos = geometry.getAttribute('position');
  const u = {
    bands: { value: null as T.Texture | null },
    dwell: { value: null as T.Texture | null },
    strength: { value: 0 },
    clock: { value: 0 },
  };
  const mesh = new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      uniforms: u,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
      vertexShader: `
     varying vec2 strip;
     varying float held, thin;
     uniform sampler2D dwell;
     void main(){
       strip=vec2(uv.x*2.-1.,1.-uv.y);
       held=sqrt(texture2D(dwell,vec2(strip.y,.5)).r);
       thin=position.y;
       gl_Position=projectionMatrix*modelViewMatrix*vec4(position.x,0.,position.z,1.);
     }`,
      fragmentShader: `
     varying vec2 strip;
     varying float held,thin;
     uniform float strength,clock;
     uniform sampler2D bands;
     void main(){
       float t=strip.y;
       float wave=sin(gl_FragCoord.y*.71+clock*2.+t*38.);
       float d=abs(strip.x+.1*wave)/(1.+held);
       float core=exp(-d*(6.+9.*thin));
       float a=(core+.18*exp(-d*3.))*(1.-smoothstep(.65,1.,abs(strip.x)));
       vec3 band=texture2D(bands,vec2(t,.5)).rgb;
       vec3 ink=mix(vec3(.006,.025,.045),band*(2.+5.*held),core);
       gl_FragColor=vec4(ink,strength*min(1.,a*(1.95+.42*wave))*(1.-.5*thin));
     }`,
    }),
  );
  mesh.frustumCulled = false;
  const dir = new T.Vector3();
  const point = new T.Vector3();
  const path = Array.from({ length: steps + 1 }, () => new T.Vector2());
  const normal = new T.Vector2();
  const smooth = T.MathUtils.smoothstep;
  return {
    mesh,
    update(f: Frame) {
      const start = knotIndex('photograph'),
        end = knotIndex('descent');
      u.strength.value =
        smooth(f.k, start - 0.25, start + 0.16) * (1 - smooth(f.k, end - 0.54, end));
      mesh.visible = u.strength.value > 0;
      if (!mesh.visible) return;
      const exp = f.exposure;
      if (u.bands.value !== exp.bands) {
        u.bands.value = exp.bands;
        u.dwell.value = exp.dwellTexture;
        path.forEach((p, i) => {
          exp.curve.getPoint(i / steps, point);
          p.set(1.6 * point.x - 0.23 * point.z - 44, point.z + 0.63 * point.y + 133);
        });
        path.forEach((p, i) => {
          normal.subVectors(path[i + 1] ?? p, path[i - 1] ?? p).normalize();
          const thin = halfLightAt(T.MathUtils.lerp(exp.from, exp.to, i / steps));
          for (let j = 0; j < 2; j++) {
            const side = j === 0 ? -1 : 1;
            pos.setXYZ(i * 2 + j, p.x + side * normal.y * 2.4, thin, p.y - side * normal.x * 2.4);
          }
        });
        pos.needsUpdate = true;
      }
      u.clock.value = f.time;
      f.camera.getWorldDirection(dir);
      const h = f.camera.position.y;
      const far = h * T.MathUtils.clamp(1 / Math.max(0.3, -dir.y), 1.2, 3);
      dir.y = 0;
      dir.normalize();
      mesh.position.copy(f.camera.position).addScaledVector(dir, far);
      mesh.position.y = 0.035;
      mesh.rotation.y = Math.atan2(-dir.x, -dir.z);
      mesh.scale.setScalar(far * (f.camera.aspect < 1 ? 0.0032 : 0.0046));
    },
  };
}
