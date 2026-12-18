/**
 * The words of the trip. Plain English, first person, short, no dashes. Facts only from the
 * brief: what is missing is a question for Elias, not a guess.
 *
 * Owner: Opus (the script).
 */
import type { StopId } from './journey';

export interface StopCopy {
  id: StopId;
  kicker: string;
  label: string;
  /** Trusted markup: only <em>. */
  title: string;
  body: string[];
}

export const copy: StopCopy[] = [
  {
    id: 'portrait',
    kicker: 'Elias Matheus',
    label: 'Software engineer',
    title: 'I reinvent myself <em>at the right time.</em>',
    body: ['This is a long exposure. Hold the shutter open and my light draws the way I came.'],
  },
  {
    id: 'structures',
    kicker: '01',
    label: 'Structures',
    title: 'Built to <em>carry weight.</em>',
    body: [
      'In 2011 I chose civil engineering. Computing was the other option.',
      'I became a structural engineer and designed buildings, churches too. I was good at it.',
    ],
  },
  {
    id: 'distance',
    kicker: '02',
    label: 'The distance',
    title: 'Then the lights <em>went low.</em>',
    body: [
      '2019 and 2020. What I did best and what I did all day drifted apart.',
      'I had a feeling I could do more.',
    ],
  },
  {
    id: 'click',
    kicker: '03',
    label: 'The click',
    title: '<em>I can make the machine</em> do this?',
    body: ['2020. My first line of Python failed. I added two parentheses, and it ran.'],
  },
  {
    id: 'liftoff',
    kicker: '04',
    label: 'Take-off',
    title: 'Then I <em>took off.</em>',
    body: ['Still 2020: an intro to computing course, a frontend bootcamp, my first job in tech.'],
  },
  {
    id: 'rebuild',
    kicker: '05',
    label: 'Five years in flight',
    title: 'One product, <em>rebuilt in flight.</em>',
    body: [
      'From 2021 to 2026, Agility Networks, then Rainforest: I rebuilt a frontend in production, with people using it.',
      'Initial download from 1.22 MB to 81 kB. Tests from 0 to 2,960. Four button systems became one.',
    ],
  },
  {
    id: 'dawn',
    kicker: '06',
    label: 'Now',
    title: 'Now I build <em>with AI.</em>',
    body: [
      'Full stack first, then AI engineer. Instead of refusing it, I embraced it.',
      'I am not afraid of the next reinvention.',
    ],
  },
  {
    id: 'photograph',
    kicker: '07',
    label: 'The photograph',
    title: 'The whole way, <em>one exposure.</em>',
    body: ['Want the short version? My work is one click away.'],
  },
];

/** The chapter list (the portrait is the cover, not a chapter). */
export const chapters: { id: StopId; title: string }[] = copy
  .filter((c) => c.id !== 'portrait')
  .map((c) => ({ id: c.id, title: c.label }));

/** The year on the film for each stop (null prints today's date). */
export const years: Record<StopId, string | null> = {
  portrait: null,
  structures: "'11",
  distance: "'19",
  click: "'20",
  liftoff: "'20",
  rebuild: "'21 '26",
  dawn: null,
  photograph: null,
};
