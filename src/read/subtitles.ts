/** Subtítulos .srt / .vtt → líneas con tiempo (lógica pura, testeable). */

export interface TimedLine {
  startS: number;
  endS: number;
  text: string;
}

const TIME = /(?:(\d+):)?(\d{1,2}):(\d{2})[,.](\d{1,3})/;

export function parseTimestamp(s: string): number | null {
  const m = TIME.exec(s.trim());
  if (!m) return null;
  const [, h, mi, se, ms] = m;
  return Number(h ?? 0) * 3600 + Number(mi) * 60 + Number(se) + Number(ms.padEnd(3, '0')) / 1000;
}

/** Quita etiquetas (<i>, {\an8}…) y une las líneas de un bloque. */
function cleanText(lines: string[]): string {
  return lines
    .join(' ')
    .replace(/<[^>]+>/g, '')
    .replace(/\{[^}]*\}/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Acepta SRT y WebVTT. Ignora bloques sin tiempo o vacíos y los ordena por inicio. */
export function parseSubtitles(raw: string): TimedLine[] {
  const blocks = raw
    .replace(/\r\n?/g, '\n')
    .replace(/^﻿/, '')
    .split(/\n{2,}/);
  const out: TimedLine[] = [];
  for (const block of blocks) {
    const lines = block.split('\n').filter((l) => l.trim() !== '');
    const timeIdx = lines.findIndex((l) => l.includes('-->'));
    if (timeIdx < 0) continue;
    const [a, b] = lines[timeIdx].split('-->');
    const startS = parseTimestamp(a);
    const endS = parseTimestamp(b ?? '');
    const text = cleanText(lines.slice(timeIdx + 1));
    if (startS === null || endS === null || !text) continue;
    out.push({ startS, endS: Math.max(endS, startS), text });
  }
  return out.sort((x, y) => x.startS - y.startS);
}

/** Índice de la línea que suena en `t` (o la última que ya empezó), −1 si ninguna. */
export function lineAt(lines: readonly TimedLine[], t: number): number {
  let lo = 0;
  let hi = lines.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].startS <= t) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found;
}
