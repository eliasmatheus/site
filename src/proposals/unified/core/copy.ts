/**
 * The words of the trip (round 7, the final script): one version only. Plain English, first person,
 * short, no dashes. Every line comes from something Elias said; the sources, and his answers to the
 * lines that needed a yes, are in the round's COPY.md and RESPOSTAS.md (outside the repository).
 *
 * Owner: Opus (the script).
 */
import type { StopId } from './journey';

export interface StopCopy {
  id: StopId;
  kicker: string;
  label: string;
  /** The name in the chapter list, when it is not the kicker's label. */
  chapter?: string;
  /** Trusted markup: only <em>. */
  title: string;
  body: string[];
  /** The stop's quest, if it has one: how to play it, in one line. */
  quest?: string;
}

export const copy: StopCopy[] = [
  {
    id: 'portrait',
    kicker: 'Elias Matheus',
    label: 'Software engineer',
    title: 'Let’s turn big ideas <em>into things that stand.</em>',
    body: [
      'I build products end to end, conducting an orchestra of AI agents.',
      'Scroll, and I will take you back.',
    ],
  },
  {
    id: 'stands',
    kicker: '01',
    label: 'What stands',
    title: 'I made things <em>stand.</em>',
    body: ['I loved solving their problems, and I admired engineering.'],
  },
  {
    id: 'doors',
    kicker: '02',
    label: 'Doors',
    title: 'I looked <em>everywhere.</em>',
    body: ['Every door looked like the answer from far away.'],
  },
  {
    id: 'ran',
    kicker: '03',
    label: 'It ran',
    title: '<em>It ran.</em>',
    body: ['My first line of code failed. Two parentheses fixed it. That is when I knew.'],
  },
  {
    id: 'net',
    kicker: '04',
    label: 'No net',
    title: 'I quit a steady job <em>for four months of work.</em>',
    body: ['Less pay. Over 100 screens to build. One frontend dev, and it was me.'],
  },
  {
    id: 'inside',
    kicker: '05',
    label: 'Rainforest',
    chapter: 'Inside and out',
    title: 'Prettier <em>inside and out.</em>',
    body: ['I rebuilt a product while people were using it. I still check what holds it up.'],
    quest: 'Press G, or tap Inside / Outside, to see what holds it up.',
  },
  {
    id: 'time',
    kicker: '06',
    label: 'In time',
    title: 'I do not write code anymore. <em>I conduct it.</em>',
    body: ['An orchestra of AI agents, and I keep it in time.'],
  },
  {
    id: 'next',
    kicker: '07',
    label: 'Next',
    title: 'Next: <em>AI and security.</em>',
    body: ['Another door. This time I know what to do with one.'],
  },
];

/** The chapter list (the portrait is the cover, not a chapter). */
export const chapters: { id: StopId; title: string }[] = copy
  .filter((c) => c.id !== 'portrait')
  .map((c) => ({ id: c.id, title: c.chapter ?? c.label }));

/**
 * The date on the film at each stop: a fixed text, null for today's date, or 'count' for the
 * stops whose date runs with the flight (core/app.ts, `filmDate`).
 */
export const years: Record<StopId, string | null | 'count'> = {
  portrait: null,
  stands: "'17 '20",
  doors: "'17 '20",
  ran: "'20",
  net: 'count',
  inside: "'21 '26",
  time: null,
  next: null,
};

/**
 * Dates that run with the flight: from `from` to `to` (knot plus offset), the film shows a day
 * between `start` and `end` (YYYY-MM-DD; null is today), in step with the scroll.
 * Then, from `jump` on, it shows `after` until the next stop takes over.
 *
 * The crossing runs today back to 2017, when he started in engineering. No net counts the days of
 * the contract up to February 28, 2021, and jumps to March 1 as he comes out of the clouds over
 * the bridge and the first walker crosses it: not one day without work.
 */
