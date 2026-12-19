/**
 * The words of the trip (round 4: the story of the reinventions). Plain English, first person,
 * short, no dashes. Every line comes from something Elias said; the sources, and the alternative
 * versions he is choosing between, are in the round's COPY.md (outside the repository).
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
    title: 'I keep starting over. <em>On purpose.</em>',
    body: [
      'Civil engineer, then frontend, then a conductor of AI agents. Next: AI and security. Keep scrolling and my light draws the whole way.',
    ],
  },
  {
    id: 'circles',
    kicker: '01',
    label: 'In circles',
    title: '<em>Walking</em> in circles.',
    body: [
      'I was a structural engineer. I liked some of it. Some of it, not so much.',
      'Another engineering? Medicine? A public exam? A bank? Every road came back here.',
    ],
  },
  {
    id: 'click',
    kicker: '02',
    label: 'The click',
    title: '<em>That is when</em> I knew.',
    body: [
      'While I waited for the course to start, I took Gustavo Guanabara’s free Python course on YouTube, to learn programming logic. My first line failed. I added two parentheses. It ran.',
      'That course helped me fall in love with this work.',
    ],
  },
  {
    id: 'months',
    kicker: '03',
    label: 'Four months',
    title: 'My head was frying. <em>In a good way.</em>',
    body: [
      'Four months of nights and afternoons learning things I had never seen. I went the second mile and refined every design until it was right.',
      'Then the course director called with an offer.',
    ],
  },
  {
    id: 'pages',
    kicker: '04',
    label: 'A hundred pages',
    title: 'Over 100 pages of design. <em>One frontend dev.</em>',
    body: [
      'A four month contract on a new agritech platform, remote, for much less than I earned before. I barely knew React.',
      'I set it up from zero, linting and all, and shipped almost half the pages, pixel perfect.',
    ],
  },
  {
    id: 'inside',
    kicker: '05',
    label: 'Inside and out',
    title: 'Prettier <em>inside and out.</em>',
    body: [
      'Agility Networks, then Rainforest. Angular, which I had to learn and then stand out in. I became the only one on the team touching the frontend.',
      'Initial download from 1.22 MB to 81 kB. Tests from 0 to 2,960. Four button systems became one.',
    ],
  },
  {
    id: 'rigor',
    kicker: '06',
    label: 'Rigor',
    title: 'No test, <em>no merge.</em>',
    body: [
      'In 2024 I also joined a dental software company, on the frontend. Strict code standards, mandatory unit tests and a strict pull request process.',
      'The first codebase that held me to that.',
    ],
  },
  {
    id: 'conductor',
    kicker: '07',
    label: 'The conductor',
    title: 'I don’t write code anymore. <em>The old way died.</em>',
    body: [
      'I conduct an orchestra of AI agents. When two of them disagree, I decide case by case.',
    ],
  },
  {
    id: 'photograph',
    kicker: '08',
    label: 'The photograph',
    title: 'The whole way, <em>one exposure.</em>',
    body: ['Each color is a time I started over.'],
  },
  {
    id: 'next',
    kicker: '09',
    label: 'Next',
    title: 'Next: <em>AI and security.</em>',
    body: [
      'I am going to reinvent myself again. Want the short version first? My work is one click away.',
    ],
  },
];

/**
 * Version B of every stop (COPY.md, round 4), for Elias to read both in the preview: `?copy=b`
 * swaps the words in the page (core/app.ts). Same rules: trusted markup, only <em>.
 */
