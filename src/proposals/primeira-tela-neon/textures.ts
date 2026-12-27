/**
 * Lazy PBR texture loader for Neon Lab R2.
 * Imported only inside app.ts (after the visitor's first sign), keeping pre-interaction transfer
 * under the 172 KB landing budget. All textures are original compressed WebP assets.
 */
import * as THREE from 'three';

import basaltAlbedoUrl from './textures/basalt-albedo.webp?url';
import basaltNormalUrl from './textures/basalt-normal.webp?url';
import basaltArmUrl from './textures/basalt-arm.webp?url';
import cliffAlbedoUrl from './textures/cliff-albedo.webp?url';
import cliffNormalUrl from './textures/cliff-normal.webp?url';
import cliffArmUrl from './textures/cliff-arm.webp?url';
import concreteAlbedoUrl from './textures/concrete-albedo.webp?url';
import concreteNormalUrl from './textures/concrete-normal.webp?url';
import concreteArmUrl from './textures/concrete-arm.webp?url';
import skyPredawnUrl from './textures/sky-predawn.webp?url';

export interface PbrSet {
  albedo: THREE.Texture;
  normal: THREE.Texture;
  /** Packed linear map: R = AO, G = Roughness, B = Height. */
  arm: THREE.Texture;
}

export interface NeonTextures {
  basalt: PbrSet;
  cliff: PbrSet;
  concrete: PbrSet;
  sky: THREE.Texture;
  dispose(): void;
}

export async function loadNeonTextures(renderer: THREE.WebGLRenderer): Promise<NeonTextures> {
  const loader = new THREE.TextureLoader();
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const loadTex = async (url: string, srgb: boolean, wrapRepeat = true): Promise<THREE.Texture> => {
    const tex = await loader.loadAsync(url);
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = wrapRepeat ? THREE.RepeatWrapping : THREE.MirroredRepeatWrapping;
    tex.wrapT = wrapRepeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    tex.anisotropy = maxAniso;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  };

  const [bAlb, bNrm, bArm, cAlb, cNrm, cArm, mAlb, mNrm, mArm, sky] = await Promise.all([
    loadTex(basaltAlbedoUrl, true),
    loadTex(basaltNormalUrl, false),
    loadTex(basaltArmUrl, false),
    loadTex(cliffAlbedoUrl, true),
    loadTex(cliffNormalUrl, false),
    loadTex(cliffArmUrl, false),
    loadTex(concreteAlbedoUrl, true),
    loadTex(concreteNormalUrl, false),
    loadTex(concreteArmUrl, false),
    loadTex(skyPredawnUrl, true, false),
  ]);

  const all = [bAlb, bNrm, bArm, cAlb, cNrm, cArm, mAlb, mNrm, mArm, sky];

  return {
    basalt: { albedo: bAlb, normal: bNrm, arm: bArm },
    cliff: { albedo: cAlb, normal: cNrm, arm: cArm },
    concrete: { albedo: mAlb, normal: mNrm, arm: mArm },
    sky,
    dispose() {
      for (const t of all) t.dispose();
    },
  };
}
