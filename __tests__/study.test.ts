import { adjustClip, clipAround, formatClock, MAX_CLIP_MS, MIN_CLIP_MS } from '../src/study/clip';
import { formatInterval, newCard, previewIntervals, review, startOfDay } from '../src/study/fsrs';

const NOW = Date.UTC(2026, 11, 4, 12);

describe('tramos (momentos)', () => {
  it('toma unos segundos antes y un poco después de donde tocaste ⭐', () => {
    expect(clipAround(83.2, 600)).toEqual({ startMs: 77_200, endMs: 84_700 });
  });

  it('no empieza antes de 0 ni termina después del video', () => {
    expect(clipAround(2, 600).startMs).toBe(0);
    expect(clipAround(59.5, 60).endMs).toBe(60_000);
  });

  it('el ajuste mantiene el tramo entre 1 s y 30 s', () => {
    const c = { startMs: 10_000, endMs: 12_000 };
    expect(adjustClip(c, 'start', 5_000, null)).toEqual({ startMs: 12_000 - MIN_CLIP_MS, endMs: 12_000 });
    expect(adjustClip(c, 'start', -60_000, null).startMs).toBe(0);
    expect(adjustClip(c, 'end', -5_000, null).endMs).toBe(10_000 + MIN_CLIP_MS);
    expect(adjustClip(c, 'end', 60_000, null).endMs).toBe(10_000 + MAX_CLIP_MS);
    expect(adjustClip(c, 'end', 60_000, 20).endMs).toBe(20_000);
  });

  it('formatea el reloj', () => {
    expect(formatClock(83_400)).toBe('1:23');
    expect(formatClock(3_723_000)).toBe('1:02:03');
  });
});

describe('FSRS', () => {
  it('una tarjeta nueva se puede repasar ya', () => {
    expect(newCard(NOW).due).toBe(NOW);
  });

  it('"Otra vez" vuelve en minutos; "Fácil" en días; el orden se respeta', () => {
    const c = newCard(NOW);
    const iv = previewIntervals(c.fsrs, NOW);
    expect(iv[1]).toBeLessThan(10 * 60_000);
    expect(iv[1]).toBeLessThanOrEqual(iv[2]);
    expect(iv[2]).toBeLessThanOrEqual(iv[3]);
    expect(iv[3]).toBeLessThan(iv[4]);
    expect(iv[4]).toBeGreaterThanOrEqual(86_400_000);
  });

  it('el estado sobrevive a JSON y los intervalos crecen al acertar', () => {
    let s = newCard(NOW);
    let now = NOW;
    const gaps: number[] = [];
    for (let i = 0; i < 4; i++) {
      s = review(s.fsrs, 3, now);
      gaps.push(s.due - now);
      now = s.due;
    }
    for (let i = 1; i < gaps.length; i++) expect(gaps[i]).toBeGreaterThan(gaps[i - 1]);
  });

  it('un estado corrupto no rompe la app: se trata como tarjeta nueva', () => {
    expect(review('{roto', 3, NOW).due).toBeGreaterThan(NOW);
  });

  it('formatea intervalos', () => {
    expect(formatInterval(30_000)).toBe('1 min');
    expect(formatInterval(10 * 60_000)).toBe('10 min');
    expect(formatInterval(3 * 3_600_000)).toBe('3 h');
    expect(formatInterval(4 * 86_400_000)).toBe('4 d');
  });

  it('el día empieza a medianoche local', () => {
    const d = new Date(startOfDay(NOW));
    expect([d.getHours(), d.getMinutes(), d.getSeconds()]).toEqual([0, 0, 0]);
    expect(startOfDay(NOW)).toBeLessThanOrEqual(NOW);
  });
});
