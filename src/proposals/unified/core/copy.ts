/**
 * The words of the trip (round 7, the final script), in English, Brazilian Portuguese and Spanish
 * side by side (src/i18n/locales.ts). English is the source: plain, first person, short, no dashes.
 * Every line comes from something Elias said; the sources, and his answers to the lines that
 * needed a yes, are in the round's COPY.md and RESPOSTAS.md (outside the repository). The other two
 * are written as a native speaker would say them, not word for word; where they leave the literal
 * line, the reason is in the i18n round's TRADUCOES.md (outside the repository).
 *
 * Owner: Opus (the script).
 */
import type { Locale } from '../../../i18n/locales';
import type { StopId } from './journey';

/** One line in every language. */
export type Words = Record<Locale, string>;

export interface StopCopy {
  id: StopId;
  kicker: Words;
  label: Words;
  /** The name in the chapter list, when it is not the kicker's label. */
  chapter?: Words;
  /** Trusted markup: only <em>. */
  title: Words;
  body: Words[];
  /** The stop's quest, if it has one: how to play it, in one line. */
  quest?: Words;
}

/** The same in every language: his name, the numbers. */
const same = (w: string): Words => ({ en: w, pt: w, es: w });

export const copy: StopCopy[] = [
  {
    id: 'portrait',
    kicker: same('Elias Matheus'),
    label: same('Software engineer'),
    title: {
      en: 'Let’s turn big ideas <em>into things that stand.</em>',
      pt: 'Vamos tirar grandes ideias do papel <em>e colocar de pé.</em>',
      es: 'Saquemos grandes ideas del papel <em>y pongámoslas en pie.</em>',
    },
    body: [
      {
        en: 'I build products end to end, conducting an orchestra of AI agents.',
        pt: 'Construo produtos de ponta a ponta, regendo uma orquestra de agentes de IA.',
        es: 'Construyo productos de principio a fin, dirigiendo una orquesta de agentes de IA.',
      },
      {
        en: 'Scroll, and I will take you back.',
        pt: 'Role a tela, e eu te levo de volta.',
        es: 'Desliza, y te llevo de vuelta.',
      },
    ],
  },
  {
    id: 'stands',
    kicker: same('01'),
    label: { en: 'What stands', pt: 'O que fica de pé', es: 'Lo que queda en pie' },
    title: {
      en: 'I made things <em>stand.</em>',
      pt: 'Eu fazia as coisas <em>ficarem de pé.</em>',
      es: 'Yo hacía que las cosas <em>quedaran en pie.</em>',
    },
    body: [
      {
        en: 'I loved solving their problems, and I admired engineering.',
        pt: 'Eu amava resolver os problemas delas, e admirava a engenharia.',
        es: 'Me encantaba resolver sus problemas, y admiraba la ingeniería.',
      },
    ],
  },
  {
    id: 'doors',
    kicker: same('02'),
    label: { en: 'Doors', pt: 'Portas', es: 'Puertas' },
    title: {
      en: 'I looked <em>everywhere.</em>',
      pt: 'Procurei <em>em todo lugar.</em>',
      es: 'Busqué <em>por todas partes.</em>',
    },
    body: [
      {
        en: 'Every door looked like the answer from far away.',
        pt: 'De longe, toda porta parecia a resposta.',
        es: 'De lejos, cada puerta parecía la respuesta.',
      },
    ],
  },
  {
    id: 'ran',
    kicker: same('03'),
    label: { en: 'It ran', pt: 'Rodou', es: 'Funcionó' },
    title: { en: '<em>It ran.</em>', pt: '<em>Rodou.</em>', es: '<em>Funcionó.</em>' },
    body: [
      {
        en: 'My first line of code failed. Two parentheses fixed it. That is when I knew.',
        pt: 'Minha primeira linha de código deu erro. Dois parênteses resolveram. Foi aí que eu soube.',
        es: 'Mi primera línea de código falló. Dos paréntesis la arreglaron. Ahí lo supe.',
      },
    ],
  },
  {
    id: 'net',
    kicker: same('04'),
    label: { en: 'No net', pt: 'Sem rede', es: 'Sin red' },
    title: {
      en: 'I quit a steady job <em>for four months of work.</em>',
      pt: 'Larguei um emprego estável <em>por quatro meses de trabalho.</em>',
      es: 'Dejé un empleo estable <em>por cuatro meses de trabajo.</em>',
    },
    body: [
      {
        en: 'Less pay. Over 100 screens to build. One frontend dev, and it was me.',
        pt: 'Salário menor. Mais de 100 telas para construir. Um dev frontend só, e era eu.',
        es: 'Menos sueldo. Más de 100 pantallas por construir. Un solo dev frontend, y era yo.',
      },
    ],
  },
  {
    id: 'inside',
    kicker: same('05'),
    label: same('Rainforest'),
    chapter: { en: 'Inside and out', pt: 'Por dentro e por fora', es: 'Por dentro y por fuera' },
    title: {
      en: 'Prettier <em>inside and out.</em>',
      pt: 'Mais bonito <em>por dentro e por fora.</em>',
      es: 'Más bonito <em>por dentro y por fuera.</em>',
    },
    body: [
      {
        en: 'I rebuilt a product while people were using it. I still check what holds it up.',
        pt: 'Reconstruí um produto com gente usando. Até hoje confiro o que o mantém de pé.',
        es: 'Reconstruí un producto mientras la gente lo usaba. Todavía reviso qué lo mantiene en pie.',
      },
    ],
    quest: {
      en: 'Press G, or tap Inside / Outside, to see what holds it up.',
      pt: 'Aperte G, ou toque em Por dentro / Por fora, para ver o que o mantém de pé.',
      es: 'Presiona G, o toca Por dentro / Por fuera, para ver qué lo mantiene en pie.',
    },
  },
  {
    id: 'time',
    kicker: same('06'),
    label: { en: 'In time', pt: 'No compasso', es: 'Al compás' },
    title: {
      en: 'I do not write code anymore. <em>I conduct it.</em>',
      pt: 'Não escrevo mais código. <em>Eu rejo.</em>',
      es: 'Ya no escribo código. <em>Lo dirijo.</em>',
    },
    body: [
      {
        en: 'An orchestra of AI agents, and I keep it in time.',
        pt: 'Uma orquestra de agentes de IA, e eu mantenho o compasso.',
        es: 'Una orquesta de agentes de IA, y yo llevo el compás.',
      },
    ],
  },
  {
    id: 'next',
    kicker: same('07'),
    label: { en: 'Next', pt: 'A seguir', es: 'Lo próximo' },
    title: {
      en: 'Next: <em>AI and security.</em>',
      pt: 'A seguir: <em>IA e segurança.</em>',
      es: 'Lo próximo: <em>IA y seguridad.</em>',
    },
    body: [
      {
        en: 'Another door. This time I know what to do with one.',
        pt: 'Outra porta. Desta vez eu sei o que fazer com ela.',
        es: 'Otra puerta. Esta vez sé qué hacer con ella.',
      },
    ],
  },
];