export interface FilmRun {
  from: [string, number];
  to: [string, number];
  start: string | null;
  end: string;
  jump?: { at: [string, number]; until: [string, number]; after: string };
}

export const runs: FilmRun[] = [
  { from: ['helmet', 0.5], to: ['lift', 0.1], start: null, end: '2017-01-02' },
  {
    from: ['gate3', 0.4],
    to: ['test', 0.3],
    start: '2020-11-01',
    end: '2021-02-28',
    jump: { at: ['rebuildIn', -0.3], until: ['rebuild', -0.3], after: "'21 03 01" },
  },
];

/**
 * A stretch with a stamp of its own between the captions. The AI scale has no dates we know for
 * each step, so the film shows a neutral stamp, steady, until he reaches the conductor.
 */
export const stretches: { from: [string, number]; to: 'rejoin'; stamp: string }[] = [
  { from: ['thread', 0], to: 'rejoin', stamp: '·· ·· ··' },
];

/**
 * Captions for the moments that happen in flight, between stops. Each shows while the flight is
 * within `span` knots of `knot` + `offset`; `stamp` overrides the date on the film meanwhile. None
 * of them holds the flight back: the pace is the flight's (flight/pace.ts). Offsets from Neon
 * (PEDIDOS.md, round 7, step 1).
 */
export interface Caption {
  knot: string;
  offset: number;
  span: number;
  text: string;
  stamp?: string;
}

export const captions: Caption[] = [
  // What stands, the second pass under the same beam.
  {
    knot: 'nave2',
    offset: 0,
    span: 0.7,
    text: 'I knew what every beam could carry. The work used so little of what I could do.',
  },
  // The tide, after two silent seconds.
  { knot: 'roof', offset: 0.15, span: 0.55, text: '2020. I ran out of ground.', stamp: "'20" },
  // The ad, as he lowers his head.
  {
    knot: 'cloud',
    offset: -0.1,
    span: 0.45,
    text: 'I spent years looking. It showed up while I was scrolling, like you are now.',
    stamp: "'20",
  },
  {
    knot: 'cloud',
    offset: 0.4,
    span: 0.45,
    // The portal of the ad carries its words (Neon); the caption only says what he did.
    text: 'I signed up.',
    stamp: "'20",
  },
  // Out of the click, once he is through the cloud and the title of It ran has gone.
  {
    knot: 'gate1',
    offset: -0.4,
    span: 0.8,
    text: 'Thank you, Gustavo Guanabara. Your free Python course was that line.',
    stamp: "'20",
  },
  // The climb, at the second ring.
  {
    knot: 'liftoff',
    offset: 0,
    span: 0.75,
    text: 'Four months of course. My head was frying. I loved it.',
    stamp: "'20",
  },
  // No net: back to a board that already worked.
  { knot: 'pages', offset: 0.4, span: 0.4, text: 'This one already worked. I went back anyway.' },
  // Out of the clouds, over the water by the bridge: the date jumps with the first walker.
  {
    knot: 'rebuildIn',
    offset: 0.05,
    span: 0.42,
    text: 'Contract over on February 28. New job on March 1.',
  },
  // At the crown, as the new beam takes the load and the old one is let down.
  {
    knot: 'rebuildOut',
    offset: 0,
    span: 0.45,
    text: 'Then a codebase where nothing merged without a test. I adapted again.',
  },
  // The escape: one caption over the four beats, then the lamp goes out.
  {
    knot: 'scale',
    offset: -0.04,
    span: 0.92,
    text: 'First AI wrote my lines. Then blocks. Then files. Then whole features.',
  },
  {
    knot: 'scale',
    offset: 0.7,
    span: 0.4,
    text: 'The way I worked died. It scared me. It thrilled me too.',
  },
  // Back to the water, with the whole trail reflected.
  {
    knot: 'return',
    offset: -0.1,
    span: 0.9,
    text: 'One long exposure. The circles are in it too.',
  },
];
