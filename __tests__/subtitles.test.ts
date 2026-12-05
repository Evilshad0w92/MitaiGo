import { lineAt, parseSubtitles, parseTimestamp } from '../src/read/subtitles';

describe('subtítulos', () => {
  it('lee tiempos SRT y VTT', () => {
    expect(parseTimestamp('00:01:02,500')).toBe(62.5);
    expect(parseTimestamp('01:02.25')).toBeCloseTo(62.25);
    expect(parseTimestamp('1:00:00.000')).toBe(3600);
    expect(parseTimestamp('nada')).toBeNull();
  });

  it('parsea SRT con etiquetas y varias líneas', () => {
    const srt =
      '﻿1\r\n00:00:01,000 --> 00:00:03,000\r\n<i>こんにちは</i>\r\n世界\r\n\r\n2\r\n00:00:04,000 --> 00:00:05,500\r\nさようなら\r\n';
    expect(parseSubtitles(srt)).toEqual([
      { startS: 1, endS: 3, text: 'こんにちは 世界' },
      { startS: 4, endS: 5.5, text: 'さようなら' },
    ]);
  });

  it('parsea WebVTT e ignora bloques sin tiempo', () => {
    const vtt = 'WEBVTT\n\nNOTE comentario\n\n00:02.000 --> 00:03.000 align:start\n{\an8}テスト\n';
    expect(parseSubtitles(vtt)).toEqual([{ startS: 2, endS: 3, text: 'テスト' }]);
  });

  it('encuentra la línea actual', () => {
    const l = [
      { startS: 1, endS: 2, text: 'a' },
      { startS: 5, endS: 6, text: 'b' },
    ];
    expect(lineAt(l, 0.5)).toBe(-1);
    expect(lineAt(l, 1.5)).toBe(0);
    expect(lineAt(l, 3)).toBe(0);
    expect(lineAt(l, 5)).toBe(1);
  });
});