/** The chapter list (the portrait is the cover, not a chapter). */
export const chapters: { id: StopId; title: Words }[] = copy
  .filter((c) => c.id !== 'portrait')
  .map((c) => ({ id: c.id, title: c.chapter ?? c.label }));

/**
 * The interface of the trip (src/views/Unified.astro): every element marked `data-t` takes its
 * words from here, at build time and again when the language changes in flight (core/boot.ts).
 */
export const ui = {
  title: {
    en: 'Elias Matheus · Long Exposure',
    pt: 'Elias Matheus · Longa Exposição',
    es: 'Elias Matheus · Larga Exposición',
  },
  description: {
    en: 'A structural engineer went looking for the work that was his. One long exposure of how he found it.',
    pt: 'Um engenheiro de estruturas saiu à procura do trabalho que era dele. Uma longa exposição de como ele o encontrou.',
    es: 'Un ingeniero estructural salió a buscar el trabajo que era suyo. Una larga exposición de cómo lo encontró.',
  },
  imageAlt: {
    en: 'A ring of light stands half sunk in a stormy sea at night, under a large eclipse.',
    pt: 'Um anel de luz meio afundado num mar de tempestade, à noite, sob um grande eclipse.',
    es: 'Un anillo de luz medio hundido en un mar de tormenta, de noche, bajo un gran eclipse.',
  },
  sound: { en: 'Sound', pt: 'Som', es: 'Sonido' },
  on: { en: 'on', pt: 'ligado', es: 'activado' },
  off: { en: 'off', pt: 'desligado', es: 'desactivado' },
  work: { en: 'Work', pt: 'Trabalhos', es: 'Trabajos' },
  chapters: { en: 'Chapters', pt: 'Capítulos', es: 'Capítulos' },
  fix: { en: 'Fix the line', pt: 'Corrigir a linha', es: 'Arreglar la línea' },
  seeWork: { en: 'See my work', pt: 'Meus trabalhos', es: 'Mis trabajos' },
  keep: { en: 'Keep the photo', pt: 'Guardar foto', es: 'Guardar foto' },
  again: { en: 'Fly again', pt: 'Voar de novo', es: 'Volar otra vez' },
  gateKicker: { en: 'A long exposure', pt: 'Uma longa exposição', es: 'Una larga exposición' },
  gateNote: {
    en: 'Best with headphones',
    pt: 'Melhor com fones de ouvido',
    es: 'Mejor con auriculares',
  },
  enterSound: { en: 'Enter with sound', pt: 'Entrar com som', es: 'Entrar con sonido' },
  enterMuted: { en: 'Enter muted', pt: 'Entrar sem som', es: 'Entrar sin sonido' },
  developing: { en: 'Developing', pt: 'Revelando', es: 'Revelando' },
  ready: { en: 'Ready', pt: 'Pronto', es: 'Listo' },
  noWebgl: {
    en: 'This needs WebGL. The work is one click away.',
    pt: 'Isto precisa de WebGL. Os trabalhos estão a um clique.',
    es: 'Esto necesita WebGL. Los trabajos están a un clic.',
  },
  noJs: {
    en: 'This trip needs JavaScript and WebGL. The work is one click away.',
    pt: 'Esta viagem precisa de JavaScript e WebGL. Os trabalhos estão a um clique.',
    es: 'Este viaje necesita JavaScript y WebGL. Los trabajos están a un clic.',
  },
  /** {n} and {total} are numbers. */
  stopOf: { en: 'Stop {n} of {total}', pt: 'Parada {n} de {total}', es: 'Parada {n} de {total}' },
} satisfies Record<string, Words>;

