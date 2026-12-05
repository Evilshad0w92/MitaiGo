import type { SQLiteDatabase } from 'expo-sqlite';
import { isRomaji, toHiragana, toKatakana, toRomaji } from 'wanakana';

import type { UiLanguage } from '../settings/model';
import { candidateForms, segment, tokenReading, type Token } from './segment';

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

const CHUNK = 500;

async function inChunks<T>(items: string[], run: (chunk: string[]) => Promise<T[]>): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; i < items.length; i += CHUNK) out.push(...(await run(items.slice(i, i + CHUNK))));
  return out;
}

/** Entrada más común para cada forma exacta dada. */
export async function entriesByForm(
  db: SQLiteDatabase,
  forms: string[],
  lang: UiLanguage,
): Promise<Map<string, DictEntry>> {
  const rows = await inChunks(forms, (chunk) =>
    db.getAllAsync<Row & { form: string }>(
      `SELECT f.form, e.id, e.kanji, e.kana, e.common, e.en, e.es
       FROM forms f JOIN entries e ON e.id = f.entry_id
       WHERE f.form IN (${chunk.map(() => '?').join(', ')})
       ORDER BY e.common DESC, f.rank`,
      ...chunk,
    ),
  );
  const map = new Map<string, DictEntry>();
  for (const r of rows) {
    if (map.has(r.form)) continue;
    map.set(r.form, { id: r.id, kanji: r.kanji, kana: r.kana, common: r.common === 1, meaning: pickMeaning(r, lang) });
  }
  return map;
}

export interface SentenceToken extends Token {
  entry: DictEntry | null;
}

/** Separa la frase en palabras y adjunta su entrada del diccionario. */
export async function segmentSentence(
  db: SQLiteDatabase,
  sentence: string,
  lang: UiLanguage,
): Promise<SentenceToken[]> {
  const text = sentence.trim();
  if (!text) return [];
  const entries = await entriesByForm(db, candidateForms(text), lang);
  return segment(text, (f) => entries.has(f)).map((t) => ({
    ...t,
    entry: t.base ? (entries.get(t.base) ?? null) : null,
  }));
}

/** Lectura completa de una frase en kana (palabras conocidas por su lectura; el resto tal cual). */
export async function sentenceReading(db: SQLiteDatabase, sentence: string, lang: UiLanguage): Promise<string> {
  const tokens = await segmentSentence(db, sentence, lang);
  return tokens
    .map((t) => (t.entry && t.base ? (tokenReading(t.surface, t.base, t.entry.kana) ?? t.surface) : t.surface))
    .join('');
}
