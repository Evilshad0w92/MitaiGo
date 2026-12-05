/**
 * Separación de una frase japonesa en palabras del diccionario (lógica pura, testeable).
 * Busca la coincidencia más larga en cada posición, probando también la forma de
 * diccionario de verbos y adjetivos conjugados (食べた → 食べる, 行きます → 行く).
 */

export const MAX_WORD_LEN = 10;

/** [terminación conjugada, terminaciones de diccionario posibles] */
const RULES: readonly (readonly [string, readonly string[]])[] = [
  // cortés
  ['ませんでした', ['ます']],
  ['ました', ['ます']],
  ['ません', ['ます']],
  ['ましょう', ['ます']],
  ['います', ['う', 'いる']],
  ['きます', ['く', 'きる', 'くる']],
  ['ぎます', ['ぐ']],
  ['します', ['す', 'する']],
  ['ちます', ['つ']],
  ['にます', ['ぬ']],
  ['びます', ['ぶ']],
  ['みます', ['む']],
  ['ります', ['る']],
  ['ます', ['る']],
  // pasado y forma -te
  ['った', ['う', 'つ', 'る']],
  ['って', ['う', 'つ', 'る']],
  ['んだ', ['む', 'ぶ', 'ぬ']],
  ['んで', ['む', 'ぶ', 'ぬ']],
  ['いた', ['く']],
  ['いて', ['く']],
  ['いだ', ['ぐ']],
  ['いで', ['ぐ']],
  ['した', ['す', 'する']],
  ['して', ['す', 'する']],
  ['かった', ['い']],
  ['くて', ['い']],
  ['た', ['る']],
  ['て', ['る']],
  // negativo
  ['なかった', ['ない']],
  ['くない', ['い']],
  ['わない', ['う']],
  ['かない', ['く']],
  ['がない', ['ぐ']],
  ['さない', ['す']],
  ['しない', ['する']],
  ['たない', ['つ']],
  ['なない', ['ぬ']],
  ['ばない', ['ぶ']],
  ['まない', ['む']],
  ['らない', ['る']],
  ['こない', ['くる']],
  ['ない', ['る']],
  // deseo y otras
  ['いたい', ['う']],
  ['きたい', ['く']],
  ['ぎたい', ['ぐ']],
  ['したい', ['す', 'する']],
  ['ちたい', ['つ']],
  ['びたい', ['ぶ']],
  ['みたい', ['む']],
  ['りたい', ['る']],
  ['たい', ['る']],
  ['く', ['い']],
  ['さ', ['い']],
];

/** Formas de diccionario candidatas para una palabra posiblemente conjugada (incluida ella misma). */
export function deinflect(word: string): string[] {
  const out = new Set<string>([word]);
  let frontier = [word];
  for (let depth = 0; depth < 2; depth++) {
    const next: string[] = [];
    for (const w of frontier) {
      for (const [suffix, bases] of RULES) {
        if (w.length >= suffix.length && w.endsWith(suffix)) {
          const stem = w.slice(0, w.length - suffix.length);
          for (const b of bases) {
            // Sin raíz solo valen bases completas (しない → する), no terminaciones sueltas.
            if (!stem && b.length < 2) continue;
            const cand = stem + b;
            if (!out.has(cand)) {
              out.add(cand);
              next.push(cand);
            }
          }
        }
      }
    }
    frontier = next;
  }
  return [...out];
}

/** Todas las formas que conviene consultar en el diccionario para segmentar la frase. */
export function candidateForms(sentence: string): string[] {
  const out = new Set<string>();
  for (let i = 0; i < sentence.length; i++) {
    for (let len = 1; len <= MAX_WORD_LEN && i + len <= sentence.length; len++) {
      for (const f of deinflect(sentence.slice(i, i + len))) out.add(f);
    }
  }
  return [...out];
}

export interface Token {
  /** Texto tal como aparece en la frase. */
  surface: string;
  /** Forma de diccionario encontrada, o null si no es una palabra conocida (espacios, signos…). */
  base: string | null;
}

const isSkippable = (ch: string) => /[\s、。！？!?「」『』（）()・…ー〜~,.]/.test(ch);

/** Segmenta por coincidencia más larga; lo desconocido se agrupa en un solo token. */
export function segment(sentence: string, known: (form: string) => boolean): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  let pending = '';
  const flush = () => {
    if (pending) tokens.push({ surface: pending, base: null });
    pending = '';
  };
  while (i < sentence.length) {
    let match: Token | null = null;
    if (!isSkippable(sentence[i])) {
      for (let len = Math.min(MAX_WORD_LEN, sentence.length - i); len >= 1 && !match; len--) {
        const surface = sentence.slice(i, i + len);
        const base = deinflect(surface).find(known);
        if (base) match = { surface, base };
      }
    }
    if (match) {
      flush();
      tokens.push(match);
      i += match.surface.length;
    } else {
      pending += sentence[i];
      i++;
    }
  }
  flush();
  return tokens;
}

const hasKanji = (s: string) => /[㐀-鿿豈-﫿]/.test(s);

/**
 * Lectura en kana de una palabra tal como aparece (conjugada), a partir de la lectura de su
 * forma de diccionario: 食べた + (食べる, たべる) → たべた. Null si no lleva kanji.
 */
export function tokenReading(surface: string, base: string, baseKana: string): string | null {
  if (!hasKanji(surface)) return null;
  let p = 0;
  while (p < surface.length && p < base.length && surface[p] === base[p]) p++;
  const baseTail = base.slice(p);
  if (hasKanji(baseTail) || !baseKana.endsWith(baseTail)) return surface === base ? baseKana : null;
  return baseKana.slice(0, baseKana.length - baseTail.length) + surface.slice(p);
}
