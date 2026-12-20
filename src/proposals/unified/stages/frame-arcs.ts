/**
 * Above the clouds, two thin arcs of light frame him, one warm and one cold, as in the frame Elias
 * chose (neon/04): open crescents to his left and right, from above his head to below his feet,
 * turned to the camera and riding with him. Two meshes, one material each, made at the gate.
 *
 * Owner: Opus.
 */
import * as THREE from 'three';

export interface FrameArcs {
  object: THREE.Object3D;
  update(o: { body: THREE.Vector3; camera: THREE.Camera; opacity: number; time: number }): void;
}

export function createFrameArcs(): FrameArcs {
  const group = new THREE.Group();
  const arc = (hex: string, from: number, gain: number): THREE.MeshBasicMaterial => {
    const material = new THREE.MeshBasicMaterial({
      color: new THREE.Color(hex).multiplyScalar(gain),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    // An open crescent: 150 degrees of a circle round him.
    const mesh = new THREE.Mesh(
      new THREE.TorusGeometry(1.85, 0.012, 6, 160, THREE.MathUtils.degToRad(150)),
      material,
    );
    mesh.rotation.z = THREE.MathUtils.degToRad(from);
    mesh.frustumCulled = false;
    group.add(mesh);
    return material;
  };
  const warm = arc('#ffd9a0', 105, 2.2);
  const cold = arc('#a6ecff', -75, 2.0);
  return {
    object: group,
    update({ body, camera, opacity, time }) {
      group.visible = opacity > 0.003;
      if (!group.visible) return;
      group.position.copy(body);
      group.quaternion.copy(camera.quaternion);
      // A slow breath of light along them.
      warm.opacity = opacity * (0.85 + 0.15 * Math.sin(time * 0.9));
      cold.opacity = opacity * (0.85 + 0.15 * Math.sin(time * 0.9 + 1.7));
    },
  };
}
