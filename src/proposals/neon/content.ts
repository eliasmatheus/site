// Copy and structured content for the LOAD PATH proposal (/proposals/neon/).
// All public strings are in English without em dashes, obeying docs/conteudo-e-privacidade.md.

export interface ChapterMeta {
  id: string;
  index: string;
  elevation: string;
  label: string;
  years: string;
  anchor: number;
}

export const CHAPTERS: readonly ChapterMeta[] = [
  {
    id: 'datum',
    index: '01',
    elevation: '0.00 m',
    label: 'Datum',
    years: 'Now',
    anchor: 0.0,
  },
  {
    id: 'footing',
    index: '02',
    elevation: '-2.74 m',
    label: 'Load path',
    years: '2012 to 2020',
    anchor: 0.28,
  },
  {
    id: 'click',
    index: '03',
    elevation: '0.00 m',
    label: 'The click',
    years: '2019 to 2020',
    anchor: 0.56,
  },
  {
    id: 'retrofit',
    index: '04',
    elevation: '+6.40 m',
    label: 'Live retrofit',
    years: '2021 to 2026',
    anchor: 0.78,
  },
  {
    id: 'horizon',
    index: '05',
    elevation: '+14.0 m',
    label: 'Next floor',
    years: '2026+',
    anchor: 0.96,
  },
] as const;

export const COPY = {
  meta: {
    title: 'Elias Matheus | Load Path',
    description:
      'From load-bearing structures to load-bearing software. An interactive portfolio by Elias Matheus.',
  },
  opening: {
    datumTag: 'ELIAS MATHEUS',
    lensTag: '50mm  f/1.4  ISO 160',
    headline: 'From load-bearing structures to load-bearing software.',
    sub: 'Civil engineer turned software engineer. Same discipline, different material.',
    cue: 'Scroll down the plumb line',
  },
  footing: {
    chapter: '02 / Load path',
    years: '2012 to 2020',
    headline: 'Before code, I designed concrete to hold weight.',
    lead: 'In 2011, everything pointed to computers. I picked Civil Engineering anyway. On a real two-story church foundation, the plans changed mid-project and the central column load jumped from 320 to 480 kN.',
    prompt: 'Drag width and depth until the real SPT soil profile holds safely near minimum cost.',
    solvedNote:
      'Too small and it fails. Too big and nobody can afford it. Every system I build in software obeys the exact same math.',
  },
  click: {
    chapter: '03 / The click',
    years: '2019 to 2020',
    desertLine: 'By 2019, I was good at the work. I still felt I could build further.',
    codePrompt: "print('Olá, Mundo!')",
    codeOutput: 'Olá, Mundo!',
    revelation: 'Wait. I can make the machine do this?',
    sub: 'Everything from the 1997 Pentium came back online. One line of Python collapsed a ten-year detour into a launchpad.',
  },
  retrofit: {
    chapter: '04 / Live retrofit',
    years: '2021 to 2026  Rainforest',
    headline: 'Five years rebuilding a live floor with people inside.',
    lead: 'You cannot edit the choice made in 2011. You can rebuild what stands today. Drag the plane across five years of production refactoring.',
    closing:
      'Then I left 26 documents and 12 rule files so the next engineer, human or agent, could build straight on top.',
  },
  horizon: {
    chapter: '05 / Next floor',
    years: '2026 and beyond',
    headline: 'I left a codebase ready for agents. Now I build them.',
    sub: 'Looking for ambitious teams, hard problems, and software built to carry real weight.',
    ctaWork: 'Inspect work & metrics',
    ctaTop: 'Return to datum',
  },
} as const;

export interface AuditedMetric {
  label: string;
  before: string;
  after: string;
  detail: string;
}

// Audited August 2026 Rainforest metrics (docs/conteudo-e-privacidade.md).
export const RAINFOREST_METRICS: readonly AuditedMetric[] = [
  {
    label: 'Initial bundle',
    before: '1.22 MB',
    after: '81 kB',
    detail: '93% smaller transfer size (2025 to 2026)',
  },
  {
    label: 'Automated tests',
    before: '0',
    after: '2,960',
    detail: '66.4% line coverage, full suite under a minute',
  },
  {
    label: 'UI architecture',
    before: '4 systems',
    after: '1 system',
    detail: '74 down to 49 production deps while code grew',
  },
  {
    label: 'Framework & types',
    before: 'v8 / 46',
    after: 'v22 / 939',
    detail: 'Continuous major upgrades, 190 components on new data layer',
  },
  {
    label: 'Git linearity',
    before: '4,627 merges',
    after: '0 merges',
    detail: 'Three straight months linear, 4,686 commits (68% of human total)',
  },
  {
    label: 'Agent readiness',
    before: 'Tribal knowledge',
    after: '26 docs',
    detail: '12 scoped rule files and 3 languages (2,588 strings)',
  },
] as const;

export const WORK_DRAWER = {
  role: 'Software Engineer',
  headline: 'From load-bearing structures to load-bearing software.',
  bio: 'Civil engineer turned frontend, full stack, and AI engineer. Five years owning a production security platform frontend from legacy rescue to agent-ready architecture, plus payments and internet banking systems.',
  projects: [
    {
      tag: '01 / Production legacy retrofit',
      title: 'Rainforest Frontend (2021 to 2026)',
      summary:
        'Sole frontend owner across five years: 1.22 MB to 81 kB initial bundle (-93%), 0 to 2,960 tests under a minute, 4 UI systems unified into 1, Angular v8 to v22 without freezing delivery.',
      status: 'Audited metrics',
    },
    {
      tag: '02 / Case study / RAG',
      title: 'Ask Elias',
      summary:
        'A retrieval assistant over my writing and engineering record, with cited sources and public evals.',
      status: 'In progress',
    },
    {
      tag: '03 / Case study / Agents',
      title: 'Reconciliation Agent',
      summary:
        'Matches payments against statements, flags mismatches, and asks a human before acting.',
      status: 'In progress',
    },
    {
      tag: '04 / Open source / MCP',
      title: 'Open Finance MCP',
      summary: 'An open-source MCP server for Brazilian public financial data, published on npm.',
      status: 'In progress',
    },
  ],
  experience: [
    {
      period: '2026',
      org: 'Dental Intelligence',
      note: 'Software Engineer II on the payments team. Angular, NgRx Signal Store, Laravel.',
    },
    {
      period: '2024',
      org: 'FullStack Labs',
      note: 'Allocated at Dental Intelligence. Shipped a contract-driven payment integration on schedule.',
    },
    {
      period: '2024',
      org: 'Ewally',
      note: 'Internet banking built from inception with Next.js 14 and TanStack Query.',
    },
    {
      period: '2021 to 2026',
      org: 'Rainforest (begun at Agility Networks)',
      note: 'Owned the flagship frontend for five years. Angular v8 to v22, 2,960 tests, 93% smaller initial bundle, 3 languages.',
    },
    {
      period: '2020',
      org: 'Cocreare',
      note: 'Sole frontend developer on a new agritech platform built from scratch.',
    },
  ],
  email: 'eliasmatheus@hotmail.com',
  links: [
    { label: 'LinkedIn', href: 'https://www.linkedin.com/in/eliasmatheus/' },
    { label: 'GitHub', href: 'https://github.com/eliasmatheus' },
  ],
} as const;
