// Global UI copy: header, page title and the shortcut links shared by every scene, per language
// (src/i18n/locales.ts).
import type { Locale } from '../i18n/locales';

const en = {
  title: 'Meet Elias: the journey',
  description: 'Meet Elias. The long version, from a launch pad in Brazil out past Saturn.',
  header: {
    name: 'Elias Matheus',
    work: 'Work →',
    /** The quest counter's word; the numbers follow it (QUESTS 1/3). */
    quests: 'QUESTS',
  },
  hurry: 'In a hurry? See the work',
  rewind: 'Rewind',
};

export type SiteCopy = typeof en;

export const site: Record<Locale, SiteCopy> = {
  en,
  pt: {
    title: 'Conheça o Elias: a jornada',
    description:
      'Conheça o Elias. A versão longa, de uma plataforma de lançamento no Brasil até depois de Saturno.',
    header: { name: 'Elias Matheus', work: 'Trabalhos →', quests: 'MISSÕES' },
    hurry: 'Com pressa? Veja os trabalhos',
    rewind: 'Rebobinar',
  },
  es: {
    title: 'Conoce a Elias: el viaje',
    description:
      'Conoce a Elias. La versión larga, desde una plataforma de lanzamiento en Brasil hasta más allá de Saturno.',
    header: { name: 'Elias Matheus', work: 'Trabajos →', quests: 'MISIONES' },
    hurry: '¿Con prisa? Mira los trabajos',
    rewind: 'Rebobinar',
  },
};

export function questsLabel(word: string, done: number, total: number): string {
  return `${word} ${done}/${total}`;
}
