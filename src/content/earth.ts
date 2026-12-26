// Earth departure: the ring ship leaving a close orbit, the coast it launched from below.
import type { Locale } from '../i18n/locales';

const en = {
  label:
    'The Earth drawn live from a close orbit, South America and the coast of Brazil below, and a small ring ship heading out into the dark.',
  credit: 'Earth: NASA Blue Marble',
  beats: [
    { kicker: 'Low orbit · Brazil below', title: 'Leaving home.' },
    { kicker: 'Keep scrolling', title: 'It gets small fast.' },
  ],
};

export const earth: Record<Locale, typeof en> = {
  en,
  pt: {
    label:
      'A Terra desenhada ao vivo de uma órbita baixa, com a América do Sul e o litoral do Brasil lá embaixo, e uma pequena nave em anel partindo para o escuro.',
    credit: 'Terra: NASA Blue Marble',
    beats: [
      { kicker: 'Órbita baixa · Brasil lá embaixo', title: 'Saindo de casa.' },
      { kicker: 'Continue rolando', title: 'Ela encolhe rápido.' },
    ],
  },
  es: {
    label:
      'La Tierra dibujada en vivo desde una órbita baja, con América del Sur y la costa de Brasil abajo, y una pequeña nave en anillo que sale hacia la oscuridad.',
    credit: 'Tierra: NASA Blue Marble',
    beats: [
      { kicker: 'Órbita baja · Brasil abajo', title: 'Saliendo de casa.' },
      { kicker: 'Sigue bajando', title: 'Se hace pequeña muy rápido.' },
    ],
  },
};
