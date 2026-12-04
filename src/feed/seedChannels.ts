import type { Interest } from '../settings/model';

/** Canales semilla verificados (PLAN §1). */
export const SEED_CHANNELS: readonly { id: string; title: string; interest: Interest }[] = [
  { id: 'UC16-9M0osgdFbLKXvCwpXaw', title: 'EASY JAPANESE PODCAST', interest: 'learners' },
  { id: 'UCVx6RFaEAg46xfAsD2zz16w', title: '日本語の森', interest: 'learners' },
  { id: 'UCsQCbl3a9FtYvA55BxdzYiQ', title: 'Miku Real Japanese', interest: 'learners' },
  { id: 'UCH88l3_ltyJm67gAFzDFNRw', title: 'Nihongo con Teppei', interest: 'learners' },
  { id: 'UCMC02-lmky5-TY9e_N0X6oQ', title: 'Japanese with Asami', interest: 'learners' },
  { id: 'UC14Yc2Qv92DMuyNRlHvpo2Q', title: 'TOHO animation チャンネル', interest: 'anime' },
  { id: 'UCY5fcqgSrQItPAX_Z5Frmwg', title: 'KADOKAWAanime', interest: 'anime' },
];

/** Categorías de tendencias de Japón por interés (verificadas en la Fase 1). */
export const INTEREST_CATEGORIES: Readonly<Record<Interest, readonly string[]>> = {
  gaming: ['20'],
  anime: ['1'],
  vlogs: ['24', '26', '22'],
  learners: [],
};

export function categoriesFor(interests: readonly Interest[]): string[] {
  return [...new Set(interests.flatMap((i) => INTEREST_CATEGORIES[i]))];
}

export function seedChannelsFor(interests: readonly Interest[]) {
  return SEED_CHANNELS.filter((c) => interests.includes(c.interest));
}
