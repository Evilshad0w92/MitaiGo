/**
 * Algoritmo del feed (PLAN §3). Funciones puras: sin DB ni red, para poder testearlas.
 * Las afinidades viven en [-1, 1]; 0 = neutral (nunca visto).
 */

export const QUICK_SKIP_S = 8;
export const WATCHED_RATIO = 0.8;
export const EXPLORE_EVERY = 5;
export const MAX_SAME_CHANNEL_RUN = 2;
const DAY = 86_400_000;

export interface Candidate {
  id: string;
  channelId: string;
  categoryId: string | null;
  publishedAt: number | null;
  viewCount: number | null;
  hasCaptions: boolean;
  impressions: number;
  maxRatio: number;
}

export interface RankInput {
  candidates: readonly Candidate[];
  channelAffinity: Readonly<Record<string, number>>;
  categoryAffinity: Readonly<Record<string, number>>;
  preferCaptions: boolean;
  now: number;
  rng: () => number;
  limit?: number;
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const to01 = (a: number) => (clamp(a, -1, 1) + 1) / 2;

export function freshness(publishedAt: number | null, now: number): number {
  if (publishedAt === null) return 0.3;
  return Math.exp(-Math.max(0, now - publishedAt) / (14 * DAY));
}

export function popularity(views: number | null): number {
  if (!views || views <= 0) return 0;
  return clamp(Math.log10(views + 1) / 7, 0, 1);
}

export function score(c: Candidate, input: Omit<RankInput, 'candidates' | 'rng'>): number {
  const ch = to01(input.channelAffinity[c.channelId] ?? 0);
  const cat = to01(c.categoryId ? (input.categoryAffinity[c.categoryId] ?? 0) : 0);
  const base =
    0.45 * ch +
    0.25 * cat +
    0.1 * freshness(c.publishedAt, input.now) +
    0.1 * popularity(c.viewCount) +
    0.1 * (input.preferCaptions && c.hasCaptions ? 1 : 0);
  // Lo que ya se mostró y no se vio pierde peso con cada aparición.
  return base * Math.pow(0.8, c.impressions);
}

/** Un candidato es "exploración" si casi no conoces ni su canal ni su categoría. */
export function isUnexplored(c: Candidate, input: Pick<RankInput, 'channelAffinity' | 'categoryAffinity'>): boolean {
  const ch = input.channelAffinity[c.channelId] ?? 0;
  const cat = c.categoryId ? (input.categoryAffinity[c.categoryId] ?? 0) : 0;
  return Math.abs(ch) < 0.15 && cat < 0.3;
}

export function isEligible(c: Candidate): boolean {
  if (c.maxRatio > WATCHED_RATIO) return false;
  if (c.impressions >= 3 && c.maxRatio < 0.2) return false;
  return true;
}

/**
 * Ordena el feed: mejor puntuación primero, 1 de cada 5 es exploración
 * y nunca más de 2 seguidos del mismo canal (si hay alternativa).
 */
export function rankFeed(input: RankInput): Candidate[] {
  const limit = input.limit ?? 50;
  const pool = input.candidates
    .filter(isEligible)
    .map((c) => ({ c, s: score(c, input) }))
    .sort((a, b) => b.s - a.s);

  const out: Candidate[] = [];
  const blockedChannel = (): string | null => {
    if (out.length < MAX_SAME_CHANNEL_RUN) return null;
    const last = out.slice(-MAX_SAME_CHANNEL_RUN);
    return last.every((x) => x.channelId === last[0].channelId) ? last[0].channelId : null;
  };

  while (out.length < limit && pool.length > 0) {
    const banned = blockedChannel();
    const allowed = (i: number) => pool[i].c.channelId !== banned;
    let pick = -1;

    if ((out.length + 1) % EXPLORE_EVERY === 0) {
      const explore = pool.map((_, i) => i).filter((i) => allowed(i) && isUnexplored(pool[i].c, input));
      if (explore.length > 0) {
        // Al azar entre los 5 mejores no explorados, para variar.
        const top = explore.slice(0, 5);
        pick = top[Math.floor(input.rng() * top.length) % top.length];
      }
    }
    if (pick === -1) {
      for (let i = 0; i < pool.length; i++) {
        if (allowed(i)) {
          pick = i;
          break;
        }
      }
    }
    if (pick === -1) pick = 0; // Solo queda ese canal: mejor repetir que dejar el feed vacío.
    out.push(pool[pick].c);
    pool.splice(pick, 1);
  }
  return out;
}

/**
 * Señal de una vista en [-1, 1]: negativa si lo saltaste rápido o lo descartaste,
 * positiva según cuánto viste.
 */
export function watchSignal(watchedS: number, durationS: number | null, dismissed = false): number {
  if (dismissed) return -1;
  const ratio = durationS && durationS > 0 ? watchedS / durationS : 0;
  if (watchedS < QUICK_SKIP_S && ratio < 0.9) return -0.5;
  const r = durationS && durationS > 0 ? ratio : clamp(watchedS / 300, 0, 1);
  return 0.2 + 0.8 * clamp(r / WATCHED_RATIO, 0, 1);
}

/** Promedio móvil exponencial: lo reciente pesa más. */
export function updateAffinity(prev: number, signal: number, rate = 0.2): number {
  return clamp(prev * (1 - rate) + signal * rate, -1, 1);
}
