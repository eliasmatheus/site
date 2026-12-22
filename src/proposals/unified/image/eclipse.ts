import * as THREE from 'three';

// The opening's large eclipse (Neon, primeira vista r2): high on the left of the first view,
// apart from the circle on the water and never touching it (flight/camera.ts, OPENING).
const ember = new THREE.Vector3(-0.458, 0.132, -0.879).normalize();
const tallEmber = new THREE.Vector3(-0.053, 0.314, -0.948).normalize();
// Where it hangs once the camera has found him on the stone (3%): it drifts there with the
// camera's run in, so it stays high on the left, clear of the circle, in both views.
const emberMet = new THREE.Vector3(-0.731, 0.182, -0.658).normalize();
const tallEmberMet = new THREE.Vector3(-0.379, 0.307, -0.873).normalize();

export function openingEclipse(target: THREE.Vector3, tall: boolean, progress: number) {
  return target
    .copy(tall ? tallEmber : ember)
    .lerp(tall ? tallEmberMet : emberMet, THREE.MathUtils.smoothstep(progress, 0, 0.03))
    .normalize();
}
