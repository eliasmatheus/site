/**
 * Where the wormhole sits on screen, from the tiny point to the tunnel's mouth, kept clear of
 * the first line of copy. Pure functions, in screen units: fractions of the height, from the
 * middle of the picture, y up (as the shader sees them). controller.ts measures the title and
 * projects the wormhole's direction; this module decides the circle.
 */

/** The first line of copy (eyebrow and title) on screen. */
export interface TitleBox {
  /** How far its widest line reaches from the middle, either way. */
  half: number;
  /** Its top edge (the eyebrow's), over the middle. */
  top: number;
  /** Its bottom edge, over the middle (negative below it). */
  bottom: number;
}

export interface Circle {
  x: number;
  y: number;
  r: number;
}

/** Until the title has been measured: a centered line about a third of the height wide. */
export const DEFAULT_TITLE: TitleBox = { half: 0.32, top: 0.1, bottom: -0.06 };

/** The air kept between the sphere and the text, and the gap beside it at the mouth's stop. */
const CLEAR = 0.03;
const GAP = 0.05;
/** The smallest room beside the title that still holds a sphere worth the name (keyframe 08). */
const MIN_ROOM = 0.36;
/** The sphere's radius at the mouth's stop: beside the title, and above it. */
const SIDE_R = 0.26;
const ABOVE_R = 0.17;

/**
 * Where the wormhole settles at its mouth's stop, and how big: keyframe 08, a large dark sphere
 * beside the title, never behind it. Where there is no room beside it (a phone, a squarer
 * window), it sits above the title instead. The screen is `aspect` wide.
 */
export function wormSpot(aspect: number, box: TitleBox): Circle {
  const room = aspect / 2 - box.half - GAP;
  if (room >= MIN_ROOM) {
    // As big as the room allows, a little short of the screen's edge.
    const r = Math.min(SIDE_R, room / 2 - 0.02);
    return { x: box.half + GAP + r, y: 0.02, r };
  }
  const r = Math.min(ABOVE_R, aspect / 2 - 0.04);
  return { x: 0, y: box.top + CLEAR + r, r };
}

/**
 * The circle moved out of the text's way, the shortest way: off the title's nearest edge, or
 * straight up when its center is over the text. Continuous, so a sphere sliding past the text
 * never jumps.
 */
export function clearOf(c: Circle, box: TitleBox, gap = CLEAR): Circle {
  const nx = Math.min(Math.max(c.x, -box.half), box.half);
  const ny = Math.min(Math.max(c.y, box.bottom), box.top);
  const dx = c.x - nx;
  const dy = c.y - ny;
  const d = Math.hypot(dx, dy);
  const need = c.r + gap;
  if (d >= need) return c;
  if (d < 1e-6) return { ...c, y: box.top + need };
  return { ...c, x: nx + (dx / d) * need, y: ny + (dy / d) * need };
}

/** Whether the circle covers any of the text (with no air kept). */
export function overText(c: Circle, box: TitleBox): boolean {
  const nx = Math.min(Math.max(c.x, -box.half), box.half);
  const ny = Math.min(Math.max(c.y, box.bottom), box.top);
  return Math.hypot(c.x - nx, c.y - ny) < c.r;
}

/**
 * Through the mouth: the sphere becomes the tunnel's mouth and grows past every corner of the
 * view, so once we are in, the wall is all there is (keyframe 09). `x`, `y` and `r` are the
 * sphere at the end of the plunge (its radius reaches the farthest corner, with a little to
 * spare). The tunnel is drawn in its own frame, fixed to the screen: its near rim centred on
 * the mouth with radius `t` (0.62 of the height; the wall within it runs past the edges), and
 * the far end at `end`, in units of `t` from that center (right of it on a desktop, as in the
 * frame; upright, low).
 */
export const mouthFor = (aspect: number) => {
  const phone = aspect < 0.8;
  const x = phone ? 0 : 0.1;
  const y = phone ? -0.02 : 0.02;
  return {
    x,
    y,
    r: Math.hypot(aspect / 2 + Math.abs(x), 0.5 + Math.abs(y)) + 0.05,
    t: 0.62,
    end: phone ? ([0.02, -0.26] as const) : ([0.12, 0.04] as const),
  };
};

/** The sphere's radius as a tiny point, before it shows anything. */
const POINT_R = 0.004;

/**
 * The wormhole at one moment of the departure. `seen` is where its direction lands on screen
 * through the camera; it drifts aside (`aside`, 0 to 1) to its spot by the title and grows with
 * the approach (`approach`, 0 to 1), always clear of the text. The plunge (`enter`, 0 to 1)
 * then carries it from the spot to the mouth, growing on a log scale so the way in keeps one
 * speed of perspective; by then the title has gone (frame.ts, BEAT_RANGES).
 */
export function wormAt(
  seen: { x: number; y: number },
  spot: Circle,
  mouth: Circle,
  box: TitleBox,
  approach: number,
  aside: number,
  enter: number,
): Circle {
  const at = clearOf(
    {
      x: seen.x + spot.x * aside,
      y: seen.y + spot.y * aside,
      r: POINT_R + (spot.r - POINT_R) * Math.pow(approach, 1.6),
    },
    box,
  );
  if (enter <= 0) return at;
  return {
    x: at.x + (mouth.x - at.x) * enter,
    y: at.y + (mouth.y - at.y) * enter,
    r: at.r * Math.pow(mouth.r / at.r, enter),
  };
}
