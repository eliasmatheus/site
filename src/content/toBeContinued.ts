// Scene 07 · To be continued (s-end). Provisional end of the journey.
// The highlighted action is the header's "Work →" (site.header), per docs/cenas/07.
import type { Locale } from '../i18n/locales';

const en = {
  kicker: 'TO BE CONTINUED',
  title: 'Next stop: the first job.',
  text: 'This journey is being built one scene at a time.',
};

export const toBeContinued: Record<Locale, typeof en> = {
  en,
  pt: {
    kicker: 'CONTINUA',
    title: 'Próxima parada: o primeiro emprego.',
    text: 'Esta jornada está sendo construída uma cena de cada vez.',
  },
  es: {
    kicker: 'CONTINUARÁ',
    title: 'Próxima parada: el primer trabajo.',
    text: 'Este viaje se está construyendo una escena a la vez.',
  },
};
