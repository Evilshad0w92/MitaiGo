/** Tramos de video ("momentos"): lógica pura, en milisegundos. */

export interface Clip {
  startMs: number;
  endMs: number;
}

/** Al tocar ⭐, lo que acabas de oír: unos segundos antes y un poco después. */
export const BEFORE_MS = 6_000;
export const AFTER_MS = 1_500;
export const MIN_CLIP_MS = 1_000;
export const MAX_CLIP_MS = 30_000;

function clampEnd(ms: number, durationS: number | null): number {
  return durationS && durationS > 0 ? Math.min(ms, durationS * 1000) : ms;
}

export function clipAround(atS: number, durationS: number | null): Clip {
  const at = Math.max(0, Math.round(atS * 1000));
  const startMs = Math.max(0, at - BEFORE_MS);
  const endMs = Math.max(startMs + MIN_CLIP_MS, clampEnd(at + AFTER_MS, durationS));
  return { startMs, endMs };
}

/** Mueve el inicio o el final, manteniendo el tramo entre 1 s y 30 s y dentro del video. */
export function adjustClip(c: Clip, edge: 'start' | 'end', deltaMs: number, durationS: number | null): Clip {
  if (edge === 'start') {
    const lo = Math.max(0, c.endMs - MAX_CLIP_MS);
    const startMs = Math.min(Math.max(lo, c.startMs + deltaMs), c.endMs - MIN_CLIP_MS);
    return { startMs, endMs: c.endMs };
  }
  const hi = clampEnd(c.startMs + MAX_CLIP_MS, durationS);
  const endMs = Math.max(Math.min(hi, c.endMs + deltaMs), c.startMs + MIN_CLIP_MS);
  return { startMs: c.startMs, endMs };
}

/** 83_400 → "1:23" */
export function formatClock(ms: number): string {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}
