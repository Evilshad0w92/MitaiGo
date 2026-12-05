import { canContinue, isDrillable, passed, recordAttempt, shouldDrill, trackLine } from '../src/lang/drill';

describe('pausa para practicar', () => {
  it('elige frases ni muy cortas ni muy largas', () => {
    expect(isDrillable('えっ！')).toBe(false);
    expect(isDrillable('今度こそ行ってきます')).toBe(true);
    expect(isDrillable('あ'.repeat(40))).toBe(false);
  });

  it('pausa cada 3 frases y no antes de 45 s', () => {
    expect(shouldDrill('今度こそ行ってきます', 3, 60_000)).toBe(true);
    expect(shouldDrill('今度こそ行ってきます', 2, 60_000)).toBe(false);
    expect(shouldDrill('今度こそ行ってきます', 5, 10_000)).toBe(false);
  });

  it('se sigue al pasar (≥60) o tras 3 intentos', () => {
    let g = { attempts: 0, best: 0 };
    expect(canContinue(g)).toBe(false);
    g = recordAttempt(g, 40);
    expect(canContinue(g)).toBe(false);
    g = recordAttempt(g, 75);
    expect(passed(g)).toBe(true);
    expect(canContinue(g)).toBe(true);
    const tired = recordAttempt(recordAttempt(recordAttempt({ attempts: 0, best: 0 }, 10), 20), 30);
    expect(passed(tired)).toBe(false);
    expect(canContinue(tired)).toBe(true);
  });
});

describe('contador de pausas', () => {
  it('pausa en la 3.ª frase buena tras 45 s, y vuelve a contar', () => {
    const t = { linesSinceLast: 0, lastAt: 0 };
    const s = '今度こそ行ってきます';
    expect(trackLine(t, s, true, 1_000)).toBe(false);
    expect(trackLine(t, s, true, 20_000)).toBe(false);
    expect(trackLine(t, s, true, 50_000)).toBe(true);
    expect(t.linesSinceLast).toBe(0);
    expect(trackLine(t, s, true, 60_000)).toBe(false);
  });

  it('desactivado no pausa nunca', () => {
    const t = { linesSinceLast: 10, lastAt: 1 };
    expect(trackLine(t, '今度こそ行ってきます', false, 999_999)).toBe(false);
  });
});
