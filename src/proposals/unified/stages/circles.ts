/**
 * In circles: a nearly closed loop over the dark mirror bay past four unlit architectural markers
 * representing the roads he weighed and never started (another engineering, medicine, public exam,
 * banking), plus a faint broken water-surface ring tracing the loop until it opens toward the
 * church island.
 *
 * Owner: Neon (the loop geometry and markers), Astra (their dim light).
 */
import * as THREE from 'three';
import type { StageModule } from '../core/stage';
import { knotIndex } from '../core/journey';
import { KNOTS } from '../flight/route';
import { attachInsideOutside } from './inside-outside';

interface RoadMarker {
  label: string;
  knot: string;
  offset: readonly [number, number, number];
}

const ROADS: readonly RoadMarker[] = [
  { label: 'Another engineering', knot: 'loop1', offset: [-2.2, 0, -6.8] },
  { label: 'Medicine', knot: 'loop2', offset: [-7.5, 0, -2.5] },
  { label: 'Public exam', knot: 'loop3', offset: [6.2, 0, -6.5] },
  { label: 'Banking', knot: 'bay', offset: [-3.5, 0, -11.5] },
];

function createRoadPlate(label: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(7, 15, 24, 0.72)';
    ctx.strokeStyle = 'rgba(154, 182, 206, 0.32)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(10, 12, canvas.width - 20, canvas.height - 24, 10);
    ctx.fill();
    ctx.stroke();

    // Subtle unlit status dot (off / unchosen road).
    ctx.strokeStyle = 'rgba(154, 182, 206, 0.48)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(44, 64, 7, 0, Math.PI * 2);
    ctx.stroke();

    ctx.font = '500 32px "Space Grotesk Variable", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(198, 214, 228, 0.86)';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 68, 65);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const circles: StageModule = {
  id: 'circles',
  owner: 'neon',
  create({ reduced }) {
    const group = new THREE.Group();

    const pylonMat = new THREE.MeshStandardMaterial({
      color: '#182432',
      roughness: 0.72,
      metalness: 0.35,
      emissive: '#06111c',
      emissiveIntensity: 0.35,
    });
    attachInsideOutside(pylonMat);

    const frameMat = new THREE.MeshStandardMaterial({
      color: '#2c3d4f',
      roughness: 0.45,
      metalness: 0.65,
    });
    attachInsideOutside(frameMat);

    const markers: Array<{
      pos: THREE.Vector3;
      sign: THREE.Mesh;
      mat: THREE.MeshBasicMaterial;
      cap: THREE.Mesh;
    }> = [];

    const postGeo = new THREE.BoxGeometry(0.18, 6.2, 0.18);
    const crossGeo = new THREE.BoxGeometry(0.75, 0.08, 0.24);
    const capGeo = new THREE.BoxGeometry(0.28, 0.08, 0.28);
    const signGeo = new THREE.PlaneGeometry(4.4, 1.1);

    for (const r of ROADS) {
      const k = knotIndex(r.knot);
      const base = KNOTS[k]?.at ?? [0, 6, -60];
      const world = new THREE.Vector3(base[0] + r.offset[0], 0, base[2] + r.offset[2]);

      const pylon = new THREE.Group();
      pylon.position.copy(world);

      // Architectural double-post wayfinder rising from the dark sea.
      const leftPost = new THREE.Mesh(postGeo, pylonMat);
      leftPost.position.set(-0.22, 3.1, 0);
      const rightPost = new THREE.Mesh(postGeo, pylonMat);
      rightPost.position.set(0.22, 3.1, 0);
      const tie = new THREE.Mesh(crossGeo, frameMat);
      tie.position.set(0, 4.4, 0);
      const cap = new THREE.Mesh(capGeo, frameMat);
      cap.position.set(0, 6.22, 0);
      pylon.add(leftPost, rightPost, tie, cap);

      const signMat = new THREE.MeshBasicMaterial({
        map: createRoadPlate(r.label),
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const sign = new THREE.Mesh(signGeo, signMat);
      sign.position.set(world.x, 5.45, world.z);

      group.add(pylon, sign);
      markers.push({ pos: world.clone().setY(5.45), sign, mat: signMat, cap });
    }

    // Faint broken water-surface ring tracing the loop over the bay, opening toward the church.
    const loopCenter = new THREE.Vector3(0.5, 0.08, -60);
    const arcUniforms = {
      uTime: { value: 0 },
      uBody: { value: new THREE.Vector3() },
    };
    const waterArc = new THREE.Mesh(
      new THREE.RingGeometry(13.5, 16.5, 96, 1),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: arcUniforms,
        vertexShader: `
          varying vec2 vLocal;
          varying vec3 vWorld;
          void main() {
            vLocal = position.xy;
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorld = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          precision highp float;
          uniform float uTime;
          uniform vec3 uBody;
          varying vec2 vLocal;
          varying vec3 vWorld;
          void main() {
            float r = length(vLocal);
            float ang = atan(vLocal.y, vLocal.x);
            // Break the ring open on the far -Z edge pointing toward the church island.
            float gap = smoothstep(-0.28, 0.22, abs(ang - 1.57));
            float line = exp(-pow((r - 15.0) / 0.34, 2.0));
            float ripple = 0.65 + 0.35 * sin(ang * 12.0 - uTime * 0.7);
            float nearBody = 1.0 - smoothstep(6.0, 32.0, length(vWorld.xz - uBody.xz));
            float a = line * gap * (0.24 + 0.36 * nearBody) * ripple;
            gl_FragColor = vec4(vec3(0.46, 0.68, 0.86) * a * 1.75, a);
          }
        `,
      }),
    );
    waterArc.rotation.x = -Math.PI / 2;
    waterArc.position.copy(loopCenter);
    group.add(waterArc);

    const kBay = knotIndex('bay');
    const kDoor = knotIndex('door');

    return {
      group,
      update(f) {
        group.visible = f.k > kBay - 1.1 && f.k < kDoor + 0.8;
        if (!group.visible) return;

        arcUniforms.uTime.value = reduced ? 1 : f.time;
        arcUniforms.uBody.value.copy(f.body);

        for (const m of markers) {
          m.sign.lookAt(f.camera.position);
          const dist = m.pos.distanceTo(f.body);
          // Unlit by default; catches just enough cool lamp sheen as Elias sweeps past.
          const sheen = 1 - THREE.MathUtils.smoothstep(dist, 12, 30);
          m.mat.opacity = 0.52 + sheen * 0.44;
          m.mat.color.setScalar(0.78 + sheen * 0.42);
        }
      },
    };
  },
};
