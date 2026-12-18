// Ground truth: the copy and the camera stops of the opus proposal (/proposals/opus/).
// The site is a boring log. Depth is time: the visitor drills to the bedrock (1997) and rises
// through the layers in the order they were laid down, back to the surface (today).

/** One layer of the section. Depths in meters, negative below the ground. */
export interface Stratum {
  id: string;
  /** Depth of the top of the layer (world y). */
  top: number;
  years: string;
  /** Boring log description, in the grammar of a real soil report. */
  log: string;
  /** SPT blow count, the "N" of a boring log, as a figure of speech. */
  n: string;
}

export const strata: Stratum[] = [
  { id: 'topsoil', top: 0, years: '2026', log: 'Topsoil, loose, still settling', n: 'n/a' },
  {
    id: 'laminated',
    top: -1.0,
    years: '2021 to 2026',
    log: 'Silt, finely laminated, cross-bedded below, planar above',
    n: '32',
  },
  { id: 'hardband', top: -4.0, years: '2020', log: 'Hard band. Refusal', n: '50/10' },
  { id: 'sand', top: -4.32, years: '2019 to 2020', log: 'Fine sand, dry, uniform, loose', n: '2' },
  { id: 'clay', top: -6.6, years: '2012 to 2019', log: 'Clay, stiff, fissured. Footing', n: '18' },
  {
    id: 'bedrock',
    top: -10.6,
    years: 'Late 90s to 2011',
    log: 'Bedrock, foliated. Fossil',
    n: '>50',
  },
];

/** The unconformity between the bedrock and the clay: the 2011 choice. */
export const unconformity = -10.6;

export type StopId =
  'surface' | 'bedrock' | 'choice' | 'footing' | 'desert' | 'click' | 'laminated' | 'arrival';

export interface Stop {
  id: StopId;
  /** Camera center, world meters. */
  y: number;
  /** View height in meters (zoom). Mobile uses `vhMobile` when given. */
  vh: number;
  vhMobile?: number;
  /** Camera x on phones, to make room for labels. */
  xMobile?: number;
  /** Lamp rest position (world), relative to the camera center. Desktop and mobile. */
  lamp: [number, number];
  lampMobile: [number, number];
  /** Global daylight: 0 keeps the drawing, 1 turns all of it into matter. */
  ambient: number;
  /** Seconds to arrive here from the previous stop. */
  duration: number;
  /** Depth readout on the ruler. */
  year: string;
}

export const stops: Stop[] = [
  {
    id: 'surface',
    y: 0.75,
    vh: 6,
    vhMobile: 7,
    lamp: [1.0, -1.15],
    lampMobile: [0.3, -1.3],
    ambient: 0,
    duration: 1.6,
    year: 'Today',
  },
  {
    id: 'bedrock',
    y: -12.45,
    vh: 6,
    vhMobile: 7,
    lamp: [0.15, 0.05],
    lampMobile: [0.05, 0.1],
    ambient: 0,
    duration: 3.6,
    year: 'Late 90s',
  },
  {
    id: 'choice',
    y: -10.35,
    vh: 6,
    vhMobile: 7,
    lamp: [0.9, -0.2],
    lampMobile: [0.3, 0.4],
    ambient: 0,
    duration: 1.5,
    year: '2011',
  },
  {
    id: 'footing',
    y: -8.4,
    vh: 6,
    vhMobile: 7,
    lamp: [0.5, -0.6],
    lampMobile: [0.2, 0.3],
    ambient: 0,
    duration: 1.5,
    year: '2012',
  },
  {
    id: 'desert',
    y: -5.35,
    vh: 6,
    vhMobile: 7,
    lamp: [0.8, 0.0],
    lampMobile: [0.2, 0.6],
    ambient: 0,
    duration: 1.6,
    year: '2019',
  },
  {
    id: 'click',
    y: -4.2,
    vh: 6,
    vhMobile: 7,
    lamp: [0.7, 0.1],
    lampMobile: [0.1, 0.4],
    ambient: 0,
    duration: 1.2,
    year: '2020',
  },
  {
    id: 'laminated',
    y: -2.35,
    vh: 6,
    vhMobile: 7,
    lamp: [0.9, 0.2],
    lampMobile: [0.2, 0.5],
    ambient: 0,
    duration: 1.6,
    year: '2021',
  },
  {
    id: 'arrival',
    y: -3.2,
    vh: 21,
    vhMobile: 21,
    xMobile: 1.7,
    lamp: [0, 0],
    lampMobile: [0, 0],
    ambient: 1,
    duration: 2.6,
    year: '2026',
  },
];

/** On-screen copy per stop. Plain English, short lines, no em dashes. */
export const copy = {
  header: { name: 'Elias Matheus', work: 'Work →', soundOn: 'Sound on', soundOff: 'Sound off' },
  surface: {
    kicker: 'Boring log No. 1 · Station 0',
    title: 'Ground truth.',
    lines: [
      'I used to design foundations.',
      'Before every project I asked for one thing: drill first.',
      'So let’s drill.',
    ],
    cue: 'Scroll to drill',
    cueTouch: 'Swipe up to drill',
  },
  bedrock: {
    kicker: '−12.5 m · Late 90s',
    title: 'Bedrock.',
    lines: [
      'My father brings home a Pentium. 64 MB of RAM.',
      'Everything above was laid down on this.',
    ],
    hint: 'Move the light',
    hintTouch: 'Drag the light',
  },
  choice: {
    kicker: '−10.6 m · 2011',
    title: 'The choice.',
    lines: [
      'I wanted to study computers. I picked civil engineering.',
      'For years I called it a mistake.',
    ],
  },
  footing: {
    kicker: '−8.4 m · 2012 to 2019',
    title: 'Foundations.',
    lines: [
      'Too small, it fails. Too big, it costs too much.',
      'I learned to find the line between.',
      'And I talked clients into drilling before building.',
    ],
  },
  desert: {
    kicker: '−5.4 m · 2019',
    title: 'Loose ground.',
    lines: ['Good at the job. Still loved it.', 'But the ground stopped pushing back.'],
    quest: 'Press the sand',
    result: 'N = 2. Loose. Nothing to build on.',
  },
  click: {
    kicker: '−4.2 m · 2020',
    title: 'Refusal.',
    lines: [
      'One line of Python. It failed. I fixed it. It ran.',
      'The first thing in years that pushed back.',
    ],
    quest: 'Press the hard band',
    codeError: "print 'Olá, Mundo!'",
    codeErrorMsg: 'SyntaxError: Missing parentheses',
    codeFixed: "print('Olá, Mundo!')",
    output: 'Olá, Mundo!',
    note: 'Refusal: the sampler will not go further. For a foundation, good news.',
  },
  laminated: {
    kicker: '−2.4 m · 2021 to 2026',
    title: 'Five years, one frontend.',
    lines: ['4,686 commits at Rainforest.', 'A history that started tangled and ended straight.'],
    stats: ['Bundle 1.22 MB → 81 kB', 'Tests 0 → 2,960', 'Button systems 4 → 1'],
  },
  arrival: {
    kicker: 'Boring log No. 1 · complete',
    title: 'Everything I build stands on what came before.',
    lines: ['Even the choice I thought was wrong.'],
    work: 'See the work',
    again: 'Drill again',
    floors: [
      ['Civil engineering', ''],
      ['Frontend', '2020'],
      ['Full stack', ''],
      ['AI engineer', 'under construction'],
    ],
  },
} as const;
