/**
 * The one amber footing, kept in sight on the way up: the white of the base beams beside it is
 * held down, and it carries a small glow of its own. Both are gone before the journey's frame.
 */
import * as THREE from 'three';
import { GROUND, HALF, ROCK, Z1 } from '../unified/stages/church-plan';

export function createFooting(church: THREE.Object3D): {
  glow: THREE.Sprite;
  update(on: number, camera: THREE.PerspectiveCamera): void;
} {
  const uOpening = { value: 0 };
  // The journey hides its drawing from any eye below the sea (its mirror's camera). Here the lens
  // itself is below while half of it already looks at the air: the church must not go missing.
  const uDive = { value: 0 };
  let found = false;
  church.traverse((o) => {
    if (!(o instanceof THREE.LineSegments) || !(o.material instanceof THREE.ShaderMaterial)) return;
    const m = o.material;
    const ink =
      'gl_FragColor = vec4(mix(uColor, vec3(5.0, 1.1, 0.035), step(0.999, vPad)) * uOn, 1.0);';
    if (!m.fragmentShader.includes(ink) || !m.vertexShader.includes('cameraPosition.y < 0.0'))
      return;
    found = true;
    m.uniforms['uOpening'] = uOpening;
    m.uniforms['uDive'] = uDive;
    m.vertexShader = m.vertexShader
      .replace(
        'varying float vPad;',
        'varying float vPad;\nvarying float vHigh;\nuniform float uDive;',
      )
      .replace('if (cameraPosition.y < 0.0)', 'if (cameraPosition.y < 0.0 && uDive < 0.5)')
      .replace('vPad = aPad;', 'vPad = aPad;\n  vHigh = (modelMatrix * vec4(position, 1.0)).y;');
    m.fragmentShader = m.fragmentShader
      .replace('void main() {', 'uniform float uOpening;\nvarying float vHigh;\nvoid main() {')
      .replace(
        ink,
        `${ink}
  float amber = step(0.999, vPad);
  float base = (1.0 - amber) * (1.0 - smoothstep(${GROUND.toFixed(2)}, ${(GROUND + 0.5).toFixed(2)}, vHigh));
  gl_FragColor.rgb *= 1.0 + uOpening * (0.5 * amber - 0.55 * base);`,
      );
    m.needsUpdate = true;
  });
  if (!found) throw new Error('drawing');

  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  if (g) {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)');
    r.addColorStop(0.14, 'rgba(255,255,255,.5)');
    r.addColorStop(0.32, 'rgba(255,255,255,.17)');
    r.addColorStop(0.62, 'rgba(255,255,255,.035)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
  }
  const material = new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(c),
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    fog: false,
  });
  const glow = new THREE.Sprite(material);
  glow.position.set(-HALF, ROCK + 0.25, Z1 + 0.6);
  return {
    glow,
    update(on, camera) {
      uOpening.value = on;
      uDive.value = camera.position.y < 0 ? 1 : 0;
      glow.visible = on > 0.004;
      material.color.setRGB(2.4 * on, 0.74 * on, 0.11 * on);
      // Never smaller than the eye can hold on to, however far the lens.
      const deep = THREE.MathUtils.smoothstep(-camera.position.y, 0, 3);
      const d = glow.position.distanceTo(camera.position);
      glow.scale.setScalar(
        Math.max(2.2, d * (camera.aspect < 1 ? 0.11 : 0.085) * (1 + 0.6 * deep)),
      );
    },
  };
}
