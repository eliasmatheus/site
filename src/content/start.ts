// Start: the first frame of the journey (src/scenes/start), and the scroll cues its controller
// adds once the visitor is on it.
import type { Locale } from '../i18n/locales';

const en = {
  name: 'Elias Matheus',
  role: 'Software engineer · Brazil',
  cta: 'Start the journey',
  cue: { wheel: 'Scroll to continue', touch: 'Swipe up to continue' },
  credit: { traveller: 'Traveller:', by: 'by', modified: 'modified.' },
};

export const start: Record<Locale, typeof en> = {
  en,
  pt: {
    name: 'Elias Matheus',
    role: 'Software engineer · Brasil',
    cta: 'Começar a jornada',
    cue: { wheel: 'Role para continuar', touch: 'Deslize para cima para continuar' },
    credit: { traveller: 'Viajante:', by: 'de', modified: 'modificado.' },
  },
  es: {
    name: 'Elias Matheus',
    role: 'Software engineer · Brasil',
    cta: 'Empezar el viaje',
    cue: { wheel: 'Desplázate para continuar', touch: 'Desliza hacia arriba para continuar' },
    credit: { traveller: 'Viajero:', by: 'de', modified: 'modificado.' },
  },
};
