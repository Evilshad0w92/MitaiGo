/**
 * @jest-environment node
 */
// Prueba la búsqueda contra el diccionario real generado (assets/dict/jmdict.db).
import { DatabaseSync } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';

import { lookup, normalizeReading, pickMeaning, queryForms, romaji } from '../src/lang/dict';

function open(): SQLiteDatabase {
  const db = new DatabaseSync('assets/dict/jmdict.db');
  return {
    getAllAsync: async (sql: string, ...p: unknown[]) => db.prepare(sql).all(...p),
  } as unknown as SQLiteDatabase;
}

describe('diccionario JMdict', () => {
  const db = open();

  it('encuentra por kanji, kana y romaji, con significado en español', async () => {
    for (const q of ['食べる', 'たべる', 'taberu']) {
      const [first] = await lookup(db, q, 'es');
      expect(first).toMatchObject({ kanji: '食べる', kana: 'たべる', common: true });
      expect(first.meaning).toContain('comer');
    }
  });

  it('en inglés usa las glosas inglesas', async () => {
    const [first] = await lookup(db, '邪魔', 'en');
    expect(first.meaning).toMatch(/hindrance/);
  });

  it('sugiere por prefijo mientras escribes', async () => {
    const res = await lookup(db, 'たべ', 'es', 5);
    expect(res.length).toBeGreaterThan(0);
    expect(res.some((e) => e.kana.startsWith('たべ'))).toBe(true);
  });

  it('las palabras en katakana se encuentran desde romaji', async () => {
    const res = await lookup(db, 'ge-mu', 'es');
    expect(res.some((e) => e.kana === 'ゲーム')).toBe(true);
  });

  it('nada para texto vacío', async () => {
    expect(await lookup(db, '  ', 'es')).toEqual([]);
  });
});

describe('utilidades de kana', () => {
  it('romaji incompleto no se usa como forma', () => {
    expect(queryForms('t')).toEqual(['t']);
    expect(queryForms('tabe')).toEqual(['tabe', 'たべ', 'タベ']);
  });

  it('si falta la glosa en español, usa la inglesa', () => {
    expect(pickMeaning({ en: 'to eat', es: null }, 'es')).toBe('to eat');
    expect(pickMeaning({ en: 'to eat', es: 'comer' }, 'en')).toBe('to eat');
  });

  it('romaji y lectura normalizada', () => {
    expect(romaji('たべる')).toBe('taberu');
    expect(normalizeReading('taberu')).toBe('たべる');
    expect(normalizeReading('食べる')).toBe('食べる');
  });
});
