/** Lab: look at a model from a few sides. ?group=0|1 shows one of the two top groups only. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
// Lives outside public/ so it never ships: only the dev server serves it.
import astronautUrl from '../assets/astronaut.glb?url';

const params = new URLSearchParams(location.search);
const canvas = document.querySelector<HTMLCanvasElement>('[data-model]');
if (canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x30343c);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 2));
  const d = new THREE.DirectionalLight(0xffffff, 2);
  d.position.set(2, 3, 4);
  scene.add(d);
  const camera = new THREE.PerspectiveCamera(
    30,
    canvas.clientWidth / canvas.clientHeight,
    0.01,
    50,
  );
  const yaw = Number(params.get('yaw') ?? 0) * (Math.PI / 180);
  camera.position.set(Math.sin(yaw) * 4, 0.6, Math.cos(yaw) * 4);
  camera.lookAt(0, 0.5, 0);
  new GLTFLoader().load(astronautUrl, (gltf) => {
    const g = params.get('group');
    const top = gltf.scene.getObjectByName('Astronaut | Original mesh - assigned materials');
    const top2 = gltf.scene.getObjectByName('Astronaut | Original mesh - assigned materials.002');
    if (g === '0' && top2) top2.visible = false;
    if (g === '1' && top) top.visible = false;
    const hide = (params.get('hide') ?? '').split(',').filter(Boolean);
    gltf.scene.traverse((o) => {
      if (hide.some((h) => o.name.includes(h))) o.visible = false;
    });
    scene.add(gltf.scene);
    const box = new THREE.Box3().setFromObject(gltf.scene);
    console.log('box', JSON.stringify(box.min), JSON.stringify(box.max));
    renderer.render(scene, camera);
    document.documentElement.dataset['ready'] = '';
  });
}
