// The landing (/): the short version for people in a hurry, and the door to the journey, per
// language (src/i18n/locales.ts). Experience, projects and contact links come from work.ts.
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
  door: {
    title: 'That was the short version',
    text: 'The long one starts on a launch pad in Brazil.',
    cta: 'Begin the journey →',
    // The journey opens on the first frame, on Earth (src/scenes/start), then flies to Saturn.
    // The link moves on as one scroll gesture would (the same glide into the first frame);
    // the href is the way in without JS (in the page's language). Scrolling on past the door
    // gets there too.
    href: '/journey',
  },
};

export type LandingCopy = typeof en;

export const landing: Record<Locale, LandingCopy> = {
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
    door: {
      title: 'Essa foi a versão curta',
      text: 'A longa começa numa plataforma de lançamento no Brasil.',
      cta: 'Começar a jornada →',
      href: '/journey',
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
    door: {
      title: 'Esa fue la versión corta',
      text: 'La larga empieza en una plataforma de lanzamiento en Brasil.',
      cta: 'Empezar el viaje →',
      href: '/journey',
    },
  },
};
