/**
 * The words of the Long Exposure prototype. Plain English, first person, short. One word or
 * phrase per title is set in the italic serif: the other side of the brain.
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
    id: 'opening',
    kicker: 'Elias Matheus',
    label: 'Software engineer',
    title: 'Every reinvention starts <em>in the dark.</em>',
    body: ['This is a long exposure. Keep the shutter open and my light draws the way I came.'],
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
    id: 'blackout',
    kicker: '02',
    label: 'Blackout',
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
    body: ['2020. My first line of Python failed. I fixed the parentheses, and it ran.'],
  },
  {
    id: 'colour',
    kicker: '04',
    label: 'Colour',
    title: 'And then, <em>colour.</em>',
    body: [
      'Still 2020: an intro to computing, a frontend bootcamp, my first job in tech.',
      'Next: five years rebuilding one product. That part of the trip is in the full build.',
    ],
  },
];

/** The chapter list: the stops of the prototype, then the ones of the full journey. */
export const chapters: { id: StopId | null; title: string }[] = [
  { id: 'structures', title: 'Structures' },
  { id: 'blackout', title: 'Blackout' },
  { id: 'click', title: 'The click' },
  { id: 'colour', title: 'Colour' },
  { id: null, title: 'The rebuild' },
  { id: null, title: 'Inside' },
  { id: null, title: 'Dawn' },
  { id: null, title: 'The photograph' },
];

/** The year printed on the film for each stop (the opening prints today's date). */
export const years: Record<StopId, string | null> = {
  opening: null,
  structures: "'11",
  blackout: "'19",
  click: "'20",
  colour: "'20",
};
