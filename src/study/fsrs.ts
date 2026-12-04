import { createEmptyCard, fsrs, Rating, type Card, type Grade } from 'ts-fsrs';

/**
 * Programación FSRS de las tarjetas. Lógica pura (testeable): el estado de la tarjeta
 * se guarda como JSON en cards.fsrs y la fecha de repaso en cards.due (ms).
 */

export const GRADES = [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy] as const satisfies readonly Grade[];
export type StudyGrade = (typeof GRADES)[number];

const scheduler = fsrs({ enable_fuzz: false });

export interface Scheduled {
  fsrs: string;
  due: number;
}

function serialize(card: Card): Scheduled {
  return { fsrs: JSON.stringify(card), due: new Date(card.due).getTime() };
}

/** Una tarjeta nueva se puede repasar desde ya. */
export function newCard(now: number): Scheduled {
  return serialize(createEmptyCard(new Date(now)));
}

function parse(json: string, now: number): Card {
  try {
    const raw = JSON.parse(json) as Card;
    // ts-fsrs acepta fechas en texto; las convertimos para que el estado sea un Card válido.
    return {
      ...raw,
      due: new Date(raw.due),
      last_review: raw.last_review ? new Date(raw.last_review) : undefined,
    };
  } catch {
    return createEmptyCard(new Date(now));
  }
}

export function review(json: string, grade: StudyGrade, now: number): Scheduled {
  return serialize(scheduler.next(parse(json, now), new Date(now), grade).card);
}

/** Cuánto tardaría en volver la tarjeta con cada respuesta (para mostrarlo en los botones). */
export function previewIntervals(json: string, now: number): Record<StudyGrade, number> {
  const card = parse(json, now);
  const out = {} as Record<StudyGrade, number>;
  for (const g of GRADES) out[g] = new Date(scheduler.next(card, new Date(now), g).card.due).getTime() - now;
  return out;
}

/** "1 min", "10 min", "3 h", "4 d", "2 mes", "1 a". */
export function formatInterval(ms: number): string {
  const min = Math.max(1, Math.round(ms / 60_000));
  if (min < 60) return `${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} h`;
  const d = Math.round(h / 24);
  if (d < 31) return `${d} d`;
  const mo = Math.round(d / 30);
  if (mo < 12) return `${mo} m`;
  return `${Math.round(d / 365)} a`;
}

/** Inicio del día local (ms): el tope diario se reinicia a medianoche. */
export function startOfDay(now: number): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}
