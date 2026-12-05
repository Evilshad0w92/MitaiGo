import { toHiragana } from 'wanakana';

/**
 * Puntuación de pronunciación: compara la lectura (en hiragana) de lo que dijiste con la de la
 * frase original. Lógica pura y testeable; las lecturas se obtienen del diccionario.
 */

/** Hiragana sin signos ni espacios; la katakana pasa a hiragana. */
export function normalizeKana(s: string): string {
  return toHiragana(s, { passRomaji: true })
    .replace(/[\s、。！？!?「」『』（）()・…〜~,.\-]/g, '')
    .toLowerCase();
}

export function levenshtein(a: string, b: string): number {
  const prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length];
}

/** 0–100: qué tanto se parece lo que dijiste a la frase. */
export function pronunciationScore(targetReading: string, saidReading: string): number {
  const a = normalizeKana(targetReading);
  const b = normalizeKana(saidReading);
  if (!a) return 0;
  const dist = levenshtein(a, b);
  return Math.max(0, Math.round((1 - dist / Math.max(a.length, b.length)) * 100));
}

export type ScoreLevel = 'excellent' | 'good' | 'close' | 'again';

export function scoreLevel(score: number): ScoreLevel {
  if (score >= 90) return 'excellent';
  if (score >= 70) return 'good';
  if (score >= 50) return 'close';
  return 'again';
}
