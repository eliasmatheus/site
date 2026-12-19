/**
 * The portrait: the flat stone he stands on in the mirror. The face, the helmet and the light on
 * him are elsewhere (image/face.ts, image/look.ts); the sea and the sky are environment layers.
 *
 * Owner: Astra (the image). Wet basalt and spray on the way out.
 */
import * as THREE from 'three';
import { knotIndex } from '../core/journey';
import { launchGate } from '../image/gate';
import { HelmetGesture } from '../image/gesture';
import type { StageModule } from '../core/stage';

export const portrait: StageModule = {
  id: 'portrait',
  owner: 'astra',
  create({ scene, mobile, reduced }) {
    let gesture: HelmetGesture | null | undefined;
    const home = knotIndex('home');
    const twist = new THREE.Quaternion();
    const axis = new THREE.Vector3();
    let shoulder: THREE.Object3D | undefined;
    let elbow: THREE.Object3D | undefined;
    const group = new THREE.Group();
    const portal = launchGate(reduced);
    group.add(portal.gate);
    const basalt = new THREE.MeshStandardMaterial({
      color: 0x212937,
      roughness: 0.38,
      flatShading: true,
    });
    // A level centre under the boots, a broken edge that catches the rim light.
    const rock = new THREE.IcosahedronGeometry(1, 6);
    const p = rock.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i);
      const k = 1 + 0.12 * Math.sin(x * 6 + z * 4) + 0.038 * Math.cos(y * 16 + z * 17);
      p.setXYZ(i, x * k, Math.min(0.735, y * k), z * k);
    }
    rock.computeVertexNormals();
    const stone = new THREE.Mesh(rock, basalt);
    stone.scale.set(1.48, 1.25, 1.14);
    stone.position.set(0, 0.085, 0);
    group.add(stone);
    const count = reduced ? 0 : mobile ? 900 : 2100;
    const grains = new Float32Array(count * 3);
    let seed = 127;
    for (let i = 0; i < grains.length; i++) {
      seed = (seed * 16807) % 2147483647;
      grains[i] = seed / 2147483647;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(grains, 3));
    const uniforms = { clock: { value: 0 }, strength: { value: 0 } };
    const spray = new THREE.Points(
      geometry,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms,
        vertexShader: `
        uniform float clock, strength;
        varying vec3 glint;
        void main(){
          vec3 p=position*vec3(32.,8.,112.)-vec3(16.,0.,111.);
          p.x+=.37*sin(clock*.51+p.z);
          p.y+=.15*sin(clock*.92+p.x);
          vec4 eye=modelViewMatrix*vec4(p,1.);
          gl_Position=projectionMatrix*eye;
          gl_PointSize=clamp(49./max(.1,-eye.z),1.,15.);
          glint=mix(vec3(.36,.61,1.),vec3(1.,.29,.08),step(.8,fract(position.x*570.)));
          glint*=strength*smoothstep(1.,4.,-eye.z)*(1.-smoothstep(26.,65.,-eye.z))*(.48+.45*sin(clock+p.z*17.));
        }`,
        fragmentShader: `
        varying vec3 glint;
        void main(){vec2 p=gl_PointCoord-.5;gl_FragColor=vec4(glint,exp(-dot(p,p)*17.));}
      `,
      }),
    );
    spray.frustumCulled = false;
    group.add(spray);
    return {
      group,
      update(f) {
        portal.update(f);
        if (gesture === undefined) {
          shoulder = scene.getObjectByName('mixamorigRightArm');
          elbow = scene.getObjectByName('mixamorigRightForeArm');
          const grip = scene.getObjectByName('PortraitGrip');
          gesture = grip instanceof HelmetGesture ? grip : null;
        }
        // Mirror the same two-handed pose at the closing shutter. The midpoint
        // (0.425 knots) is also the shell swap in helmetAt, in either direction.
        const phase = Math.min(f.k, home - f.k);
        gesture?.pose(phase, f.camera);
        // Turn the patch towards the lens after the animation and glove IK.
        // Counter-rotate at the elbow to keep the wrist on the helmet.
        if (shoulder && elbow && phase < 1) {
          const weight = 1 - THREE.MathUtils.smoothstep(phase, 0.05, 0.7);
          twist.setFromAxisAngle(axis.copy(elbow.position).normalize(), -0.49 * weight);
          shoulder.quaternion.multiply(twist);
          elbow.quaternion.premultiply(twist.invert());
          shoulder.updateMatrixWorld(true);
        }
        spray.visible = count > 0 && phase < 5;
        uniforms.clock.value = f.time;
        uniforms.strength.value = 1 - THREE.MathUtils.smoothstep(phase, 3, 5);
        group.visible = f.camera.position.y < 60 || f.mood.water > 0.5;
      },
    };
  },
};
