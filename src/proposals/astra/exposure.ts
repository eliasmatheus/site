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
  for (let i = 0; i < 17000; i++) {
    p.set((random() - 0.5) * 90, random() * 52 - 20, random() * 72 - 72);
    point(2);
  }
  // Suspended fines follow the setting-out lines beyond the footprint.
  for (let i = 0; i < 84000; i++) {
    const z = random() * 66 - 30;
    const side = random() > 0.5 ? 1 : -1;
    const r = random() ** 1.4;
    p.set(side * (7 + r * 16 + z * z * 0.011), ROCK + random() * 0.24, z - 67);
    point(3);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  geo.setAttribute('grain', new T.Float32BufferAttribute(noise, 4));
  return geo;
}
const vertexShader = `
attribute vec4 grain;
uniform float clock,scale,enter;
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
 vec3 cold=vec3(.51,.73,.86),warm=vec3(1.,.4,.12);
 if(grain.w<.5){
 p+=sweep*vec3(cos(curl)+.55*sin(phase),.66*sin(curl)+.8,1.65*cos(phase+grain.y));
 light=mix(cold,warm,fire)*(.13+grain.y*.41+fire*.68)*(1.-.65*loose);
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
 float r=abs(p.x)-7.;
 float th=.19*p.z+.51*t+r*.24+grain.x*.8;
 float edge=smoothstep(0.,9.,r);
 p.y+=edge*(3.+sin(th)*3.25+grain.z*grain.z*1.9);
 p.x+=edge*4.*cos(th);
 light=mix(cold,warm,.45+.42*cos(th))*(.40+grain.y*.79)*exp(-r*.079)*smoothstep(0.,6.,r);
 }else{
 p.y+=2.*sin(t*.35+grain.y*16.);
 p.x+=4.*cos(p.y*.12+t*.28+grain.x*12.);
 light=mix(cold,warm,grain.x)*pow(grain.y,4.)*(.3+.24*sin(t*1.7+grain.x*62.));
 }
 vec4 eye=modelViewMatrix*vec4(p,1.);
 gl_Position=projectionMatrix*eye;
 gl_PointSize=clamp(scale*(.46+grain.z*grain.z*1.42)*45./max(1.,-eye.z),1.,7.);
 light*=smoothstep(0.,4.,-eye.z)*(1.-smoothstep(45.,82.,-eye.z)*.9);
}`;
const fragmentShader = `
varying vec3 light;
void main(){
 vec2 q=gl_PointCoord*2.-1.;
 gl_FragColor=vec4(light*max(0.,1.-dot(q,q)),1.);
}`;
export function expose(canvas: HTMLCanvasElement, stage: HTMLElement) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true });
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(36, 1, 0.1, 140);
  const uniforms = { clock: { value: 0 }, scale: { value: 1 }, enter: { value: 0 } };
  const mat = new T.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  const geo = survey();
  scene.add(new T.Points(geo, mat));
  let tall = false,
    x = 0,
    y = 0,
    aim = 0,
    lift = 0;
  function resize() {
    tall = innerHeight >= innerWidth;
    cam.aspect = innerWidth / innerHeight;
    const ratio = Math.min(devicePixelRatio, 1.6);
    renderer.setPixelRatio(ratio);
    renderer.setSize(innerWidth, innerHeight, false);
    uniforms.scale.value = ratio * (tall ? 0.91 : 1.29);
  }
  function move(e: PointerEvent) {
    aim = e.clientX / innerWidth - 0.5;
    lift = e.clientY / innerHeight - 0.5;
  }
  resize();
  window.addEventListener('resize', resize);
  window.addEventListener('pointermove', move);
  let time = 0,
    travel = 0,
    last = performance.now();
  function frame(now: number) {
    if (!stage.isConnected || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', move);
      geo.dispose();
      mat.dispose();
      renderer.dispose();
      canvas.style.opacity = '0';
      return;
    }
    const dt = Math.min(0.12, (now - last) / 1000);
    last = now;
    time += dt;
    if (stage.classList.contains('depart')) travel = Math.min(1, travel + dt / 4.2);
    const a = T.MathUtils.smootherstep(travel, 0, 0.75),
      b = T.MathUtils.smootherstep(travel, 0.35, 1);
    x += (aim - x) * dt * 3;
    y += (lift - y) * dt * 3;
    const angle =
      ((tall ? 0.38 : 0.49) + (tall ? 0.15 : 0.24) * Math.sin(time * 0.34) + x * 0.27) * (1 - a);
    const distance = (tall ? 76 : 61) * (1 - b) + (tall ? 13.2 : 12.9) * b;
    cam.position.set(
      distance * Math.sin(angle) - (tall ? 0.6 : 0.9) * b,
      6 + (1 - a) * (15 + 6 * Math.sin(time * 0.46) + y * 9) - (tall ? 0.95 : 1) * b,
      -67 + distance * Math.cos(angle),
    );
    cam.lookAt((tall ? 0.5 : 0.3) * b, 5.6 - 2.15 * b, -67 - 3.5 * b);
    cam.rotateZ((1 - a) * (-0.085 + 0.06 * Math.sin(time * 0.4)));
    const widen = tall ? Math.min(1.85, (1.15 / Math.max(0.35, cam.aspect)) ** 0.62) : 1;
    const naveFov =
      (2 * Math.atan(Math.tan(((tall ? 66 : 50) * Math.PI) / 360) * widen) * 180) / Math.PI;
    cam.fov = (tall ? 49 : 36) * (1 - b) + naveFov * b;
    if (travel === 1) stage.classList.add('arrived');
    cam.updateProjectionMatrix();
    cam.projectionMatrix.elements[8] = (tall ? -0.062 : -0.445) * (1 - a);
    cam.projectionMatrix.elements[9] = (tall ? 0.218 : 0.02) * (1 - a);
    uniforms.clock.value = time;
    uniforms.enter.value = a;
    renderer.render(scene, cam);
    if (!canvas.style.opacity) {
      canvas.style.opacity = '1';
      stage.classList.add('exposed');
    }
    requestAnimationFrame(frame);
  }
  frame(last);
}
