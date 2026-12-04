/**
 * Cliente mínimo de la YouTube Data API v3 (solo lectura, datos públicos).
 * Costo: videos.list = 1 unidad por llamada (hasta 50 videos). No se usa search (100 unidades).
 */

const API = 'https://www.googleapis.com/youtube/v3';
const PARTS = 'snippet,contentDetails,status,statistics';

export interface ApiVideo {
  id: string;
  snippet: {
    channelId: string;
    channelTitle?: string;
    title: string;
    categoryId?: string;
    publishedAt?: string;
    defaultAudioLanguage?: string;
    liveBroadcastContent?: string;
    thumbnails?: Record<string, { url: string; width?: number; height?: number } | undefined>;
  };
  contentDetails?: {
    duration?: string;
    caption?: string;
    contentRating?: { ytRating?: string };
  };
  status?: {
    embeddable?: boolean;
    privacyStatus?: string;
    madeForKids?: boolean;
  };
  statistics?: { viewCount?: string };
}

export type ApiErrorReason = 'noKey' | 'quota' | 'offline' | 'http';

export class YouTubeApiError extends Error {
  constructor(
    public readonly reason: ApiErrorReason,
    message: string,
  ) {
    super(message);
    this.name = 'YouTubeApiError';
  }
}

function apiKey(): string {
  const key = process.env.EXPO_PUBLIC_YOUTUBE_API_KEY;
  if (!key) throw new YouTubeApiError('noKey', 'Falta EXPO_PUBLIC_YOUTUBE_API_KEY');
  return key;
}

async function list(params: Record<string, string>): Promise<ApiVideo[]> {
  const qs = new URLSearchParams({ ...params, part: PARTS, key: apiKey() });
  let res: Response;
  try {
    res = await fetch(`${API}/videos?${qs.toString()}`);
  } catch {
    throw new YouTubeApiError('offline', 'Sin conexión');
  }
  if (res.ok) {
    const body = (await res.json()) as { items?: ApiVideo[] };
    return body.items ?? [];
  }
  // 404: la categoría no existe para esa región; se trata como lista vacía.
  if (res.status === 404) return [];
  const text = await res.text().catch(() => '');
  if (res.status === 403 && /quota/i.test(text)) throw new YouTubeApiError('quota', 'Cuota diaria agotada');
  throw new YouTubeApiError('http', `YouTube API ${res.status}`);
}

/** Tendencias de Japón para una categoría (1 unidad). */
export function fetchMostPopular(categoryId: string): Promise<ApiVideo[]> {
  return list({ chart: 'mostPopular', regionCode: 'JP', videoCategoryId: categoryId, maxResults: '50', hl: 'ja' });
}

/** Metadatos de videos por ID, en lotes de 50 (1 unidad por lote). */
export async function fetchVideosByIds(ids: readonly string[]): Promise<ApiVideo[]> {
  const out: ApiVideo[] = [];
  for (let i = 0; i < ids.length; i += 50) {
    const batch = ids.slice(i, i + 50);
    out.push(...(await list({ id: batch.join(','), maxResults: '50' })));
  }
  return out;
}