export const copyB: Record<StopId, { title: string; body: string[] }> = {
  portrait: {
    title: '<em>Every time I started over,</em> the light changed.',
    body: [
      'This is one long exposure, from engineering to AI, in a single picture. Hold the shutter open.',
    ],
  },
  circles: {
    title: 'Good at it. <em>Not sure it was mine.</em>',
    body: [
      'I designed structures, churches too. But I felt I was made for something that would use all of me. I just did not know where it was.',
    ],
  },
  click: {
    title: 'I can make the machine <em>do this?</em>',
    body: [
      'Waiting for the four month course, I found Gustavo Guanabara’s free Python course on YouTube. My first line was missing two parentheses. I added them, it ran, and I was hooked.',
    ],
  },
  months: {
    title: 'I thought four months would get me a job. <em>Ha.</em>',
    body: [
      'It was harder than that. So I studied harder. Then the course director called with an offer, and I quit the company I had worked at for over three years.',
    ],
  },
  pages: {
    title: '<em>I took it tooth and nail.</em>',
    body: [
      'No guarantees and a smaller paycheck. React, which I hardly knew, and over 100 Adobe XD pages waiting to become real screens. Almost half of them did, pixel perfect.',
    ],
  },
  inside: {
    title: 'One product, <em>rebuilt in flight.</em>',
    body: [
      'Junior at Agility Networks in March 2021, promoted in under a year when it became Rainforest. I rebuilt a frontend in production, with people using it, and made it more beautiful inside and out.',
      'Initial download from 1.22 MB to 81 kB. Tests from 0 to 2,960. Four button systems became one.',
    ],
  },
  rigor: {
    title: 'I adapted <em>again.</em>',
    body: [
      'A new team with rigid rules. For the first time, unit tests were enforced and every pull request had to earn its way in.',
    ],
  },
  conductor: {
    title: '<em>A conductor</em> of AI agents.',
    body: [
      'First the AI finished my lines. Then blocks, then files, then whole features. Today I don’t write the code. I direct the ones who do.',
    ],
  },
  photograph: {
    title: '<em>Every color</em> is a new start.',
    body: ['Engineering, a course, a contract, a rebuild, rigor, AI. One light, one picture.'],
  },
  next: {
    title: 'Not afraid of the <em>next one.</em>',
    body: ['Next I want to be an AI and security engineer. Here is the work so far.'],
  },
};

/** The chapter list (the portrait is the cover, not a chapter). */
export const chapters: { id: StopId; title: string }[] = copy
  .filter((c) => c.id !== 'portrait')
  .map((c) => ({ id: c.id, title: c.label }));

/** The year on the film for each stop (null prints today's date; '' prints nothing). */
export const years: Record<StopId, string | null> = {
  portrait: null,
  circles: "'11 '20",
  click: "'20",
  months: "'20",
  pages: "'20 '21",
  inside: "'21 '26",
  rigor: "'24",
  conductor: null,
  photograph: null,
  next: null,
};

/**
 * A stretch with a stamp of its own between the captions. The AI scale has no dates we know for
 * each tool, so the film shows a neutral stamp, steady, until he reaches the conductor.
 */
export const stretches: { from: [string, number]; to: 'rejoin'; stamp: string }[] = [
  { from: ['rigor', 0.3], to: 'rejoin', stamp: '·· ·· ··' },
];

/**
 * Captions for the moments that happen in flight, between stops. Each shows while the flight is
 * within `span` knots of `knot` + `offset`; `stamp` overrides the date on the film meanwhile.
 */
export interface Caption {
  knot: string;
  offset: number;
  span: number;
  text: string;
  stamp?: string;
}

export const captions: Caption[] = [
  // The post, in the cloud.
  { knot: 'roof', offset: 0.35, span: 0.55, text: '2020. Fewer hours. Less pay.', stamp: "'20" },
  { knot: 'cloud', offset: -0.3, span: 0.5, text: 'A long search for a new field.' },
  {
    knot: 'cloud',
    offset: 0.2,
    span: 0.45,
    text: 'Then a post: learn to code, pay only once you are working in tech.',
  },
  { knot: 'cloud', offset: 0.6, span: 0.35, text: 'I signed up. I took the test. I got in.' },
  // The Harvard course, a different one, also while he waited for the four months to start.
  {
    knot: 'burst',
    offset: 0.4,
    span: 0.6,
    text: 'Also while I waited: an online course from Harvard. I did every challenge.',
  },
  // The test, between the contract and the new job.
  {
    knot: 'pages',
    offset: 0.45,
    span: 0.5,
    text: 'The test: read an endpoint, show a table, in Laravel. I had never touched a backend.',
    stamp: "'21 02 28",
  },
  {
    knot: 'test',
    offset: -0.1,
    span: 0.5,
    text: 'So I dressed my table in the company’s colors. It was the most beautiful one.',
    stamp: "'21 02 28",
  },
  {
    knot: 'test',
    offset: 0.5,
    span: 0.62,
    text: 'Contract over on February 28. New job on March 1. Not one day without work.',
    stamp: "'21 03 01",
  },
  // The AI scale, one beat each.
  { knot: 'rigor', offset: 0.45, span: 0.22, text: 'Tabnine: whole lines.' },
  { knot: 'scale', offset: -0.25, span: 0.22, text: 'Copilot: whole blocks.' },
  { knot: 'scale', offset: 0.15, span: 0.22, text: 'Cursor: whole files.' },
  { knot: 'scale', offset: 0.55, span: 0.22, text: 'Claude Code: whole features.' },
];
