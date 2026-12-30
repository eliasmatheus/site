import * as THREE from 'three';

const params = new URLSearchParams(location.search);
const colors = [
  [0xff1860, 0x27eeff],
  [0xffcc38, 0xff3915],
  [0x16ff99, 0x1271ff],
  [0x5939ff, 0xff13ad],
] as const;
const [left, right] = colors[Number(params.get('neon')) - 1] ?? colors[0];
export const DOOR = { width: 3.14, height: 4.8 };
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
  float t=smoothstep(-0.8,0.8,p.x/uHalf+0.12*(p.y-2.4));
  vec3 hue=mix(uLeft,uRight,t);
  float edge=1.-smoothstep(2.2,4.2,d);
  float halo=(1.42*exp(-10.*d)+0.29*exp(-2.8*d)+0.08*exp(-0.88*d))*edge;
  float veil=0.67*exp(-3.8*d)+0.38*(1.-smoothstep(0.,1.95,d));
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

/** Integrate the near upright at two heights. Both cameras share the same
 * incident directions, including the softer light scattered along the water. */
export function lightSuit(root: THREE.Object3D) {
  const upper = new THREE.Vector3();
  const lower = new THREE.Vector3();
  const lateral = new THREE.Vector3();
  const strength = { value: 0 };
  const touched = new Set<THREE.MeshStandardMaterial>();
  root.traverse((x) => {
    if (!(x instanceof THREE.Mesh)) return;
    for (const material of [x.material].flat()) {
      if (!(material instanceof THREE.MeshStandardMaterial) || touched.has(material)) continue;
      if (material.name.includes('Visor')) continue;
      touched.add(material);
      const previous = material.onBeforeCompile;
      const key = material.customProgramCacheKey();
      material.customProgramCacheKey = () => key + '-neon';
      material.onBeforeCompile = (shader, renderer) => {
        previous.call(material, shader, renderer);
        Object.assign(shader.uniforms, {
          uNeon: neon.uRight,
          uUpper: { value: upper },
          uLower: { value: lower },
          uLateral: { value: lateral },
          uSuitCenter: { value: root.position },
          uStrength: strength,
        });
        shader.fragmentShader =
          'uniform vec3 uNeon,uUpper,uLower,uLateral,uSuitCenter; uniform float uStrength;\n' +
          shader.fragmentShader.replace(
            '#include <opaque_fragment>',
            /* glsl */ `
          if (uStrength > 0.) {
            vec3 n = normalize(mix(nonPerturbedNormal,normal,0.5)) * mat3(viewMatrix);
            vec3 center = (viewMatrix * vec4(uSuitCenter,1.)).xyz;
            float across = dot(-vViewPosition-center,mat3(viewMatrix)*uLateral);
            float exposed = smoothstep(-0.075,0.21,across);
            float top = smoothstep(-0.26,0.96,dot(n,uUpper));
            float base = smoothstep(-0.26,0.96,dot(n,uLower));
            float scatter = smoothstep(-0.08,1.0,dot(n,uLateral));
            float irradiance = (0.45*top + 0.32*base + 0.23*scatter) * exposed;
            vec3 fabric = 0.045 + 0.88 * sqrt(diffuseColor.rgb);
            outgoingLight += uNeon * fabric * irradiance * uStrength;
          }
          #include <opaque_fragment>`,
          );
      };
      material.needsUpdate = true;
    }
  });
  return (frame: THREE.Object3D, amount: number): void => {
    strength.value = amount;
    if (!amount) return;
    lateral.set(-1, 0, 0).applyQuaternion(frame.quaternion);
    lower
      .subVectors(frame.position, root.position)
      .addScaledVector(lateral, (-DOOR.width * frame.scale.x) / 2);
    const height = DOOR.height * frame.scale.y;
    upper.copy(lower);
    upper.y += height * 0.85;
    lower.y += height * 0.15;
    upper.normalize();
    lower.normalize();
  };
}
