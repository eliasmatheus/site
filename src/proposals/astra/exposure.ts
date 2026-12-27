import { createDust } from './dust';
import * as T from 'three';
import { createChurch } from '../unified/stages/structures';
import { Z1, Z6, ROCK } from '../unified/stages/church-plan';

// Sample the cast frame and both courses of its foundations in the journey's coordinates.
function survey() {
  const church = createChurch();
  const xyz: number[] = [],
    noise: number[] = [];
  let seed = 781;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const m = new T.Matrix4(),
    p = new T.Vector3(),
    s = new T.Vector3();
  function point(kind: number) {
    xyz.push(p.x, p.y, p.z);
    noise.push(random(), random(), random(), kind);
  }
  for (const mesh of church.group.children) {
    if (!(mesh instanceof T.InstancedMesh) || !mesh.geometry.hasAttribute('aLoad')) continue;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m);
      s.setFromMatrixScale(m);
      const n = 235 * (s.x * s.y + s.y * s.z + s.z * s.x);
      for (let j = 0; j < n; j++) {
        p.set(random() - 0.5, random() - 0.5, random() - 0.5);
        const f = random() * (1 / s.x + 1 / s.y + 1 / s.z);
        const axis = f < 1 / s.x ? 0 : f < 1 / s.x + 1 / s.y ? 1 : 2;
        p.setComponent(axis, random() < 0.5 ? -0.5 : 0.5);
        if (j % 6 === 0) p.setComponent((axis + 1) % 3, random() < 0.5 ? -0.5 : 0.5);
        if (mesh.geometry.type === 'CylinderGeometry') {
          const k = 0.7 - 0.6 * p.y;
          p.x *= k;
          p.z *= k;
        }
        p.applyMatrix4(m);
        point(0);
      }
    }
  }
  church.dispose();
  // The sounding fades out beyond the outermost pads.
  for (let i = 0; i < 62000; i++) {
    const x = (random() - 0.5) * 42,
      z = (random() - 0.5) * 56;
    const edge = Math.max(0, Math.abs(x) - 7, Math.abs(z) - 16);
    p.set(x, ROCK - random() ** 4 * (0.12 + edge * 0.65), z + (Z1 + Z6) / 2);
    point(1);
  }
  // A tilted two-arm disc in the plane of the footings. The gaps between the
  // filaments are empty space, so the lanes separate as the camera turns.
  for (let i = 0; i < 115000; i++) {
    const arm = i % 2;
    const r = 10 + random() ** 0.76 * 43;
    const thread = Math.floor(random() * 9);
    const a =
      arm * Math.PI +
      2.43 * Math.log(r / 12) +
      0.08 * thread +
      0.09 * Math.sin(r * 0.9 + thread * 0.51) +
      (random() + random() - 1) * 0.14;
    const gap = 0.17 * Math.sin(r * 0.61) + 0.09 * Math.cos(r * 1.11);
    if (Math.abs(thread * 0.08 - 0.33 - gap) < 0.085 && random() < 0.97) continue;
    const x = Math.cos(a) * r,
      z = Math.sin(a) * r;
    if (Math.abs(x) < 8 && Math.abs(z) < 21) continue;
    const thickness = (random() + random() + random() - 1.5) * (1.1 + r * 0.05);
    p.set(x, 2 + thickness + 0.16 * x + 0.125 * z + Math.sin(r * 0.43 + a) * 0.82, z - 67);
    point(3);
  }
  for (let i = 0; i < 5200; i++) {
    p.set(random() * 154 - 77, random() * 92 - 27, random() * 80 - 124);
    point(2);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  geo.setAttribute('grain', new T.Float32BufferAttribute(noise, 4));
  return geo;
}
const vertexShader = `
attribute vec4 grain;
uniform float clock,scale,enter,solid;
varying float flare;
varying vec3 light;
void main(){
 vec3 p=position;
 float t=clock;
 float front=sin(t*.51+1.16)*15.-67.;
 float d=abs(p.z-front);
 float fire=exp(-d*d*.067);
 float loose=pow(grain.x,5.)*(1.-enter);
 float phase=p.z*.33+p.y*.28+t*.76;
 float curl=phase+grain.z*5.+grain.x*2.;
 float sweep=smoothstep(.75,2.,p.y)*loose*(.25+fire*2.9+smoothstep(6.,14.,p.y)*1.65);
 vec3 cold=vec3(.24,.59,.98),warm=vec3(1.,.285,.055);
 if(grain.w<.5){
 p+=sweep*vec3(cos(curl)+.55*sin(phase),.66*sin(curl)+.8,1.65*cos(phase+grain.y));
 light=mix(cold,warm,fire)*(.085+grain.y*.30+fire*.49)*(1.-.65*loose);
 }else if(grain.w<1.5){
 float edge=max(0.,max(abs(p.x)-7.,abs(p.z+67.)-16.));
 float axis=pow(abs(cos((p.z+52.)*.523599)),500.);
 light=mix(cold,warm,fire)*(.043+grain.y*.08+axis*.48)*exp(-edge*.29);
 // Contact occlusion around each bearing line and its individual pads.
 float dz=mod(p.z+55.,6.)-3.;
 float dx=abs(p.x)-7.;
 if(p.z>-54.)dx=min(abs(dx),abs(abs(p.x)-2.4));
 if(p.z<-80.)dx=min(abs(dx),abs(abs(p.x)-4.));
 light*=.06+.94*smoothstep(.85,1.95,length(vec2(dx,dz)));
 p.y+=edge*.19*sin(phase+p.x*.32);
 }else if(grain.w>2.5){
 vec2 q=p.xz-vec2(0.,-67.);
 float r=length(q);
 float a=.047*sin(t*.23+r*.14)+.11*enter;
 p.xz=mat2(cos(a),sin(a),-sin(a),cos(a))*q+vec2(0.,-67.);
 float clump=.6+.31*sin(p.z*.79+p.x*.48)+.19*sin(p.y*2.2-p.x*1.27);
 light=mix(cold,warm,.48+.42*cos(r*.41+p.y*.48))*(.033+.34*pow(grain.y,6.))*max(.06,clump);
 }else{
 light=mix(cold,warm,grain.x)*(.08+.54*grain.y);
 }
 flare=pow(grain.z,grain.w<.5?560.:174.);
 light=mix(light,light*vec3(1.65,1.8,2.3)+vec3(.47,.38,.25),flare);
 light*=.28+1.1*pow(grain.y,3.)+.14*sin(t*2.+grain.x*98.);
 light*=mix(vec3(.42,.68,1.),vec3(1.,.77,.46),grain.x)*1.3;
 light*=1.-smoothstep(grain.x*.64,grain.x*.64+.36,solid);
 vec4 eye=modelViewMatrix*vec4(p,1.);
 gl_Position=projectionMatrix*eye;
 gl_PointSize=clamp(scale*(.59+grain.z*grain.z*1.06+flare*19.)*51./max(1.,-eye.z),1.,31.);
 if(grain.w==2.)gl_PointSize=max(1.,scale*(.82+flare*18.));
 light*=smoothstep(0.,4.,-eye.z)*(1.-smoothstep(45.,102.,-eye.z)*.84);
}`;
const fragmentShader = `
varying float flare;
varying vec3 light;
void main(){
 vec2 q=gl_PointCoord*2.-1.;
 float r=length(q);
 float core=max(0.,1.-r*r);
 float star=exp(-r*7.)+3.*exp(-r*r*142.)+.52*exp(-min(abs(q.x),abs(q.y))*52.)*core*core;
 gl_FragColor=vec4(light*mix(core,star,smoothstep(.035,.35,flare)),1.);
}`;
export function createExposure(
  scene: T.Scene,
  cam: T.PerspectiveCamera,
  renderer: T.WebGLRenderer,
  dome: T.Object3D | undefined,
) {
  const dust = createDust(scene);
  const uniforms = {
    clock: { value: 0 },
    scale: { value: 1 },
    enter: { value: 0 },
    solid: { value: 0 },
  };
  const mat = new T.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  const stars = new T.Points(survey(), mat);
  stars.frustumCulled = false;
  scene.add(stars);
  const smooth = (t: number, a: number, b: number) => T.MathUtils.smootherstep(t, a, b);
  const eye = new T.Vector3(),
    aim = new T.Vector3(),
    end = new T.Quaternion();
  let x = 0,
    y = 0;
  return {
    sky(s: number) {
      if (!(dome instanceof T.Mesh) || !(dome.material instanceof T.ShaderMaterial) || s > 0.31)
        return;
      const u = dome.material.uniforms;
      const phase = u['uPhase'],
        axis = u['uEclipse'],
        shade = u['uBlackout'];
      if (shade) shade.value = 1 - smooth(s, 0.066, 0.122);
      if (phase) phase.value = smooth(s, 0.193, 0.211) * (1 - smooth(s, 0.252, 0.3));
      if (axis)
        axis.value.set(
          cam.aspect < 1 ? -0.198 : -0.3,
          0.29,
          cam.aspect < 1 ? -0.9363 : -0.9099,
          0.062,
        );
      if (u['uDiamond'])
        u['uDiamond'].value.set(
          cam.aspect < 1 ? -0.138 : -0.241,
          0.29,
          cam.aspect < 1 ? -0.947 : -0.929,
        );
    },
    frame(s: number, time: number, dt: number, pointer: T.Vector2) {
      dust(s, time, cam.aspect);
      stars.visible = s < 0.128;
      if (s > 0.15) {
        if (s > 0.193 && s < 0.247) {
          const tilt = smooth(s, 0.193, 0.209) * (1 - smooth(s, 0.228, 0.247));
          end.copy(cam.quaternion);
          aim.copy(cam.position);
          aim.x -= 1.8;
          aim.y += 1.75;
          aim.z -= 17;
          cam.lookAt(aim);
          cam.quaternion.slerp(end, 1 - tilt * 0.91);
        }
        return;
      }
      const tall = cam.aspect < 1;
      const a = smooth(s, 0, 0.092),
        b = smooth(s, 0.042, 0.159);
      const match = smooth(s, 0.131, 0.15);
      x += (pointer.x * 0.5 - x) * dt * 3;
      y += (pointer.y * 0.5 - y) * dt * 3;
      const angle =
        ((tall ? 0.35 : 0.48) + (tall ? 0.12 : 0.22) * Math.sin(time * 0.34) + x * 0.27) * (1 - a);
      const distance = (tall ? 83 : 64) * (1 - b) + 13 * b;
      eye.set(
        distance * Math.sin(angle) - 0.6 * b,
        6 + (1 - a) * (15 + 6 * Math.sin(time * 0.46) + y * 9) - 1.2 * b,
        -67 + distance * Math.cos(angle),
      );
      aim.set(0, 5.6 - 2.15 * b, -70);
      end.copy(cam.quaternion);
      cam.position.lerp(eye, 1 - match);
      cam.lookAt(aim);
      cam.rotateZ((1 - a) * (-0.085 + 0.06 * Math.sin(time * 0.4)));
      cam.quaternion.slerp(end, match);
      cam.fov = T.MathUtils.lerp(tall ? 49 : 36, cam.fov, b);
      cam.updateProjectionMatrix();
      cam.projectionMatrix.elements[8] = (tall ? -0.092 : -0.475) * (1 - a);
      cam.projectionMatrix.elements[9] = (tall ? 0.218 : 0.02) * (1 - a);
      uniforms.scale.value = renderer.getPixelRatio() * (tall ? 0.91 : 1.29);
      uniforms.clock.value = time;
      uniforms.enter.value = a;
      uniforms.solid.value = smooth(s, 0.083, 0.123);
    },
  };
}
