/**
 * The ad, 2020 (final script): at the bottom, with the tide over the stone and the light at half,
 * a small white light comes on in his hand, the size of a phone, under his chin. After years of
 * looking at doors on the horizon, the answer was this close. No words on it: the words of the
 * moment are captions (core/copy.ts). It trembles as it comes on, holds, and lets go at the click,
 * where the answer is in the water.
 *
 * Drawn from scratch: no logo, no name, no interface of a real network.
 *
 * Owner: Opus (the light in his hand), Astra (its light on the suit and the visor, image/).
 */
import * as THREE from 'three';
import { knotIndex } from '../core/journey';
import type { StageModule } from '../core/stage';

/** A phone, in metres. */
const W = 0.075;
const H = 0.155;

/** The screen: a white glow with two soft grey bars, nothing to read. */
function screenTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 120;
  c.height = 248;
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = '#f6f8ff';
    g.beginPath();
    g.roundRect(2, 2, 116, 244, 18);
    g.fill();
    const grad = g.createLinearGradient(0, 40, 0, 170);
    grad.addColorStop(0, 'rgba(255, 220, 170, 0.9)');
    grad.addColorStop(1, 'rgba(255, 245, 230, 0.2)');
    g.fillStyle = grad;
    g.fillRect(12, 40, 96, 120);
    g.fillStyle = 'rgba(80, 90, 110, 0.28)';
    g.fillRect(14, 176, 80, 9);
    g.fillRect(14, 194, 56, 9);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** A soft round glow, for the light it throws. */
function glowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  if (g) {
    const rg = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    rg.addColorStop(0, 'rgba(255,255,255,1)');
    rg.addColorStop(0.3, 'rgba(255,255,255,0.3)');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = rg;
    g.fillRect(0, 0, 64, 64);
  }
  return new THREE.CanvasTexture(c);
}

export const post: StageModule = {
  id: 'post',
  owner: 'opus',
  create({ reduced }) {
    const group = new THREE.Group();
    const kAd = knotIndex('cloud');
    const kClick = knotIndex('click');

    const screenMat = new THREE.MeshBasicMaterial({
      map: screenTexture(),
      transparent: true,
      opacity: 0,
      fog: false,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(W, H), screenMat);
    screen.renderOrder = 6;
    group.add(screen);
    const glowMat = new THREE.SpriteMaterial({
      map: glowTexture(),
      color: new THREE.Color(0xeaf0ff),
      transparent: true,
      opacity: 0,
      fog: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const glow = new THREE.Sprite(glowMat);
    glow.renderOrder = 7;
    group.add(glow);

    const toFace = new THREE.Vector3();
    const smooth = THREE.MathUtils.smoothstep;
    return {
      group,
      update(f) {
        const k = f.k;
        // Off while f.hold is 0 (core/app.ts): the ad comes back as a place, not a phone.
        group.visible = f.hold > 0.01 && k > kAd - 0.5 && k < kClick + 0.1;
        if (!group.visible) return;
        // It comes on like a phone in the dark: a tremble, then on; out as the line runs.
        let on = smooth(k, kAd - 0.2, kAd - 0.02) * (1 - smooth(k, kClick - 0.25, kClick));
        if (!reduced && on > 0 && on < 1)
          on *= 0.55 + 0.45 * Math.sin(f.time * 31) * Math.sin(f.time * 7);
        on *= f.hold;
        // In his hand, a little in front of it, turned up to his face (the lamp is at his helmet).
        toFace.subVectors(f.lampPos, f.hand).normalize();
        screen.position.copy(f.hand).addScaledVector(toFace, 0.06);
        screen.lookAt(f.lampPos);
        // A lit screen in the dark is as bright as anything around it.
        const lit = Math.min(3, 1.1 / Math.max(0.25, f.mood.exposure));
        screenMat.color.setScalar(lit);
        screenMat.opacity = on;
        glow.position.copy(screen.position);
        glow.scale.setScalar(0.55 + 0.05 * Math.sin(f.time * 5));
        glowMat.opacity = 0.55 * on;
      },
    };
  },
};
