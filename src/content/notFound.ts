// The 404: one page for every language (Vercel serves a single 404.html), each block shown in the
// language of the address, the switch's choice or the browser's (src/pages/404.astro).
import type { Locale } from '../i18n/locales';

export const notFound: Record<
  Locale,
  { title: string; kicker: string; heading: string; text: string; home: string; work: string }
> = {
  en: {
    title: 'Not found · Elias Matheus',
    kicker: '404 · Off the map',
    heading: 'Nothing out here.',
    text: 'This page does not exist, or it moved.',
    home: 'Back to the start →',
    work: 'See the work',
  },
  pt: {
    title: 'Página não encontrada · Elias Matheus',
    kicker: '404 · Fora do mapa',
    heading: 'Não tem nada aqui.',
    text: 'Esta página não existe, ou mudou de lugar.',
    home: 'Voltar ao início →',
    work: 'Ver os trabalhos',
  },
  es: {
    title: 'Página no encontrada · Elias Matheus',
    kicker: '404 · Fuera del mapa',
    heading: 'Aquí no hay nada.',
    text: 'Esta página no existe, o cambió de lugar.',
    home: 'Volver al inicio →',
    work: 'Ver los trabajos',
  },
};
