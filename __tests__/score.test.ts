import { levenshtein, normalizeKana, pronunciationScore, scoreLevel } from '../src/lang/score';

describe('puntuación de pronunciación', () => {
  it('normaliza katakana, signos y espacios', () => {
    expect(normalizeKana('コンド こそ、いってきます！')).toBe('こんどこそいってきます');
  });

  it('distancia de edición', () => {
    expect(levenshtein('かき', 'かぎ')).toBe(1);
    expect(levenshtein('', 'あい')).toBe(2);
  });

  it('igual = 100; parecido = alto; distinto = bajo', () => {
    expect(pronunciationScore('こんどこそいってきます', 'こんどこそ いってきます。')).toBe(100);
    expect(pronunciationScore('こんどこそいってきます', 'こんどこそいてきます')).toBeGreaterThanOrEqual(85);
    expect(pronunciationScore('こんどこそいってきます', 'ありがとう')).toBeLessThan(30);
    expect(pronunciationScore('', 'あ')).toBe(0);
  });

  it('niveles', () => {
    expect(scoreLevel(100)).toBe('excellent');
    expect(scoreLevel(75)).toBe('good');
    expect(scoreLevel(55)).toBe('close');
    expect(scoreLevel(10)).toBe('again');
  });
});
