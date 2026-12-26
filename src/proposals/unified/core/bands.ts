/**
 * The colours of the exposure: every time he started over, the light he carries changes colour,
 * and the trail keeps each stretch in the colour it had. The photograph at the end is these bands
 * side by side. Also: the stretch of the AI scale where his lamp goes out and the light goes on
 * without him.
 *
 * Owner: Opus. The colours are Astra's (PEDIDOS.md, round 4): change them here, one place.
 */
import * as THREE from 'three';
import { knotIndex } from './journey';

/** Where each colour begins (a knot plus an offset, in knots), in the order they come. */
const BANDS: readonly { knot: string; offset: number; hex: string }[] = [
  // Coral at his boots, in the portrait.
  { knot: 'portrait', offset: 0, hex: '#ff6741' },
  // Silver blue in the church and over the bay: the engineer.
  { knot: 'door', offset: -0.6, hex: '#afcada' },
  // Amber through the gap: the post.
  { knot: 'roof', offset: 0.25, hex: '#ffb548' },
  // Apricot as the line runs: the click and the four months.
  { knot: 'click', offset: 0.12, hex: '#ff9766' },
  // Electric blue: React, a hundred pages.
  { knot: 'gate3', offset: 0.55, hex: '#397cff' },
  // Jade: the test, then Agility and Rainforest.
  { knot: 'pages', offset: 0.5, hex: '#36dcad' },
  // Lilac on dark ink: rigor, as the new beam takes the load and he leaves the bridge.
  { knot: 'rebuildOut', offset: 0, hex: '#bea6ff' },
  // Copper orange: the AI scale, the thread that rises from the lit crown of the bridge.
  { knot: 'thread', offset: 0.4, hex: '#ff7a3a' },
  // Gold in his hand: the conductor.
  { knot: 'dawnIn', offset: -0.35, hex: '#ffd47a' },
  // Violet on the way home: what comes next.
  { knot: 'photograph', offset: 0.3, hex: '#9075ff' },
];

/** How long one colour takes to become the next, in knots. */
const BLEND = 0.22;

const starts = BANDS.map((b) => knotIndex(b.knot) + b.offset);
const colours = BANDS.map((b) => new THREE.Color(b.hex));

/** The colour of the light at knot `k` (linear). */
export function bandAt(k: number, out: THREE.Color): THREE.Color {
  out.copy(colours[0] ?? out);
  for (let i = 1; i < starts.length; i++) {
    const at = starts[i] ?? Infinity;
    const c = colours[i];
    if (!c || k < at - BLEND / 2) break;
    out.lerp(c, THREE.MathUtils.smoothstep(k, at - BLEND / 2, at + BLEND / 2));
  }
  return out;
}

/**
 * The bands as a strip of texels from knot `from` to `to`, for the trail's shader. Linear colour,
 * so the line and the tube read it the same way.
 */
export function bandTexture(from: number, to: number, width = 512): THREE.DataTexture {
  const data = new Uint8Array(width * 4);
  const c = new THREE.Color();
  for (let i = 0; i < width; i++) {
    bandAt(from + ((to - from) * i) / (width - 1), c);
    data[i * 4] = Math.round(THREE.MathUtils.clamp(c.r, 0, 1) * 255);
    data[i * 4 + 1] = Math.round(THREE.MathUtils.clamp(c.g, 0, 1) * 255);
    data[i * 4 + 2] = Math.round(THREE.MathUtils.clamp(c.b, 0, 1) * 255);
    data[i * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(data, width, 1, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.needsUpdate = true;
  return t;
}

/**
 * The AI scale's last beat: his lamp goes out and the light runs on ahead of him, to the planet,
 * where it waits; he catches up with it as the conductor. Returns how far out his lamp is (0 to 1)
 * and where the head of the trail is (never behind him, never going back as he flies on).
 */
/** The last of the four beats of the escape (flight/pace.ts BEATS): there the lamp goes out. */
const OUT_K = knotIndex('scale') + 0.55;
/** Where the light waits for him; reaching it, his lamp comes back, gold. */
const WAIT_K = knotIndex('dawn') - 0.25;
/** The knot where he has caught up with his light again (the conductor's words wait for it). */
export const REJOIN_K = WAIT_K;

/** How far his lamp is out (0 to 1): at the last beat of the escape, until he catches his light. */
export function lampOutAt(k: number): number {
  return (
    THREE.MathUtils.smoothstep(k, OUT_K - 0.06, OUT_K + 0.08) *
    (1 - THREE.MathUtils.smoothstep(k, WAIT_K - 0.22, WAIT_K))
  );
}

/**
 * The knot the head of the light is at: `k` while he carries it, ahead of him (up to the waiting
 * place) once his lamp is out. `trailHeadAt(k) - k` is how far the light runs ahead, in knots: what
 * the camera chases.
 */
export function trailHeadAt(k: number): number {
  const ahead = k + (WAIT_K - OUT_K) * THREE.MathUtils.smoothstep(k, OUT_K, OUT_K + 0.5);
  return Math.max(k, Math.min(WAIT_K, ahead));
}

/**
 * Half light, at the bottom (the tide, 2020): 0 everywhere else, 1 while he has run out of ground.
 * One value for the trail, the sound and the moods to read together, each halving itself by it
 * (`gain * (1 - 0.5 * half)`). It comes down as the tide covers the point (`shore` to `roof`),
 * holds through the silence and the ad, and lets go as the line runs at the click: from there on
 * the light is in colour.
 */
const HALF_IN = [knotIndex('shore') - 0.2, knotIndex('roof')] as const;
// The half light of 2020 ends in the portal: on the other side there is colour.
const HALF_OUT = [knotIndex('cloud') + 0.28, knotIndex('cloud') + 0.42] as const;

export function halfLightAt(k: number): number {
  return (
    THREE.MathUtils.smoothstep(k, HALF_IN[0], HALF_IN[1]) *
    (1 - THREE.MathUtils.smoothstep(k, HALF_OUT[0], HALF_OUT[1]))
  );
}
