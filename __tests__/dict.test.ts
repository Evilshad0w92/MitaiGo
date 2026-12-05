/**
 * @jest-environment node
 */
// Prueba la búsqueda contra el diccionario real generado (assets/dict/jmdict.db).
import { DatabaseSync } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';

import {
  lookup,
  normalizeReading,
  pickMeaning,
  queryForms,
  romaji,
  segmentSentence,
  sentenceReading,
} from '../src/lang/dict';
import { deinflect, tokenReading } from '../src/lang/segment';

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

describe('separar frases en palabras', () => {
  const db = open();
  const words = async (s: string) =>
    (await segmentSentence(db, s, 'es')).map((t) =>
      t.entry ? `${t.surface}→${t.entry.kanji ?? t.entry.kana}` : t.surface,
    );

  it('separa una frase sencilla y encuentra la forma de diccionario', async () => {
    const w = await words('私はりんごを食べた');
    expect(w).toContain('食べた→食べる');
    expect(w[0]).toBe('私→私');
  });

  it('entiende formas corteses y negativas', async () => {
    expect(await words('学校に行きます')).toContain('行きます→行く');
    expect(await words('全然わからない')).toEqual(expect.arrayContaining([expect.stringMatching(/^わからない→/)]));
  });

  it('los signos quedan como texto suelto', async () => {
    const t = await segmentSentence(db, 'すごい！', 'es');
    expect(t.map((x) => x.surface)).toEqual(['すごい', '！']);
    expect(t[1].entry).toBeNull();
  });
});

describe('deinflexión', () => {
  it('propone la forma de diccionario', () => {
    expect(deinflect('食べました')).toContain('食べる');
    expect(deinflect('書いて')).toContain('書く');
    expect(deinflect('読んだ')).toContain('読む');
    expect(deinflect('高かった')).toContain('高い');
    expect(deinflect('しない')).toContain('する');
  });
});

describe('lectura de palabras conjugadas', () => {
  it('ajusta la lectura a la forma que aparece', () => {
    expect(tokenReading('食べた', '食べる', 'たべる')).toBe('たべた');
    expect(tokenReading('行きます', '行く', 'いく')).toBe('いきます');
    expect(tokenReading('学校', '学校', 'がっこう')).toBe('がっこう');
    expect(tokenReading('すごい', 'すごい', 'すごい')).toBeNull();
  });
});

describe('lectura de frases', () => {
  it('convierte la frase a kana para comparar la pronunciación', async () => {
    expect(await sentenceReading(open(), '今度こそ行ってきます', 'es')).toBe('こんどこそいってきます');
  });
});
