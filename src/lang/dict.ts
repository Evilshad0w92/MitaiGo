import type { SQLiteDatabase } from 'expo-sqlite';
import { isRomaji, toHiragana, toKatakana, toRomaji } from 'wanakana';

import type { UiLanguage } from '../settings/model';

/** Búsqueda en JMdict (lógica pura sobre la base del diccionario; ver openDict.ts). */

export interface DictEntry {
  id: number;
  /** Forma con kanji más común, si tiene. */
  kanji: string | null;
  /** Lectura en kana. */
  kana: string;
  common: boolean;
  /** Significado en el idioma del usuario (o en inglés si no hay traducción). */
  meaning: string;
}

interface Row {
  id: number;
  kanji: string | null;
  kana: string;
  common: number;
  en: string | null;
  es: string | null;
}

/** Formas a buscar: lo escrito, y si es romaji, su versión en hiragana y katakana. */
export function queryForms(input: string): string[] {
  const q = input.trim().replace(/\s+/g, '');
  if (!q) return [];
  const forms = [q];
  if (isRomaji(q)) {
    const hira = toHiragana(q);
    // Romaji incompleto ("tabe" → "たべ") sigue sirviendo como prefijo; letras sueltas no.
    if (!/[a-z]/i.test(hira)) forms.push(hira, toKatakana(q));
  }
  return [...new Set(forms)];
}

export function pickMeaning(r: Pick<Row, 'en' | 'es'>, lang: UiLanguage): string {
  return (lang === 'es' ? (r.es ?? r.en) : r.en) ?? '';
}

/** Busca coincidencias exactas primero y luego por prefijo; las palabras comunes y cortas, antes. */
export async function lookup(db: SQLiteDatabase, input: string, lang: UiLanguage, limit = 5): Promise<DictEntry[]> {
  const forms = queryForms(input);
  if (forms.length === 0) return [];
  const exact = forms.map(() => '?').join(', ');
  const prefix = forms.map(() => 'f.form LIKE ?').join(' OR ');
  const rows = await db.getAllAsync<Row & { exact: number; len: number }>(
    `SELECT e.id, e.kanji, e.kana, e.common, e.en, e.es,
            MAX(f.form IN (${exact})) AS exact, MIN(LENGTH(f.form)) AS len
     FROM forms f JOIN entries e ON e.id = f.entry_id
     WHERE ${prefix}
     GROUP BY e.id
     ORDER BY exact DESC, e.common DESC, len, MIN(f.rank)
     LIMIT ?`,
    ...forms,
    ...forms.map((f) => `${f.replace(/[%_]/g, '')}%`),
    limit,
  );
  return rows.map((r) => ({
    id: r.id,
    kanji: r.kanji,
    kana: r.kana,
    common: r.common === 1,
    meaning: pickMeaning(r, lang),
  }));
}

/** Romaji de una lectura en kana (Hepburn). */
export function romaji(kana: string | null | undefined): string {
  return kana ? toRomaji(kana) : '';
}

/** Convierte romaji escrito en la lectura a hiragana; deja igual lo que ya es japonés. */
export function normalizeReading(input: string): string {
  const s = input.trim();
  return s && isRomaji(s) ? toHiragana(s) : s;
}