export type UiKey = keyof typeof ui;

/** A stop's name for a screen reader, said as the flight arrives at it (core/app.ts). */
export function stopName(c: StopCopy, locale: Locale): string {
  if (c.id === 'portrait') return `${c.kicker[locale]}, ${c.label[locale]}`;
  const where = ui.stopOf[locale]
    .replace('{n}', String(Number(c.kicker[locale])))
    .replace('{total}', String(copy.length - 1));
  return `${where}: ${(c.chapter ?? c.label)[locale]}`;
}

/**
 * Words that stages draw into the world or lay over it (stages/post.ts, rebuild.ts,
 * inside-outside.ts, photograph.ts). Numbers follow each language's way of writing them.
 */
export const world = {
  /** The ad's three lines of light (stages/post.ts). */
  ad: {
    en: ['Learn to code.', 'Pay only once you are', 'working in tech.'],
    pt: ['Aprenda a programar.', 'Só pague quando estiver', 'trabalhando na área.'],
    es: ['Aprende a programar.', 'Paga solo cuando estés', 'trabajando en tecnología.'],
  } satisfies Record<Locale, [string, string, string]>,
  insideOutside: {
    en: 'Inside / Outside',
    pt: 'Por dentro / Por fora',
    es: 'Por dentro / Por fuera',
  } satisfies Words,
  insideOutsideTitle: {
    en: 'Toggle Inside / Outside structural shader view (G)',
    pt: 'Alternar a vista Por dentro / Por fora da estrutura (G)',
    es: 'Alternar la vista Por dentro / Por fuera de la estructura (G)',
  } satisfies Words,
  /** The audited metrics on the bridge (stages/rebuild.ts), by pin id. */
  metricsLabel: {
    en: 'Audited engineering metrics',
    pt: 'Métricas de engenharia auditadas',
    es: 'Métricas de ingeniería auditadas',
  } satisfies Words,
  metrics: {
    bundle: {
      value: { en: '1.22 MB -> 81 kB', pt: '1,22 MB -> 81 kB', es: '1,22 MB -> 81 kB' },
      label: {
        en: 'Initial transfer, 93% smaller',
        pt: 'Carga inicial 93% menor',
        es: 'Carga inicial 93% menor',
      },
    },
    tests: {
      value: { en: '0 -> 2,960 tests', pt: '0 -> 2.960 testes', es: '0 -> 2960 pruebas' },
      label: {
        en: '66.4% line coverage, under a minute',
        pt: '66,4% de cobertura de linhas, em menos de um minuto',
        es: '66,4% de cobertura de líneas, en menos de un minuto',
      },
    },
    upgrade: {
      value: { en: 'v8 -> v22 live', pt: 'v8 -> v22 em produção', es: 'v8 -> v22 en producción' },
      label: {
        en: '4,686 commits, 4 button systems to 1',
        pt: '4.686 commits, de 4 sistemas de botão para 1',
        es: '4686 commits, de 4 sistemas de botones a 1',
      },
    },
    'ai-docs': {
      value: { en: '26 docs, 12 rules', pt: '26 docs, 12 regras', es: '26 docs, 12 reglas' },
      label: {
        en: 'Maintained alongside AI agents',
        pt: 'Mantido lado a lado com agentes de IA',
        es: 'Mantenido junto a agentes de IA',
      },
    },
  } satisfies Record<string, { value: Words; label: Words }>,
  /**
   * What each piece of the church is called and what it does, when it is pointed at
   * (stages/church-answer.ts). Its name and section come from the drawing itself.
   */
  pieces: {
    footing: {
      name: { en: 'Pad footing', pt: 'Sapata isolada', es: 'Zapata aislada' },
      does: {
        en: 'Spreads its column’s load over the rock.',
        pt: 'Espalha a carga do pilar na rocha.',
        es: 'Reparte la carga del pilar sobre la roca.',
      },
    },
    groundBeam: {
      name: { en: 'Ground beam', pt: 'Viga de fundação', es: 'Viga de cimentación' },
      does: {
        en: 'Ties the footings together.',
        pt: 'Amarra as sapatas entre si.',
        es: 'Une las zapatas entre sí.',
      },
    },
    column: {
      name: { en: 'Column', pt: 'Pilar', es: 'Pilar' },
      does: {
        en: 'Takes the frame’s load down to its footing.',
        pt: 'Leva a carga do pórtico até a sapata.',
        es: 'Baja la carga del pórtico hasta la zapata.',
      },
    },
    gableColumn: {
      name: { en: 'Gable column', pt: 'Pilar de oitão', es: 'Pilar de hastial' },
      does: {
        en: 'Holds the facade against the wind.',
        pt: 'Segura a fachada contra o vento.',
        es: 'Sujeta la fachada contra el viento.',
      },
    },
    archColumn: {
      name: { en: 'Chancel arch column', pt: 'Pilar do arco', es: 'Pilar del arco' },
      does: {
        en: 'Holds up the beam over the chancel arch.',
        pt: 'Sustenta a viga do arco da capela-mor.',
        es: 'Sostiene la viga del arco del presbiterio.',
      },
    },
    chancelColumn: {
      name: { en: 'Chancel column', pt: 'Pilar da capela-mor', es: 'Pilar del presbiterio' },
      does: {
        en: 'Takes the slab’s load down to its footing.',
        pt: 'Leva a carga da laje até a sapata.',
        es: 'Baja la carga de la losa hasta la zapata.',
      },
    },
    rafter: {
      name: { en: 'Frame beam', pt: 'Viga do pórtico', es: 'Viga del pórtico' },
      does: {
        en: 'Carries the roof across the nave to the columns.',
        pt: 'Leva a cobertura, por cima da nave, até os pilares.',
        es: 'Lleva la cubierta, sobre la nave, hasta los pilares.',
      },
    },
    eavesBeam: {
      name: { en: 'Eaves beam', pt: 'Viga de beiral', es: 'Viga de alero' },
      does: {
        en: 'Braces the frames along the nave.',
        pt: 'Trava os pórticos ao longo da nave.',
        es: 'Arriostra los pórticos a lo largo de la nave.',
      },
    },
    ringBeam: {
      name: { en: 'Ring beam', pt: 'Viga de cinta', es: 'Viga de arriostramiento' },
      does: {
        en: 'Braces the columns halfway up.',
        pt: 'Trava os pilares a meia altura.',
        es: 'Arriostra los pilares a media altura.',
      },
    },
    facadeBeam: {
      name: { en: 'Facade beam', pt: 'Viga da fachada', es: 'Viga de fachada' },
      does: {
        en: 'Ties the facade, and spans the door.',
        pt: 'Trava a fachada e vence o vão da porta.',
        es: 'Arriostra la fachada y salva el vano de la puerta.',
      },
    },
    archBeam: {
      name: { en: 'Chancel arch beam', pt: 'Viga do arco', es: 'Viga del arco' },
      does: {
        en: 'Carries the front edge of the slab.',
        pt: 'Apoia a borda da frente da laje.',
        es: 'Soporta el borde delantero de la losa.',
      },
    },
    chancelBeam: {
      name: { en: 'Chancel beam', pt: 'Viga da capela-mor', es: 'Viga del presbiterio' },
      does: {
        en: 'Carries one edge of the slab.',
        pt: 'Apoia uma borda da laje.',
        es: 'Soporta un borde de la losa.',
      },
    },
    slab: {
      name: { en: 'Slab', pt: 'Laje', es: 'Losa' },
      does: {
        en: 'Hands its load to the four beams around it.',
        pt: 'Entrega a carga às quatro vigas em volta.',
        es: 'Entrega su carga a las cuatro vigas de su borde.',
      },
    },
    purlin: {
      name: { en: 'Purlin', pt: 'Terça', es: 'Correa' },
      does: {
        en: 'Carries the roof to the frames.',
        pt: 'Leva a carga da telha até os pórticos.',
        es: 'Lleva la carga de la cubierta a los pórticos.',
      },
    },
  } satisfies Record<string, { name: Words; does: Words }>,
  /** The tests' count as it flashes on the bridge: the number, then the word in italics. */
  testsFlash: {
    en: ['0 &rarr; 2,960', 'tests'],
    pt: ['0 &rarr; 2.960', 'testes'],
    es: ['0 &rarr; 2960', 'pruebas'],
  } satisfies Record<Locale, [string, string]>,
  /** The margin of the photograph he keeps (stages/photograph.ts). */
  photo: {
    en: 'ELIAS MATHEUS · LONG EXPOSURE · BULB',
    pt: 'ELIAS MATHEUS · LONGA EXPOSIÇÃO · BULB',
    es: 'ELIAS MATHEUS · LARGA EXPOSICIÓN · BULB',
  } satisfies Words,
};

