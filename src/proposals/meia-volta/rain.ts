import * as THREE from 'three';
import { air, atmosphere, weather } from './weather';

/** One quad per impact. The water evaluates the same cell clock as the falling drop. */
export function createRain(mobile: boolean, door: THREE.Vector3, suit: THREE.Object3D) {
  const side = mobile ? 70 : 112;
  const geometry = new THREE.InstancedBufferGeometry();
  const plane = new THREE.PlaneGeometry(1, 1);
  geometry.setIndex(plane.index);
  geometry.setAttribute('position', plane.getAttribute('position'));
  geometry.instanceCount = side * side;
  const clock = { value: 0 };
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.ShaderMaterial({
      uniforms: { ...air, uClock: clock, uDoor: { value: door } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
${atmosphere}
uniform float uClock;
uniform vec3 uDoor;
varying vec2 vUv;
varying vec3 vLight;
void main(){
  const int side = ${side};
  vec2 cell = floor(cameraPosition.xz / pitch) + vec2(gl_InstanceID % side, gl_InstanceID / side) - float(side)/2.0;
  vec3 seed = impactSeed(cell);
  float age = impactAge(seed, uClock);
  float speed = 7.0 + 3.0 * seed.y;
  float fall = (1.0-age) * speed;
  bool splash = age < 0.085;
  float h = splash ? 0.054 * sin(age*36.96) : fall;
  vec2 hit = (cell + impactCenter(seed)) * pitch;
  vec2 drift = rainDrift() * (splash ? -age : fall);
  vec3 world = vec3(hit.x - drift.x, h, hit.y - drift.y);
  vec4 eye = viewMatrix * vec4(world,1.0);
  float dist = length(world-cameraPosition);
  float fade = smoothstep(0.8, 2.9, dist) * (1.0-smoothstep(0.29,0.47,dist/(pitch*float(side))));
  float glow = exp(-0.36 * dot(world-uDoor-vec3(0.,2.,0.),world-uDoor-vec3(0.,2.,0.)));
  vec3 light = uTint * (0.66 + uFlash) + glow * vec3(2.1,0.8,5.0);
  vec2 axis = normalize(mat3(viewMatrix)*vec3(-rainDrift().x,1.,-rainDrift().y)).xy;
  vec2 perp = vec2(axis.y,-axis.x);
  float width = max(0.004, dist * 0.0011);
  eye.xy += axis * position.y * (splash ? 0.031 : speed * 0.022)
          + perp * position.x * (splash ? 0.032 : width);
  vLight = light * fade * uWet * (splash ? 0.55 : 0.24 * min(1., 0.007 / width));
  vUv = position.xy * 2.0;
  gl_Position = projectionMatrix * eye;
}`,
      fragmentShader: /* glsl */ `
varying vec2 vUv;
varying vec3 vLight;
void main(){
  gl_FragColor = vec4(vLight * max(0.0,1.0-dot(vUv,vUv)),1.0);
  #include <colorspace_fragment>
}`,
    }),
  );
  mesh.renderOrder = 4;
  mesh.frustumCulled = false;
  const fabrics = new Map<THREE.MeshStandardMaterial, number>();
  suit.traverse((x) => {
    if (!(x instanceof THREE.Mesh)) return;
    for (const m of [x.material].flat()) {
      if (m instanceof THREE.MeshStandardMaterial && m.roughness > 0.32)
        fabrics.set(m, m.roughness);
    }
  });
  function update(time: number, amount: number) {
    clock.value = time;
    air.uWet.value = weather.rain * amount;
    mesh.visible = amount > 0;
    for (const [m, dry] of fabrics) m.roughness = THREE.MathUtils.lerp(dry, 0.22, amount);
  }
  return { mesh, update };
}
