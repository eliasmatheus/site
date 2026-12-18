/**
 * In circles: a nearly closed loop over the dark mirror bay past four unlit markers representing
 * the roads he weighed and never started (another engineering, medicine, public exam, banking),
 * placed sequentially along the loop so each road reads clearly one at a time, plus a faint broken
 * water-surface ring tracing the loop until it opens toward the church island.
 *
 * Owner: Neon (the loop geometry and marker placement), Astra (their dim visual look).
 */
import * as THREE from 'three';
import type { StageModule } from '../core/stage';
import { knotIndex } from '../core/journey';
import { attachInsideOutside } from './inside-outside';

interface RoadMarker {
  label: string;
  /** World XZ position along the bay loop sightline, clear of Elias's path. */
  worldXZ: readonly [number, number];
  /** Knot position where this road is squarely framed ahead of the camera. */
  kCenterKnot: string;
  kOffset: number;
}

const ROADS: readonly RoadMarker[] = [
  { label: 'Another engineering', worldXZ: [8.5, -56.5], kCenterKnot: 'bay', kOffset: 0.45 },
  { label: 'Medicine', worldXZ: [2.8, -73.0], kCenterKnot: 'loop1', kOffset: 0.45 },
  { label: 'Public exam', worldXZ: [-12.5, -67.5], kCenterKnot: 'loop2', kOffset: 0.45 },
  { label: 'Banking', worldXZ: [-7.5, -78.5], kCenterKnot: 'loop3', kOffset: 0.4 },
];

function createRoadPlate(label: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Weathered enamel, a folded edge and rivets on a pair of sea posts.
    const metal = ctx.createLinearGradient(0, 8, 0, 120);
    metal.addColorStop(0, '#728896');
    metal.addColorStop(0.06, '#34485b');
    metal.addColorStop(0.66, '#192b39');
    metal.addColorStop(1, '#0a121b');
    ctx.fillStyle = metal;
    ctx.fillRect(1, 8, 510, 112);
    for (let x = 0; x < 510; x += 3) {
      ctx.fillStyle = 'rgba(6,17,24,0.12)';
      ctx.fillRect(x, 15, 1, 45 + 40 * Math.sin(14 * x));
    }
    for (const x of [14, 498]) {
      for (const y of [24, 103]) {
        ctx.fillStyle = '#91a4ad';
        ctx.beginPath();
        ctx.arc(x, y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.font = '600 44px "Space Grotesk Variable", system-ui, sans-serif';
    ctx.fillStyle = '#d4e2ed';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillText(label, 256, 66, 448);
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
      pylon: THREE.Group;
      sign: THREE.Mesh;
      mat: THREE.MeshBasicMaterial;
      kCenter: number;
    }> = [];

    const postGeo = new THREE.BoxGeometry(0.16, 4.7, 0.16);
    const crossGeo = new THREE.BoxGeometry(0.68, 0.08, 0.22);
    const capGeo = new THREE.BoxGeometry(0.76, 0.08, 0.26);
    const signGeo = new THREE.PlaneGeometry(3.8, 0.95);

    for (const r of ROADS) {
      const world = new THREE.Vector3(r.worldXZ[0], 0, r.worldXZ[1]);

      const pylon = new THREE.Group();
      pylon.position.copy(world);
      // Lift the later signs over his helmet as the loop turns behind him.
      const lift = r.kCenterKnot === 'bay' ? 0 : 1.95;
      pylon.scale.y = 1 + lift / 4.72;

      // Posts terminate cleanly beneath the sign plate so they never cross through the letters.
      const leftPost = new THREE.Mesh(postGeo, pylonMat);
      leftPost.position.set(-0.2, 2.35, 0);
      const rightPost = new THREE.Mesh(postGeo, pylonMat);
      rightPost.position.set(0.2, 2.35, 0);
      const tie = new THREE.Mesh(crossGeo, frameMat);
      tie.position.set(0, 3.5, 0);
      const cap = new THREE.Mesh(capGeo, frameMat);
      cap.position.set(0, 4.72, 0);
      pylon.add(leftPost, rightPost, tie, cap);

      const signMat = new THREE.MeshBasicMaterial({
        map: createRoadPlate(r.label),
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const sign = new THREE.Mesh(signGeo, signMat);
      sign.position.set(world.x, 5.16 + lift, world.z);

      group.add(pylon, sign);
      markers.push({
        pos: world.clone().setY(5.16 + lift),
        pylon,
        sign,
        mat: signMat,
        kCenter: knotIndex(r.kCenterKnot) + r.kOffset,
      });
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
          // Sequential solo window along the loop so each unlit road reads clearly one at a time.
          const inWin =
            THREE.MathUtils.smoothstep(f.k, m.kCenter - 0.82, m.kCenter - 0.28) *
            (1 - THREE.MathUtils.smoothstep(f.k, m.kCenter + 0.18, m.kCenter + 0.62));
          m.sign.visible = inWin > 0.02;
          m.pylon.visible = inWin > 0.01;
          if (!m.sign.visible) continue;

          m.sign.lookAt(f.camera.position.x, m.pos.y, f.camera.position.z);
          const dist = m.pos.distanceTo(f.body);
          const sheen = 1 - THREE.MathUtils.smoothstep(dist, 8, 26);
          // Unlit by default, catching a cool muted sheen as Elias sweeps past.
          m.mat.opacity = inWin * (0.83 + sheen * 0.17);
          m.mat.color.setScalar(0.72 + sheen * 0.36);
        }
      },
    };
  },
};