/**
 * The date on the film at each stop: a fixed text, null for today's date, or 'count' for the
 * stops whose date runs with the flight (core/app.ts, `filmDate`).
 */
export const years: Record<StopId, string | null | 'count'> = {
  portrait: null,
  stands: "'17 '20",
  doors: "'17 '20",
  ran: "'20",
  net: 'count',
  inside: "'21 '26",
  time: null,
  next: null,
};

/**
 * Dates that run with the flight: from `from` to `to` (knot plus offset), the film shows a day
 * between `start` and `end` (YYYY-MM-DD; null is today), in step with the scroll.
 * Then, from `jump` on, it shows `after` until the next stop takes over.
 *
 * The crossing runs today back to 2017, when he started in engineering. No net counts the days of
 * the contract up to February 28, 2021, and jumps to March 1 as he comes out of the clouds over
 * the bridge and the first walker crosses it: not one day without work.
 */
export interface FilmRun {
  from: [string, number];
  to: [string, number];
  start: string | null;
  end: string;
  jump?: { at: [string, number]; until: [string, number]; after: string };
}

export const runs: FilmRun[] = [
  { from: ['helmet', 0.5], to: ['lift', 0.1], start: null, end: '2017-01-02' },
  {
    from: ['gate3', 0.4],
    to: ['test', 0.3],
    start: '2020-11-01',
    end: '2021-02-28',
    jump: { at: ['rebuildIn', -0.3], until: ['rebuild', -0.3], after: "'21 03 01" },
  },
];

