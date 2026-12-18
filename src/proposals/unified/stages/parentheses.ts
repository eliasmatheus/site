/**
 * The two parentheses, the thread of the first half. Far on the horizon at the portrait, two
 * faint glows drifting apart in the cloud (the distance between what he did best and what he did
 * all day), closing round him when the line of code is fixed, and left below once he is through.
 *
 * Owner: Opus (where they are, when). Their look is Astra's (image/neon.ts).
 */
import * as THREE from 'three';
import type { StageModule } from '../core/stage';
import { knotIndex } from '../core/journey';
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
    // Where they are at each moment of the first half.
    const marks: Mark[] = [
      { k: 0, at: new THREE.Vector3(-6, 9.5, -240), scale: 1.6, gap: 1, glow: 1 },
      { k: knotIndex('nave'), at: new THREE.Vector3(-6, 12, -250), scale: 1.6, gap: 1, glow: 0.8 },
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
    return {
      group: p.group,
      update(f) {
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
        // Always facing the camera's side of the world, upright.
        p.group.rotation.y = Math.atan2(
          f.camera.position.x - p.group.position.x,
          f.camera.position.z - p.group.position.z,
        );
        p.group.visible = f.k < knotIndex('liftoff') + 0.5;
      },
    };
  },
};
