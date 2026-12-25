// The work page (/work/): who he is, for people in a hurry, per language (src/i18n/locales.ts).
// Experience, projects and contact links come from work.ts. It was the landing until the trip
// became the home.
import type { Locale } from '../i18n/locales';

const en = {
  title: 'Elias Matheus · Software engineer',
  description:
    'Elias Matheus, software engineer in Brazil. Civil engineer turned software engineer: payments, internet banking and agritech, now across the stack.',
  eyebrow: 'Software engineer · Brazil',
  /** The label of the in-page navigation, for screen readers. */
  navLabel: 'On this page',
  nav: [
    { id: 'about', label: 'About' },
    { id: 'experience', label: 'Experience' },
    { id: 'projects', label: 'Projects' },
  ],
  about: {
    title: 'About',
    // Draft from the prototype, trimmed to facts already on the site. Elias reviews it before launch.
    paragraphs: [
      'Before software, I designed structures. Footings, beams, columns, a few churches, all sized against real soil data from boreholes.',
      'In 2020 I wrote my first lines of code and could not stop. Since then I have built payment platforms, internet banking and agritech products. Mostly on the frontend, now across the stack.',
      'The method did not change. Care with the details, safety first, and a plan the next person can understand.',
    ],
  },
};

export type ProfileCopy = typeof en;

export const profile: Record<Locale, ProfileCopy> = {
  en,
  pt: {
    title: 'Elias Matheus · Software engineer',
    description:
      'Elias Matheus, software engineer no Brasil. Engenheiro civil que virou software engineer: pagamentos, internet banking e agritech, hoje em toda a stack.',
    eyebrow: 'Software engineer · Brasil',
    navLabel: 'Nesta página',
    nav: [
      { id: 'about', label: 'Sobre' },
      { id: 'experience', label: 'Experiência' },
      { id: 'projects', label: 'Projetos' },
    ],
    about: {
      title: 'Sobre',
      paragraphs: [
        'Antes do software, eu projetava estruturas. Sapatas, vigas, pilares, algumas igrejas, tudo dimensionado com dados reais de sondagem do solo.',
        'Em 2020 escrevi minhas primeiras linhas de código e não parei mais. Desde então construí plataformas de pagamento, internet banking e produtos de agritech. Mais no frontend, hoje em toda a stack.',
        'O método não mudou. Cuidado com os detalhes, segurança em primeiro lugar e um plano que a próxima pessoa consiga entender.',
      ],
    },
  },
  es: {
    title: 'Elias Matheus · Software engineer',
    description:
      'Elias Matheus, software engineer en Brasil. Ingeniero civil convertido en software engineer: pagos, banca en línea y agritech, hoy en todo el stack.',
    eyebrow: 'Software engineer · Brasil',
    navLabel: 'En esta página',
    nav: [
      { id: 'about', label: 'Sobre mí' },
      { id: 'experience', label: 'Experiencia' },
      { id: 'projects', label: 'Proyectos' },
    ],
    about: {
      title: 'Sobre mí',
      paragraphs: [
        'Antes del software, diseñaba estructuras. Zapatas, vigas, columnas, algunas iglesias, todo dimensionado con datos reales del suelo, sacados de sondeos.',
        'En 2020 escribí mis primeras líneas de código y ya no pude parar. Desde entonces construí plataformas de pago, banca en línea y productos agritech. Sobre todo en el frontend, hoy en todo el stack.',
        'El método no cambió. Cuidado en los detalles, la seguridad primero y un plan que la próxima persona pueda entender.',
      ],
    },
  },
};
