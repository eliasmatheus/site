/**
 * The portrait: the flat stone he stands on in the mirror. The face, the helmet and the light on
 * him are elsewhere (image/face.ts, image/look.ts); the sea and the sky are environment layers.
 *
 * Owner: Astra (the image). Blockout by Opus.
 */
import * as THREE from 'three';
import { HelmetGesture } from '../image/gesture';
import type { StageModule } from '../core/stage';

export const portrait: StageModule = {
  id: 'portrait',
  owner: 'astra',
  create({ scene }) {
    let gesture: HelmetGesture | null | undefined;
    const group = new THREE.Group();
    const g = new THREE.CylinderGeometry(1.3, 1.6, 0.9, 9, 1);
    const p = g.attributes['position'] as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getZ(i), p.getX(i));
      const k = 1 + 0.12 * Math.sin(a * 3 + 1) + 0.06 * Math.sin(a * 7);
      p.setX(i, p.getX(i) * k);
      p.setZ(i, p.getZ(i) * k);
    }
    g.computeVertexNormals();
    const stone = new THREE.Mesh(
      g,
      new THREE.MeshStandardMaterial({ color: 0x1c2025, roughness: 0.45, flatShading: true }),
    );
    // Its top is where his boots are: waist 1.95, legs about 0.95.
    stone.position.set(0, 0.55, 0.05);
    group.add(stone);
    return {
      group,
      update(f) {
        if (gesture === undefined) {
          const grip = scene.getObjectByName('PortraitGrip');
          gesture = grip instanceof HelmetGesture ? grip : null;
        }
        gesture?.pose(f.k);
        group.visible = f.camera.position.y < 60 || f.mood.water > 0.5;
      },
    };
  },
};
