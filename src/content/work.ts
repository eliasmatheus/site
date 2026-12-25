// The work record shown on the landing (/): fast and scannable, no journey. Positioning, three projects, experience,
// contact, per language (src/i18n/locales.ts). Experience and projects come from the v1 prototype
// (Journey.dc.html); companies, products and stacks keep their names in every language.
import type { Locale } from '../i18n/locales';

export interface Project {
  tag: string;
  title: string;
  description: string;
  /** null while the project is being built: the page shows a status instead of numbers. */
  metrics: string | null;
  status: string;
}

export interface Job {
  year: string;
  org: string;
  note: string;
}

export interface ContactLink {
  label: string;
  /** null until Elias provides it; the page hides links without an href. */
  href: string | null;
}

const en = {
  title: 'Work',
  back: '← The journey',
  positioning: {
    kicker: 'ELIAS MATHEUS · SOFTWARE ENGINEER',
    headline: 'From load-bearing structures to load-bearing software.',
    text: 'Civil engineer turned software engineer. I am looking for ambitious teams, new problems and work that reaches a lot of people.',
  },
  projects: {
    title: 'Selected projects',
    items: [
      {
        tag: '01 · CASE STUDY · RAG',
        title: 'Ask Elias',
        description:
          'A RAG assistant over my writing and résumé, with cited sources and public evals. It is also this site.',
        metrics: null,
        status: 'In progress',
      },
      {
        tag: '02 · CASE STUDY · AGENTS',
        title: 'Reconciliation agent',
        description:
          'Matches payments against statements, flags mismatches and asks a human before acting.',
        metrics: null,
        status: 'In progress',
      },
      {
        tag: '03 · OPEN SOURCE · MCP',
        title: 'Open Finance MCP',
        description:
          'An open-source MCP server for Brazilian public financial data, published on npm.',
        metrics: null,
        status: 'In progress',
      },
    ] satisfies Project[],
  },
  experience: {
    title: 'Experience',
    items: [
      {
        year: '2026',
        org: 'Dental Intelligence',
        note: 'Software Engineer II on the payments team. Angular, NgRx Signal Store, Laravel.',
      },
      {
        year: '2024',
        org: 'FullStack Labs',
        note: 'Allocated at Dental Intelligence. Shipped a contract-driven payment platform integration on schedule.',
      },
      {
        year: '2024',
        org: 'Ewally',
        note: 'Internet banking from inception with Next.js 14 and TanStack Query.',
      },
      {
        year: '2022',
        org: 'Rainforest',
        note: 'Revived a legacy Angular codebase, led the UI overhaul and i18n in three languages.',
      },
      {
        year: '2021',
        org: 'Agility Networks',
        note: 'Led the UI and performance overhaul of the flagship platform. Promoted in under a year.',
      },
      {
        year: '2020',
        org: 'Cocreare',
        note: 'Sole frontend developer on a new agritech platform built from scratch.',
      },
    ] satisfies Job[],
  },
  contact: {
    title: 'Contact',
    text: 'Building something new? I would like to hear about it.',
    links: {
      email: { label: 'Email', href: 'mailto:eliasmatheus@hotmail.com' },
      linkedin: { label: 'LinkedIn', href: 'https://www.linkedin.com/in/eliasmatheus/' },
      github: { label: 'GitHub', href: 'https://github.com/eliasmatheus' },
      // Hidden for now: the résumé PDF will be generated from the site later (docs/plano.md).
      resume: { label: 'Résumé (PDF)', href: null },
    } satisfies Record<string, ContactLink>,
  },
};

export type WorkCopy = typeof en;

const links = en.contact.links;

