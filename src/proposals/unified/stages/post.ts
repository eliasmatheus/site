/**
 * The post, 2020: in the grey cloud his lamp is failing, and one thing lights up ahead, like a
 * phone in the dark. A post: learn to code, pay only once you are working in tech. It comes closer,
 * splits down the middle like a pair of doors, and we fly through the gap into amber light, out
 * of the grey and into the click. The words of the moment are captions (core/copy.ts).
 *
 * The post is drawn from scratch: no logo, no name, no interface of a real network.
 *
 * Owner: Opus (card, gap and words), Astra (the light on him through the gap, image/look.ts).
 */
import * as THREE from 'three';
import { knotIndex } from '../core/journey';
import type { StageModule } from '../core/stage';

const AMBER = '#ffb548';

/** The card, 3 by 3.75 m, as a canvas: a header, a picture of amber light, the words. */
function cardTexture(): THREE.CanvasTexture {
  const w = 600;
  const h = 750;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  if (g) {
    g.clearRect(0, 0, w, h);
    // A lit screen in the grey: paper white, so it is the brightest thing in the cloud.
    g.fillStyle = '#f4ede2';
    g.beginPath();
    g.roundRect(6, 6, w - 12, h - 12, 34);
    g.fill();
    // Header: an avatar ring and two grey lines, nobody's name.
    g.strokeStyle = AMBER;
    g.lineWidth = 5;
    g.beginPath();
    g.arc(62, 62, 24, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = 'rgba(60, 40, 20, 0.45)';
    g.fillRect(104, 46, 170, 14);
    g.fillStyle = 'rgba(60, 40, 20, 0.25)';
    g.fillRect(104, 70, 110, 11);
    // The picture: amber light coming through a gap.
    const top = 116;
    const ph = 420;
    const grad = g.createLinearGradient(0, top, 0, top + ph);
    grad.addColorStop(0, '#5a3412');
    grad.addColorStop(1, '#24160a');
    g.fillStyle = grad;
    g.fillRect(24, top, w - 48, ph);
    const beam = g.createLinearGradient(w / 2 - 70, 0, w / 2 + 70, 0);
    beam.addColorStop(0, 'rgba(255, 181, 72, 0)');
    beam.addColorStop(0.5, 'rgba(255, 214, 150, 0.95)');
    beam.addColorStop(1, 'rgba(255, 181, 72, 0)');
    g.fillStyle = beam;
    g.fillRect(w / 2 - 70, top, 140, ph);
    g.font = '600 58px "Space Grotesk Variable", system-ui, sans-serif';
    g.fillStyle = '#fff1dc';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('Learn to code.', w / 2, top + ph / 2 - 10);
    // The words under the picture.
    g.textAlign = 'left';
    g.textBaseline = 'top';
    g.font = '500 34px "Space Grotesk Variable", system-ui, sans-serif';
    g.fillStyle = '#2b1d0e';
    g.fillText('Pay only once you are', 40, top + ph + 34);
    g.fillText('working in tech.', 40, top + ph + 78);
    g.fillStyle = 'rgba(60, 40, 20, 0.2)';
    g.fillRect(40, top + ph + 140, 260, 12);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** A soft vertical stripe of light, for the gap. */
function gapTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const g = c.getContext('2d');
  if (g) {
    const across = g.createLinearGradient(0, 0, 128, 0);
    across.addColorStop(0, 'rgba(255,255,255,0)');
    across.addColorStop(0.42, 'rgba(255,255,255,0.35)');
    across.addColorStop(0.5, 'rgba(255,255,255,1)');
    across.addColorStop(0.58, 'rgba(255,255,255,0.35)');
    across.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = across;
    g.fillRect(0, 0, 128, 256);
    // Fade at both ends.
    g.globalCompositeOperation = 'destination-in';
    const along = g.createLinearGradient(0, 0, 0, 256);
    along.addColorStop(0, 'rgba(0,0,0,0)');
    along.addColorStop(0.2, 'rgba(0,0,0,1)');
    along.addColorStop(0.85, 'rgba(0,0,0,1)');
    along.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = along;
    g.fillRect(0, 0, 128, 256);
  }
  return new THREE.CanvasTexture(c);
}

export const post: StageModule = {
  id: 'post',
  owner: 'opus',
  create({ mobile, reduced }) {
    const group = new THREE.Group();
    const kCloud = knotIndex('cloud');
    const kClick = knotIndex('click');

    // The card keeps to the camera's view (the camera turns in the cloud): beside him on a wide
    // screen, above him on a phone, coming closer until we fly through it.
    const rig = new THREE.Group();
    rig.scale.setScalar(mobile ? 0.72 : 0.8);
    group.add(rig);
    const place = new THREE.Vector3();

    // The card, in two halves that part like doors.
    const map = cardTexture();
    const W = 3;
    const H = 3.75;
    const halves = [0, 1].map((side) => {
      const geo = new THREE.PlaneGeometry(W / 2, H);
      const uv = geo.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 0.5 + side * 0.5);
      geo.translate(side === 0 ? -W / 4 : W / 4, 0, 0);
      const mat = new THREE.MeshBasicMaterial({
        map,
        transparent: true,
        opacity: 0,
        fog: false,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const hinge = new THREE.Group();
      // Each half turns about its outer edge.
      hinge.position.x = side === 0 ? -W / 2 : W / 2;
      const mesh = new THREE.Mesh(geo, mat);
      // Over the cloud's layers (stages/distance.ts draws at 3): a lit screen is not veiled.
      mesh.renderOrder = 6;
      mesh.position.x = side === 0 ? W / 2 : -W / 2;
      hinge.add(mesh);
      rig.add(hinge);
      return { hinge, mat, side };
    });

    // The gap: amber light from the card up through the cloud, where he rises.
    const gapMat = new THREE.MeshBasicMaterial({
      map: gapTexture(),
      color: new THREE.Color(AMBER),
      transparent: true,
      opacity: 0,
      fog: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const gap = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), gapMat);
    gap.renderOrder = 7;
    rig.add(gap);
    // A glow behind the card: the light the post lets in.
    const haloMat = new THREE.MeshBasicMaterial({
      map: gapTexture(),
      color: new THREE.Color(AMBER),
      transparent: true,
      opacity: 0,
      fog: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(W * 2.6, H * 1.6), haloMat);
    halo.position.z = -0.05;
    halo.renderOrder = 5;
    rig.add(halo);

    const smooth = THREE.MathUtils.smoothstep;
    return {
      group,
      update(f) {
        const k = f.k;
        group.visible = k > kCloud - 0.45 && k < kClick + 0.1;
        if (!group.visible) return;
        // It lights up like a phone: a flicker, then on.
        let on = smooth(k, kCloud - 0.3, kCloud - 0.08);
        if (!reduced && on > 0 && on < 1)
          on *= 0.55 + 0.45 * Math.sin(f.time * 31) * Math.sin(f.time * 7);
        // Then it parts, and the gap opens up through the cloud.
        const open = smooth(k, kCloud + 0.33, kCloud + 0.62);
        const gone = 1 - smooth(k, kClick - 0.4, kClick - 0.05);
        // A lit screen: as bright in the dark cloud as anywhere (the grade's exposure is low here).
        const lit = Math.min(4, 1.15 / Math.max(0.2, f.mood.exposure));
        for (const h of halves) {
          h.hinge.rotation.y = (h.side === 0 ? 1 : -1) * open * 1.25;
          h.mat.opacity = on * gone * (1 - 0.7 * open);
          h.mat.color.setScalar(lit);
        }
        // Distance from the camera: drifting closer while it is read, then through it.
        const through = smooth(k, kCloud + 0.3, kCloud + 0.68);
        const d = 9 - 2.2 * smooth(k, kCloud - 0.3, kCloud + 0.3) - 6.6 * through;
        const side = 1 - through;
        place.set(mobile ? 0 : 2.1 * side, (mobile ? 2.2 : 0.45) * side, -d);
        rig.position.copy(place.applyQuaternion(f.camera.quaternion).add(f.camera.position));
        rig.quaternion.copy(f.camera.quaternion);
        gap.scale.set(0.1 + 2.6 * open, H * 1.25, 1);
        gapMat.opacity =
          smooth(k, kCloud + 0.25, kCloud + 0.45) *
          (1 - smooth(k, kCloud + 0.55, kCloud + 0.7)) *
          1.4;
        halo.scale.setScalar(1 + open * 1.4);
        // The light floods in as the doors open, and lets go as we are through.
        // Kept behind him: in front, it would only wash him out.
        haloMat.opacity =
          on *
          (0.15 + 0.4 * open) *
          (1 - smooth(k, kCloud + 0.5, kCloud + 0.68)) *
          smooth(d, 3.5, 6.5);
      },
    };
  },
};
