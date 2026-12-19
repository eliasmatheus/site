/**
 * The two parentheses, the thread of the first half. Tall on the water at the portrait, left of
 * him (their base on the sea, so the mirror doubles them), left behind as he flies over the bay,
 * two faint glows drifting apart in the cloud (the distance between what he did best and what he did
 * all day), closing round him when the line of code is fixed, and left below once he is through.
 *
 * Owner: Opus (where they are, when). Their look is Astra's (image/neon.ts).
 */
import * as THREE from 'three';
import type { StageModule } from '../core/stage';
import { knotIndex, moodAt } from '../core/journey';
import { newPose, poseAt } from '../core/flight';
import { KNOTS } from '../flight/route';
import { parentheses as makeParentheses } from '../image/neon';

interface Mark {
  k: number;
  at: THREE.Vector3;
  scale: number;
  gap: number;
  glow: number;
}

export const parentheses: StageModule = {
  id: 'parentheses',
  owner: 'opus',
  create() {
    const p = makeParentheses();
    const at = (id: string): THREE.Vector3 =>
      new THREE.Vector3(...(KNOTS[knotIndex(id)]?.at ?? [0, 0, 0]));
    // At the portrait they are framed on screen (Astra's composition): a wide screen puts them
    // left of him, their centre at 30% across and 40% down, 56% of the height tall; a tall
    // screen behind his shoulders, 50% across, 39% down, 90% of the width wide. The distance is
    // the one that sets their base on the water.
    const view = new THREE.PerspectiveCamera();
    const pose = newPose();
    const ray = new THREE.Vector3();
    const fwd = new THREE.Vector3();
    const portrait = new THREE.Vector3();
    let portraitScale = 1;
    let framedFor = 0;
    const frame = (aspect: number): void => {
      const tall = aspect < 1;
      poseAt(0, pose, tall);
      if (tall) pose.look.lerp(pose.pos, 0.25 * (1 - aspect));
      const widen = tall ? Math.min(1.85, (1.15 / aspect) ** 0.62) : 1;
      const tanH = Math.tan((moodAt(0).fov * Math.PI) / 360) * widen;
      view.fov = (2 * Math.atan(tanH) * 180) / Math.PI;
      view.aspect = aspect;
      view.position.copy(pose.cam);
      view.lookAt(pose.look);
      view.updateMatrixWorld(true);
      view.updateProjectionMatrix();
      ray
        .set(tall ? 0 : -0.4, tall ? 0.22 : 0.2, 0.5)
        .unproject(view)
        .sub(view.position)
        .normalize();
      view.getWorldDirection(fwd);
      const along = ray.dot(fwd);
      // Visible arcs: about 15.6 tall and 15 wide at scale 1 (image/neon.ts).
      const heightPerT = tall
        ? 0.9 * 2 * tanH * aspect * along * (15.6 / 15)
        : 0.56 * 2 * tanH * along;
      const den = heightPerT / 2 - ray.y;
      const t = den > 0.01 ? Math.min(120, view.position.y / den) : 40;
      portrait.copy(view.position).addScaledVector(ray, t);
      portraitScale = (heightPerT * t) / 15.6;
      framedFor = aspect;
    };
    // Where they are at each moment of the first half.
    const marks: Mark[] = [
      { k: 0, at: portrait, scale: 1, gap: 1, glow: 1 },
      { k: knotIndex('bay'), at: portrait, scale: 1, gap: 1, glow: 0.7 },
      { k: knotIndex('door'), at: portrait, scale: 1, gap: 1, glow: 0 },
      {
        k: knotIndex('roof'),
        at: at('cloud').add(new THREE.Vector3(-1, 4, -26)),
        scale: 0.9,
        gap: 2.6,
        glow: 0,
      },
      {
        k: knotIndex('cloud'),
        at: at('cloud').add(new THREE.Vector3(-1, 4, -26)),
        scale: 0.9,
        gap: 2.6,
        glow: 0.35,
      },
      {
        k: knotIndex('click'),
        at: at('runs').add(new THREE.Vector3(0, 7, 0)),
        scale: 0.55,
        gap: 2.2,
        glow: 0.7,
      },
      {
        k: knotIndex('runs'),
        at: at('runs').add(new THREE.Vector3(0, 7, 0)),
        scale: 0.55,
        gap: 0.62,
        glow: 1.4,
      },
      {
        k: knotIndex('above'),
        at: at('runs').add(new THREE.Vector3(0, 7, 0)),
        scale: 0.55,
        gap: 0.62,
        glow: 0.9,
      },
      {
        k: knotIndex('liftoff'),
        at: at('runs').add(new THREE.Vector3(0, 7, 0)),
        scale: 0.55,
        gap: 0.62,
        glow: 0.3,
      },
    ];
    const tmp = new THREE.Vector3();
    const kRoof = knotIndex('roof');
    const kGone = knotIndex('liftoff') + 0.5;
    // Round 5: by default the opening is the original ellipse again, now a passage: it stands
    // where the flight crosses (the lift knot, the same place and turn as the shapes behind
    // ?ring=a|b|c in image/gate.ts), and he flies through it. With ?ring the shapes take the
    // opening and the parentheses wait in the cloud for the click.
    const ellipse = new URLSearchParams(location.search).get('ring') === null;
    const kLift = knotIndex('lift');
    const kDoor = knotIndex('door');
    const crossing = new THREE.Vector3(...(KNOTS[kLift]?.at ?? [-9, 3.3, -14.3]));
    const onWide = new THREE.Vector3(-9, 3.3, -14.3);
    const onTall = new THREE.Vector3(0, 2.93, -10.75);
    const passage = new THREE.Vector3();
    /** Its size as a passage: about 7.8 m tall, the arcs clear of him as he goes through. */
    const PASSAGE = 0.5;
    if (ellipse) for (const m of marks.slice(0, 3)) m.at = passage;
    return {
      group: p.group,
      update(f) {
        if (f.camera.aspect !== framedFor) {
          frame(f.camera.aspect);
          for (const m of marks.slice(0, 3)) m.scale = ellipse ? PASSAGE : portraitScale;
        }
        const tall = f.camera.aspect < 1;
        const shift = THREE.MathUtils.smoothstep(f.k, 0.5, 1.45);
        if (ellipse) passage.lerpVectors(tall ? onTall : onWide, crossing, shift);
        let i = 0;
        while (i < marks.length - 2 && f.k > (marks[i + 1]?.k ?? 0)) i++;
        const a = marks[i];
        const b = marks[i + 1];
        if (!a || !b) return;
        const t = THREE.MathUtils.smoothstep(f.k, a.k, b.k);
        p.group.position.copy(tmp.copy(a.at).lerp(b.at, t));
        p.group.scale.setScalar(a.scale + (b.scale - a.scale) * t);
        p.setGap(a.gap + (b.gap - a.gap) * t);
        p.setGlow(a.glow + (b.glow - a.glow) * t);
        // As a passage, square to the flight; later, facing the camera's side of the world.
        if (ellipse && f.k < kDoor) p.group.rotation.y = 0.56 * (tall ? shift : 1);
        else
          p.group.rotation.y = Math.atan2(
            f.camera.position.x - p.group.position.x,
            f.camera.position.z - p.group.position.z,
          );
        // Round 5: the opening has Astra's apertures (image/gate.ts); the parentheses wait in the
        // cloud for the click, unseen before it.
        p.group.visible = (ellipse || f.k > kRoof - 0.1) && f.k < kGone;
      },
    };
  },
};
