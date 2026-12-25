// Horizon: the journey opens at a ringed planet and a wormhole, then a black hole. A homage in style to the film about the
// wormhole and the farm: no names, ships, score or images from it.
import type { Locale } from '../i18n/locales';

interface Beat {
  kicker?: string;
  title: string;
  text?: string;
}

const en = {
  label:
    'Space, drawn live: a ringed planet against the light, a wormhole with another galaxy inside it, then a black hole with a bright disk of gas.',
  hint: 'Scroll',
  beats: [
    {
      kicker: 'Far from home · keep scrolling',
      title: 'The long version starts far from here.',
    },
    {
      kicker: 'Elias Matheus · Software engineer',
      title: 'Meet Elias.',
      text: 'Engineer turned software engineer. I like to see how things work, from a footing in the soil to a black hole.',
    },
    // The passage (src/scenes/passage): only these words, on its clock.
    { title: 'Every story has a point of no return.' },
  ] as Beat[],
  noWebgl: 'This browser cannot draw this part of space. The story goes on below.',
};

export const horizon: Record<Locale, typeof en> = {
  en,
  pt: {
    label:
      'O espaço, desenhado ao vivo: um planeta com anéis contra a luz, um buraco de minhoca com outra galáxia dentro e, depois, um buraco negro com um disco de gás brilhante.',
    hint: 'Role',
    beats: [
      {
        kicker: 'Longe de casa · continue rolando',
        title: 'A versão longa começa longe daqui.',
      },
      {
        kicker: 'Elias Matheus · Software engineer',
        title: 'Conheça o Elias.',
        text: 'Engenheiro que virou software engineer. Gosto de ver como as coisas funcionam, de uma sapata no solo a um buraco negro.',
      },
      { title: 'Toda história tem um ponto sem volta.' },
    ],
    noWebgl:
      'Este navegador não consegue desenhar esta parte do espaço. A história continua abaixo.',
  },
  es: {
    label:
      'El espacio, dibujado en vivo: un planeta con anillos a contraluz, un agujero de gusano con otra galaxia dentro y, después, un agujero negro con un disco de gas brillante.',
    hint: 'Desliza',
    beats: [
      {
        kicker: 'Lejos de casa · sigue bajando',
        title: 'La versión larga empieza lejos de aquí.',
      },
      {
        kicker: 'Elias Matheus · Software engineer',
        title: 'Conoce a Elias.',
        text: 'Ingeniero convertido en software engineer. Me gusta ver cómo funcionan las cosas, desde una zapata en el suelo hasta un agujero negro.',
      },
      { title: 'Toda historia tiene un punto sin retorno.' },
    ],
    noWebgl: 'Este navegador no puede dibujar esta parte del espacio. La historia sigue más abajo.',
  },
};
