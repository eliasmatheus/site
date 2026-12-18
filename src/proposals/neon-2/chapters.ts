export interface Chapter {
  id: string;
  number: string;
  label: string;
  year: string;
  title: string;
  body: string;
  whisper?: string;
  /** Normalized progress t (0..1) where this chapter rests cleanly in view. */
  anchor: number;
  /** Range [start, end] where this chapter copy is active. */
  range: readonly [number, number];
}

export interface MetricPin {
  id: string;
  value: string;
  label: string;
  /** World-space position in the 3D scene (Stage 03). */
  world: readonly [number, number, number];
  /** Normalized progress window [fadeIn, peakStart, peakEnd, fadeOut]. */
  window: readonly [number, number, number, number];
}

export const CHAPTERS: readonly Chapter[] = [
  {
    id: 'coastal-edge',
    number: '01',
    label: 'The Coastal Edge',
    year: 'Before the leap',
    title: 'Every reinvention begins in the dark.',
    body: 'Brazil, coastal night, a sky full of real stars. Before software, I built for gravity. Something out past the edge kept pulling me forward.',
    anchor: 0.0,
    range: [0.0, 0.2],
  },
  {
    id: 'load-and-silence',
    number: '02',
    label: 'Load and Silence',
    year: '2011 to 2019',
    title: 'Structures that hold weight.',
    body: 'I studied Civil Engineering and designed load-bearing structures, including churches. I loved the precision and safety of it. By 2019, the weight was holding me in place.',
    anchor: 0.3,
    range: [0.2, 0.45],
  },
  {
    id: 'into-the-light',
    number: '03',
    label: 'Into the Light',
    year: '2020 to 2026',
    title: 'One missing pair of parentheses broke the dark open.',
    body: 'From my first Python script to five years rebuilding a live production frontend and crossing into full stack. Outside craft, inside rigor.',
    whisper: 'I can make the machine do this?',
    anchor: 0.67,
    range: [0.46, 0.85],
  },
  {
    id: 'reinvention-again',
    number: '04',
    label: 'Reinvention, Again',
    year: 'Now',
    title: 'Next chapter: AI engineer.',
    body: 'I do not fear a new shift. I embrace it with both hands. Beautiful on the outside, disciplined in the guts, ready for ambitious teams.',
    anchor: 0.99,
    range: [0.85, 1.01],
  },
] as const;

/** Audited Rainforest repository metrics (August 2026 audit, docs/conteudo-e-privacidade.md). */
export const STAGE_THREE_PINS: readonly MetricPin[] = [
  {
    id: 'bundle',
    value: '1.22 MB -> 81 kB',
    label: 'Initial transfer, 93% smaller',
    world: [-6.8, 3.8, -146],
    window: [0.54, 0.59, 0.72, 0.78],
  },
  {
    id: 'tests',
    value: '0 -> 2,960 tests',
    label: '66.4% line coverage, under a minute',
    world: [6.8, 1.9, -162],
    window: [0.58, 0.64, 0.77, 0.83],
  },
  {
    id: 'upgrade',
    value: 'v8 -> v22 live',
    label: '4,686 commits, 4 UI button systems to 1',
    world: [-6.2, -0.8, -178],
    window: [0.64, 0.7, 0.82, 0.88],
  },
  {
    id: 'ai-docs',
    value: '26 docs, 12 rules',
    label: 'Built to work alongside AI agents',
    world: [6.2, 4.2, -190],
    window: [0.68, 0.74, 0.84, 0.9],
  },
] as const;

export function chapterAt(t: number): { chapter: Chapter; index: number } {
  for (let i = 0; i < CHAPTERS.length; i++) {
    const c = CHAPTERS[i];
    if (c && t >= c.range[0] && t < c.range[1]) {
      return { chapter: c, index: i };
    }
  }
  const last = CHAPTERS[CHAPTERS.length - 1] as Chapter;
  return { chapter: last, index: CHAPTERS.length - 1 };
}
