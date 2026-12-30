import * as THREE from 'three';

const params = new URLSearchParams(location.search);
const colors = [
  [0xff1860, 0x27eeff],
  [0xffcc38, 0xff3915],
  [0x16ff99, 0x1271ff],
  [0x5939ff, 0xff13ad],
] as const;
const [left, right] = colors[Number(params.get('neon')) - 1] ?? colors[0];
export const DOOR = { width: params.get('largura') === 'a' ? 4.2 : 5.65, height: 4.05 };
export const neon = {
  uLeft: { value: new THREE.Color(left) },
  uRight: { value: new THREE.Color(right) },
  uAxis: { value: new THREE.Vector3() },
  uSide: { value: new THREE.Vector3() },
  uHalf: { value: DOOR.width / 2 },
};

/** One luminous tube, including the sill just above the water. The core and the
 * surrounding mist share a plane so the existing mirror sees both in one draw. */
export function createDoor(power = { value: 1 }): THREE.Group {
  const group = new THREE.Group();
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(DOOR.width + 9, 12).translate(0, 2.4, 0),
    new THREE.ShaderMaterial({
      uniforms: { ...neon, uPower: power, uHeight: { value: DOOR.height } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      premultipliedAlpha: true,
      vertexShader: /* glsl */ `
varying vec2 p;
void main(){
  p = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
}`,
      fragmentShader: /* glsl */ `
uniform float uHalf,uPower,uHeight;
uniform vec3 uLeft,uRight;
varying vec2 p;
void main(){
  if(p.y < -0.08) discard;
  vec2 halfSize=vec2(uHalf,(uHeight-0.085)*0.5);
  vec2 q=abs(p-vec2(0.,uHeight-halfSize.y))-halfSize;
  float d=abs(length(max(q,0.))+min(max(q.x,q.y),0.));
  float aa=max(0.002,0.56*fwidth(d));
  float core=1.-smoothstep(0.031-aa,0.031+aa,d);
  float t=smoothstep(-0.8,0.8,p.x/uHalf+0.19*(p.y-2.));
  vec3 hue=mix(uLeft,uRight,t);
  float edge=1.-smoothstep(2.2,4.2,d);
  float halo=(1.42*exp(-10.*d)+0.29*exp(-2.8*d)+0.08*exp(-0.88*d))*edge;
  float veil=0.55*exp(-3.8*d)+0.32*(1.-smoothstep(0.,1.95,d));
  vec3 light=(vec3(2.15)+hue*2.)*core + hue*halo;
  gl_FragColor=vec4(light,min(1.,core+veil))*uPower;
}`,
    }),
  );
  mesh.renderOrder = 3;
  group.add(mesh);
  return group;
}

/** The return already has a reveal driven by the flight. Keep that timing and
 * replace only the last exit's drawing, leaving the four earlier exits alone. */
export function closingDoor(water: THREE.Object3D) {
  let old: THREE.Mesh | undefined;
  water.traverse((x) => {
    if (
      x instanceof THREE.Mesh &&
      x.material instanceof THREE.ShaderMaterial &&
      x.material.uniforms['future']?.value === 1
    )
      old = x;
  });
  if (!old?.parent) throw new Error('half turn: missing closing exit');
  const parent = old.parent;
  const material = old.material as THREE.ShaderMaterial;
  const power = material.uniforms['power'] as { value: number };
  const frame = createDoor(power);
  parent.remove(old);
  old.geometry.dispose();
  material.dispose();
  parent.add(frame);
  return { parent, power };
}

/** Preserve the suit's existing visor and edge treatment. The light is in
 * world space so that the reflected view sees the same side of the suit. */
export function lightSuit(root: THREE.Object3D) {
  const source = { value: new THREE.Vector3() };
  const strength = { value: 0 };
  const touched = new Set<THREE.MeshStandardMaterial>();
  root.traverse((x) => {
    if (!(x instanceof THREE.Mesh)) return;
    for (const material of [x.material].flat()) {
      if (!(material instanceof THREE.MeshStandardMaterial) || touched.has(material)) continue;
      touched.add(material);
      const previous = material.onBeforeCompile;
      const key = material.customProgramCacheKey();
      material.customProgramCacheKey = () => key + '-neon';
      material.onBeforeCompile = (shader, renderer) => {
        previous.call(material, shader, renderer);
        Object.assign(shader.uniforms, {
          uNeon: neon.uRight,
          uToDoor: source,
          uStrength: strength,
        });
        shader.fragmentShader =
          'uniform vec3 uNeon,uToDoor; uniform float uStrength;\n' +
          shader.fragmentShader.replace(
            '#include <opaque_fragment>',
            /* glsl */ `
          if (uStrength > 0.) {
            vec3 beam = mat3(viewMatrix) * uToDoor;
            float side = smoothstep(-0.18,0.48,dot(normal,beam));
            float rim = 1. - clamp(dot(normal,normalize(vViewPosition)),0.,1.);
            outgoingLight += uNeon * (0.04 + pow(rim,3.)*1.85) * side * uStrength;
          }
          #include <opaque_fragment>`,
          );
      };
      material.needsUpdate = true;
    }
  });
  return { source: source.value, strength };
}