export const work: Record<Locale, WorkCopy> = {
  en,
  pt: {
    title: 'Trabalhos',
    back: '← A jornada',
    positioning: {
      kicker: 'ELIAS MATHEUS · SOFTWARE ENGINEER',
      headline: 'Das estruturas que aguentam peso ao software que aguenta o tranco.',
      text: 'Engenheiro civil que virou software engineer. Procuro times ambiciosos, problemas novos e um trabalho que chegue a muita gente.',
    },
    projects: {
      title: 'Projetos selecionados',
      items: [
        {
          tag: '01 · ESTUDO DE CASO · RAG',
          title: 'Ask Elias',
          description:
            'Um assistente RAG sobre os meus textos e o meu currículo, com fontes citadas e evals públicos. Ele também é este site.',
          metrics: null,
          status: 'Em andamento',
        },
        {
          tag: '02 · ESTUDO DE CASO · AGENTES',
          title: 'Agente de conciliação',
          description:
            'Cruza pagamentos com extratos, aponta o que não bate e pergunta a uma pessoa antes de agir.',
          metrics: null,
          status: 'Em andamento',
        },
        {
          tag: '03 · OPEN SOURCE · MCP',
          title: 'Open Finance MCP',
          description:
            'Um servidor MCP open source para dados financeiros públicos do Brasil, publicado no npm.',
          metrics: null,
          status: 'Em andamento',
        },
      ],
    },
    experience: {
      title: 'Experiência',
      items: [
        {
          year: '2026',
          org: 'Dental Intelligence',
          note: 'Software Engineer II no time de pagamentos. Angular, NgRx Signal Store, Laravel.',
        },
        {
          year: '2024',
          org: 'FullStack Labs',
          note: 'Alocado na Dental Intelligence. Entreguei no prazo a integração com uma plataforma de pagamentos guiada por contrato.',
        },
        {
          year: '2024',
          org: 'Ewally',
          note: 'Internet banking desde o início, com Next.js 14 e TanStack Query.',
        },
        {
          year: '2022',
          org: 'Rainforest',
          note: 'Dei vida nova a uma base de código Angular legada, liderei a reformulação da interface e o i18n em três idiomas.',
        },
        {
          year: '2021',
          org: 'Agility Networks',
          note: 'Liderei a reformulação de interface e performance da plataforma principal. Promovido em menos de um ano.',
        },
        {
          year: '2020',
          org: 'Cocreare',
          note: 'Único dev frontend de uma plataforma nova de agritech, feita do zero.',
        },
      ],
    },
    contact: {
      title: 'Contato',
      text: 'Construindo algo novo? Eu gostaria de saber.',
      links: {
        email: { ...links.email, label: 'E-mail' },
        linkedin: links.linkedin,
        github: links.github,
        resume: { ...links.resume, label: 'Currículo (PDF)' },
      },
    },
  },
  es: {
    title: 'Trabajos',
    back: '← El viaje',
    positioning: {
      kicker: 'ELIAS MATHEUS · SOFTWARE ENGINEER',
      headline: 'De estructuras que soportan carga a software que soporta carga.',
      text: 'Ingeniero civil convertido en software engineer. Busco equipos ambiciosos, problemas nuevos y un trabajo que llegue a mucha gente.',
    },
    projects: {
      title: 'Proyectos seleccionados',
      items: [
        {
          tag: '01 · CASO DE ESTUDIO · RAG',
          title: 'Ask Elias',
          description:
            'Un asistente RAG sobre mis textos y mi currículum, con fuentes citadas y evals públicas. También es este sitio.',
          metrics: null,
          status: 'En curso',
        },
        {
          tag: '02 · CASO DE ESTUDIO · AGENTES',
          title: 'Agente de conciliación',
          description:
            'Cruza pagos con extractos bancarios, marca lo que no cuadra y le pregunta a una persona antes de actuar.',
          metrics: null,
          status: 'En curso',
        },
        {
          tag: '03 · CÓDIGO ABIERTO · MCP',
          title: 'Open Finance MCP',
          description:
            'Un servidor MCP de código abierto para datos financieros públicos de Brasil, publicado en npm.',
          metrics: null,
          status: 'En curso',
        },
      ],
    },
    experience: {
      title: 'Experiencia',
      items: [
        {
          year: '2026',
          org: 'Dental Intelligence',
          note: 'Software Engineer II en el equipo de pagos. Angular, NgRx Signal Store, Laravel.',
        },
        {
          year: '2024',
          org: 'FullStack Labs',
          note: 'Asignado a Dental Intelligence. Entregué a tiempo la integración con una plataforma de pagos guiada por contratos.',
        },
        {
          year: '2024',
          org: 'Ewally',
          note: 'Banca en línea desde el inicio, con Next.js 14 y TanStack Query.',
        },
        {
          year: '2022',
          org: 'Rainforest',
          note: 'Le di nueva vida a una base de código Angular heredada, lideré el rediseño de la interfaz y la i18n en tres idiomas.',
        },
        {
          year: '2021',
          org: 'Agility Networks',
          note: 'Lideré la renovación de interfaz y rendimiento de la plataforma principal. Ascendido en menos de un año.',
        },
        {
          year: '2020',
          org: 'Cocreare',
          note: 'Único desarrollador frontend de una plataforma agritech nueva, hecha desde cero.',
        },
      ],
    },
    contact: {
      title: 'Contacto',
      text: '¿Construyes algo nuevo? Me gustaría saberlo.',
      links: {
        email: { ...links.email, label: 'Correo' },
        linkedin: links.linkedin,
        github: links.github,
        resume: { ...links.resume, label: 'Currículum (PDF)' },
      },
    },
  },
};
