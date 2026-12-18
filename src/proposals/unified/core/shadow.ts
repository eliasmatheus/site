/**
 * His shadow, once: the real silhouette of the suit, helmet on, upright and turned a little, drawn
 * white on clear into a small texture. In a long exposure, whoever stands still for a moment stays
 * in the picture as a ghost: the church keeps it under the beam he passes the second time
 * (stages/structures.ts, engraveShadow). The same beam, the same question.
 *
 * Owner: Opus. Made once at the gate; nothing of his face can be read in a silhouette.
 */
import * as THREE from 'three';

export function silhouette(
  renderer: THREE.WebGLRenderer,
  root: THREE.Object3D,
  setHelmet: (on: boolean) => void,
  helmetWasOn: boolean,
): THREE.Texture {
  const W = 256;
  const H = 384;
  const rt = new THREE.WebGLRenderTarget(W, H);
  const stage = new THREE.Scene();
  stage.overrideMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const parent = root.parent;
  const pos = root.position.clone();
  const quat = root.quaternion.clone();
  setHelmet(true);
  stage.add(root);
  // Upright, three quarters, as he hangs under a beam looking up at it.
  root.position.set(0, 0, 0);
  root.quaternion.setFromEuler(new THREE.Euler(-0.12, 0.55, 0, 'YXZ'));
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const c = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const halfH = Math.max(size.y / 2, ((size.x / 2) * H) / W) * 1.06;
  const halfW = (halfH * W) / H;
  const cam = new THREE.OrthographicCamera(-halfW, halfW, halfH, -halfH, 0.01, 50);
  cam.position.set(c.x, c.y, c.z + 10);
  cam.lookAt(c);
  const before = renderer.getRenderTarget();
  const clear = renderer.getClearColor(new THREE.Color());
  const alpha = renderer.getClearAlpha();
  const tone = renderer.toneMapping;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setClearColor(0x000000, 0);
  renderer.setRenderTarget(rt);
  renderer.clear();
  renderer.render(stage, cam);
  renderer.setRenderTarget(before);
  renderer.setClearColor(clear, alpha);
  renderer.toneMapping = tone;
  // Back where he was.
  stage.remove(root);
  parent?.add(root);
  root.position.copy(pos);
  root.quaternion.copy(quat);
  root.updateMatrixWorld(true);
  setHelmet(helmetWasOn);
  stage.overrideMaterial.dispose();
  return rt.texture;
}