/**
 * A stretch with a stamp of its own between the captions. The AI scale has no dates we know for
 * each step, so the film shows a neutral stamp, steady, until he reaches the conductor.
 */
export const stretches: { from: [string, number]; to: 'rejoin'; stamp: string }[] = [
  { from: ['thread', 0], to: 'rejoin', stamp: '·· ·· ··' },
];

/**
 * Captions for the moments that happen in flight, between stops. Each shows while the flight is
 * within `span` knots of `knot` + `offset`; `stamp` overrides the date on the film meanwhile. None
 * of them holds the flight back: the pace is the flight's (flight/pace.ts). Offsets from Neon
 * (PEDIDOS.md, round 7, step 1).
 */
export interface Caption {
  knot: string;
  offset: number;
  span: number;
  text: Words;
  stamp?: string;
}

export const captions: Caption[] = [
  // What stands, the second pass under the same beam.
  {
    knot: 'nave2',
    offset: 0,
    span: 0.7,
    text: {
      en: 'I knew what every beam could carry. The work used so little of what I could do.',
      pt: 'Eu sabia quanto cada viga aguentava. O trabalho usava tão pouco do que eu era capaz.',
      es: 'Sabía cuánto aguantaba cada viga. El trabajo usaba tan poco de lo que yo podía dar.',
    },
  },
  // The tide, after two silent seconds.
  {
    knot: 'roof',
    offset: 0.15,
    span: 0.55,
    text: {
      en: '2020. I ran out of ground.',
      pt: '2020. Fiquei sem chão.',
      es: '2020. Me quedé sin suelo.',
    },
    stamp: "'20",
  },
  // The ad, as he lowers his head.
  {
    knot: 'cloud',
    offset: -0.1,
    span: 0.45,
    text: {
      en: 'I spent years looking. It showed up while I was scrolling, like you are now.',
      pt: 'Passei anos procurando. Apareceu enquanto eu rolava a tela, como você agora.',
      es: 'Pasé años buscando. Apareció mientras yo deslizaba la pantalla, como tú ahora.',
    },
    stamp: "'20",
  },
  {
    knot: 'cloud',
    offset: 0.4,
    span: 0.45,
    // The portal of the ad carries its words (Neon); the caption only says what he did.
    text: {
      en: 'I signed up.',
      pt: 'Eu me inscrevi.',
      es: 'Me inscribí.',
    },
    stamp: "'20",
  },
  // Out of the click, once he is through the cloud and the title of It ran has gone.
  {
    knot: 'gate1',
    offset: -0.4,
    span: 0.8,
    text: {
      en: 'Thank you, Gustavo Guanabara. Your free Python course was that line.',
      pt: 'Obrigado, Gustavo Guanabara. Seu curso gratuito de Python foi aquela linha.',
      es: 'Gracias, Gustavo Guanabara. Tu curso gratuito de Python fue esa línea.',
    },
    stamp: "'20",
  },
  // The climb, at the second ring.
  {
    knot: 'liftoff',
    offset: 0,
    span: 0.75,
    text: {
      en: 'Four months of course. My head was frying. I loved it.',
      pt: 'Quatro meses de curso. A cabeça fritando. Eu amei.',
      es: 'Cuatro meses de curso. La cabeza me echaba humo. Me encantó.',
    },
    stamp: "'20",
  },
  // No net: back to a board that already worked.
  {
    knot: 'pages',
    offset: 0.4,
    span: 0.4,
    text: {
      en: 'This one already worked. I went back anyway.',
      pt: 'Essa já funcionava. Voltei mesmo assim.',
      es: 'Esta ya funcionaba. Volví de todos modos.',
    },
  },
  // Out of the clouds, over the water by the bridge: the date jumps with the first walker.
  {
    knot: 'rebuildIn',
    offset: 0.05,
    span: 0.42,
    text: {
      en: 'Contract over on February 28. New job on March 1.',
      pt: 'Contrato encerrado em 28 de fevereiro. Emprego novo em 1º de março.',
      es: 'Fin del contrato el 28 de febrero. Trabajo nuevo el 1 de marzo.',
    },
  },
  // At the crown, as the new beam takes the load and the old one is let down.
  {
    knot: 'rebuildOut',
    offset: 0,
    span: 0.45,
    text: {
      en: 'Then a codebase where nothing merged without a test. I adapted again.',
      pt: 'Depois, uma base de código onde nada entrava sem teste. Me adaptei de novo.',
      es: 'Luego, un código donde nada entraba sin una prueba. Me adapté otra vez.',
    },
  },
  // The escape: one caption over the four beats, then the lamp goes out.
  {
    knot: 'scale',
    offset: -0.04,
    span: 0.92,
    text: {
      en: 'First AI wrote my lines. Then blocks. Then files. Then whole features.',
      pt: 'Primeiro a IA escrevia minhas linhas. Depois blocos. Depois arquivos. Depois funcionalidades inteiras.',
      es: 'Primero la IA escribía mis líneas. Luego bloques. Luego archivos. Luego funcionalidades enteras.',
    },
  },
  {
    knot: 'scale',
    offset: 0.7,
    span: 0.4,
    text: {
      en: 'The way I worked died. It scared me. It thrilled me too.',
      pt: 'O meu jeito de trabalhar morreu. Me deu medo. E me empolgou também.',
      es: 'Mi forma de trabajar murió. Me dio miedo. Y también me entusiasmó.',
    },
  },
  // Back to the water, with the whole trail reflected.
  {
    knot: 'return',
    offset: -0.1,
    span: 0.9,
    text: {
      en: 'One long exposure. The circles are in it too.',
      pt: 'Uma longa exposição. Os círculos também estão nela.',
      es: 'Una larga exposición. Los círculos también están en ella.',
    },
  },
];
