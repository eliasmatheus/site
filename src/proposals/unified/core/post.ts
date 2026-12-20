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
import { LENS_SHADER, type LensState } from './lens';
import type { PointerField } from './pointer';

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
    /** The lens of this frame (core/lens.ts), and the pointer's own small one. */
    lens: LensState;
    pointer: PointerField;
  }): void;
  render(): void;
  /** At the gate: draw once with every pass on, so no program is first compiled in flight. */
  warm(): void;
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
  // One pixel that is not a number (or is infinite in the half float target) would be blurred by
  // the bloom over the whole screen, and the frame would go black. The bloom reads the image once,
  // here, so that is where such a pixel is left out, and any light is capped: no cost of its own.
  const highPass = bloom.materialHighPassFilter;
  highPass.fragmentShader = highPass.fragmentShader.replace(
    'vec4 texel = texture2D( tDiffuse, vUv );',
    `vec4 texel = texture2D( tDiffuse, vUv );
			if ( any( isnan( texel ) ) || any( isinf( texel ) ) ) texel = vec4( 0.0 );
			texel = min( texel, vec4( 256.0 ) );`,
  );
  if (!highPass.fragmentShader.includes('isnan')) throw new Error('bloom guard');
  composer.addPass(bloom);
  // Lens distortion: off (not drawn at all) while nothing bends.
  const lens = new ShaderPass(LENS_SHADER);
  const lu = lens.uniforms as typeof LENS_SHADER.uniforms;
  lens.enabled = false;
  composer.addPass(lens);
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
      lu.uAspect.value = w / h;
      u.uFringe.value = mobile ? 0.5 : 1;
    },
    update(o) {
      u.uSat.value = o.sat;
      u.uGrain.value = o.grain;
      u.uTime.value = o.time;
      u.uFlash.value = o.flash;
      u.uFade.value = o.fade;
      bloom.strength = o.bloom;
      lu.uAmount.value = o.lens.amount;
      lu.uChroma.value = o.lens.chroma;
      lu.uCenter.value.copy(o.lens.center);
      lu.uRadius.value = o.lens.radius;
      // The pointer's drop of glass: only while it moves, and gently.
      const speed = o.pointer.uvVelocity.length();
      lu.uPtrAmt.value = o.pointer.active * Math.min(1, speed * 0.6) * (mobile ? 0.6 : 1);
      lu.uPtr.value.copy(o.pointer.uv);
      lu.uPtrVel.value.copy(o.pointer.uvVelocity);
      lens.enabled =
        Math.abs(lu.uAmount.value) > 0.002 || lu.uChroma.value > 0.002 || lu.uPtrAmt.value > 0.002;
    },
    render() {
      composer.render();
    },
    warm() {
      lens.enabled = true;
      composer.render();
      lens.enabled = false;
    },
  };
}
