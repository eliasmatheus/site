/**
 * The picture after the render: bloom for the light, then tone mapping, then the grade (the film:
 * colour, grain, vignette, lens fringe, flash), whose shader is the image's (image/grade.ts).
 *
 * Owner: Opus (the pipeline). The grade is Astra's.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { GRADE } from '../image/grade';

export interface Post {
  composer: EffectComposer;
  bloom: UnrealBloomPass;
  setSize(w: number, h: number, dpr: number): void;
  update(o: {
    sat: number;
    grain: number;
    time: number;
    flash: number;
    bloom: number;
    fade: number;
  }): void;
  render(): void;
}

export function createPost(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  mobile: boolean,
): Post {
  const target = new THREE.WebGLRenderTarget(2, 2, {
    type: THREE.HalfFloatType,
    samples: mobile ? 2 : 4,
  });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(2, 2), 0.9, 0.42, 0.85);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const grade = new ShaderPass(GRADE);
  composer.addPass(grade);
  const u = grade.uniforms as typeof GRADE.uniforms;
  return {
    composer,
    bloom,
    setSize(w, h, dpr) {
      composer.setPixelRatio(dpr);
      composer.setSize(w, h);
      u.uAspect.value = w / h;
      u.uFringe.value = mobile ? 0.5 : 1;
    },
    update(o) {
      u.uSat.value = o.sat;
      u.uGrain.value = o.grain;
      u.uTime.value = o.time;
      u.uFlash.value = o.flash;
      u.uFade.value = o.fade;
      bloom.strength = o.bloom;
    },
    render() {
      composer.render();
    },
  };
}
