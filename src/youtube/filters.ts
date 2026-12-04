import type { ApiVideo } from './api';

/** Fila de la tabla `videos` (PLAN §6). */
export interface VideoRow {
  id: string;
  channel_id: string;
  title: string;
  category_id: string | null;
  duration_s: number | null;
  has_captions: number;
  view_count: number | null;
  audio_lang: string | null;
  published_at: number | null;
  thumbnail_url: string | null;
  source: 'trend' | 'rss';
  playable: number;
  fetched_at: number;
}

/** Categorías excluidas siempre: Noticias y política (25). */
export const EXCLUDED_CATEGORIES = new Set(['25']);

/** ISO 8601 (PT1H2M3S, P1DT2H) → segundos. Devuelve null si no se reconoce. */
export function parseIsoDuration(iso: string | undefined): number | null {
  if (!iso) return null;
  const m = iso.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/);
  if (!m) return null;
  const [, d, h, min, s] = m.map((x) => (x ? Number(x) : 0));
  return d * 86400 + h * 3600 + min * 60 + s;
}

export type RejectReason =
  | 'notEmbeddable'
  | 'notPublic'
  | 'ageRestricted'
  | 'madeForKids'
  | 'excludedCategory'
  | 'notJapanese'
  | 'live'
  | 'tooShort';

/**
 * Filtros de seguridad e idioma (PLAN §2). `trustedJapanese` es true si el video
 * viene de un canal semilla o de las tendencias de Japón.
 */
export function rejectReason(v: ApiVideo, trustedJapanese: boolean): RejectReason | null {
  if (v.status?.embeddable !== true) return 'notEmbeddable';
  if (v.status?.privacyStatus !== 'public') return 'notPublic';
  if (v.contentDetails?.contentRating?.ytRating === 'ytAgeRestricted') return 'ageRestricted';
  if (v.status?.madeForKids === true) return 'madeForKids';
  if (v.snippet.categoryId && EXCLUDED_CATEGORIES.has(v.snippet.categoryId)) return 'excludedCategory';
  if (v.snippet.liveBroadcastContent && v.snippet.liveBroadcastContent !== 'none') return 'live';
  const lang = v.snippet.defaultAudioLanguage?.toLowerCase();
  if (lang ? !lang.startsWith('ja') : !trustedJapanese) return 'notJapanese';
  const dur = parseIsoDuration(v.contentDetails?.duration);
  if (dur !== null && dur < 15) return 'tooShort';
  return null;
}

function bestThumb(v: ApiVideo): string | null {
  const t = v.snippet.thumbnails ?? {};
  return (t.high ?? t.medium ?? t.standard ?? t.default)?.url ?? null;
}

/** Convierte un video de la API en fila, o null si no pasa los filtros. */
export function toVideoRow(
  v: ApiVideo,
  source: 'trend' | 'rss',
  trustedJapanese: boolean,
  now: number,
): VideoRow | null {
  if (rejectReason(v, trustedJapanese)) return null;
  const views = Number(v.statistics?.viewCount);
  const published = v.snippet.publishedAt ? Date.parse(v.snippet.publishedAt) : NaN;
  return {
    id: v.id,
    channel_id: v.snippet.channelId,
    title: v.snippet.title,
    category_id: v.snippet.categoryId ?? null,
    duration_s: parseIsoDuration(v.contentDetails?.duration),
    has_captions: v.contentDetails?.caption === 'true' ? 1 : 0,
    view_count: Number.isFinite(views) ? views : null,
    audio_lang: v.snippet.defaultAudioLanguage ?? null,
    published_at: Number.isFinite(published) ? published : null,
    thumbnail_url: bestThumb(v),
    source,
    playable: 1,
    fetched_at: now,
  };
}
