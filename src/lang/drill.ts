/**
 * "Pausa para practicar": cada cierto tiempo el video se detiene en una frase y hay que
 * decirla para seguir. Lógica pura y testeable.
 */

/** Frases nuevas mínimas entre una pausa y la siguiente. */
export const DRILL_EVERY_LINES = 3;
/** Tiempo mínimo entre pausas, para que no sea pesado. */
export const DRILL_MIN_GAP_MS = 45_000;
/** Puntuación para pasar. */
export const DRILL_PASS_SCORE = 60;
/** Tras estos intentos se puede seguir aunque no se haya pasado. */
export const DRILL_MAX_ATTEMPTS = 3;

const speakable = (text: string) => text.replace(/[\s、。！？!?「」『』（）()・…ー〜~,.]/g, '');

/** ¿Esta frase es buena para practicar? Ni muy corta (un "えっ") ni muy larga. */
export function isDrillable(text: string): boolean {
  const n = speakable(text).length;
  return n >= 4 && n <= 30;
}

export function shouldDrill(text: string, linesSinceLast: number, msSinceLast: number): boolean {
  return linesSinceLast >= DRILL_EVERY_LINES && msSinceLast >= DRILL_MIN_GAP_MS && isDrillable(text);
}

export interface Gate {
  attempts: number;
  best: number;
}

export const passed = (g: Gate) => g.best >= DRILL_PASS_SCORE;
export const canContinue = (g: Gate) => passed(g) || g.attempts >= DRILL_MAX_ATTEMPTS;
export const recordAttempt = (g: Gate, score: number): Gate => ({
  attempts: g.attempts + 1,
  best: Math.max(g.best, score),
});

export interface DrillTracker {
  linesSinceLast: number;
  /** ms del último corte (0 = aún no empezó a contar). */
  lastAt: number;
}

/** Cuenta una frase nueva y dice si toca pausar aquí. Actualiza el contador. */
export function trackLine(t: DrillTracker, text: string, enabled: boolean, now: number = Date.now()): boolean {
  t.linesSinceLast++;
  if (t.lastAt === 0) t.lastAt = now; // la primera pausa espera desde que empezó a escuchar
  if (!enabled || !shouldDrill(text, t.linesSinceLast, now - t.lastAt)) return false;
  t.linesSinceLast = 0;
  t.lastAt = now;
  return true;
}
