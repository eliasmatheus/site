// The fall: inside the black hole, the past is a place. A homage in style to the film's
// lattice of time (original beams only: no astronaut, bookshelf, room or anything from it).
import type { Locale } from '../i18n/locales';

const en = {
  label:
    'Inside a vast lattice of long, streaked beams. Through gaps between them, glowing windows show moments from the past.',
  title: 'Here, the past is a place you can visit.',
  glimpse: 'Through a gap',
  // Seen through gaps on the way down, newest first.
  moments: [
    { label: '2020 · print(‘Olá, Mundo!’)' },
    { label: '2019 to 2020 · The desert' },
    { label: '2012 to 2020 · Structures' },
    { label: '2011 · The choice' },
  ],
  first: 'Late 90s · The first computer',
  // Through the last gap the page becomes an old computer with a save file on it.
  retro: {
    loading: 'LOADING...',
    save: 'SAVE FILE · LATE 90S',
    menu: ['CONTINUE', 'NEW GAME'],
    hint: 'Keep scrolling to continue',
  },
  // The scroll cue at F and G (made by the controller: none of it rides the landing).
  cue: 'Scroll',
  noWebgl: 'This browser cannot draw the lattice. The story goes on below.',
};

export const theFall: Record<Locale, typeof en> = {
  en,
  pt: {
    label:
      'Dentro de uma enorme treliça de vigas longas e riscadas de luz. Pelas frestas, janelas acesas mostram momentos do passado.',
    title: 'Aqui, o passado é um lugar que dá para visitar.',
    glimpse: 'Por uma fresta',
    moments: [
      { label: '2020 · print(‘Olá, Mundo!’)' },
      { label: '2019 a 2020 · O deserto' },
      { label: '2012 a 2020 · Estruturas' },
      { label: '2011 · A escolha' },
    ],
    first: 'Fim dos anos 90 · O primeiro computador',
    retro: {
      loading: 'CARREGANDO...',
      save: 'JOGO SALVO · FIM DOS ANOS 90',
      menu: ['CONTINUAR', 'NOVO JOGO'],
      hint: 'Continue rolando para seguir',
    },
    cue: 'Role',
    noWebgl: 'Este navegador não consegue desenhar a treliça. A história continua abaixo.',
  },
  es: {
    label:
      'Dentro de un enorme entramado de vigas largas, rayadas de luz. Por los huecos, ventanas encendidas muestran momentos del pasado.',
    title: 'Aquí, el pasado es un lugar que puedes visitar.',
    glimpse: 'Por un hueco',
    moments: [
      { label: '2020 · print(‘Olá, Mundo!’)' },
      { label: '2019 a 2020 · El desierto' },
      { label: '2012 a 2020 · Estructuras' },
      { label: '2011 · La elección' },
    ],
    first: 'Finales de los 90 · La primera computadora',
    retro: {
      loading: 'CARGANDO...',
      save: 'PARTIDA GUARDADA · FINALES DE LOS 90',
      menu: ['CONTINUAR', 'NUEVA PARTIDA'],
      hint: 'Sigue bajando para continuar',
    },
    cue: 'Desliza',
    noWebgl: 'Este navegador no puede dibujar el entramado. La historia sigue más abajo.',
  },
};
