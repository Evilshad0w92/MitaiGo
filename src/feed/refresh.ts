import type { SQLiteDatabase } from 'expo-sqlite';

import type { Interest } from '../settings/model';
import { fetchMostPopular, fetchVideosByIds, YouTubeApiError, type ApiVideo } from '../youtube/api';
import { toVideoRow } from '../youtube/filters';
import { fetchChannelRss } from '../youtube/rss';
import {
  followedChannels,
  freshVideoIds,
  getMeta,
  loadCandidates,
  purgeExpired,
  seedCategoryAffinity,
  setMeta,
  staleMomentVideoIds,
  upsertChannel,
  upsertVideo,
} from './repo';
import { categoriesFor, SEED_CHANNELS, seedChannelsFor } from './seedChannels';

const REFRESH_EVERY = 3 * 3_600_000;
const MIN_CANDIDATES = 15;
const META_KEY = 'feed_refreshed_at';

export interface RefreshResult {
  skipped: boolean;
  added: number;
  /** Error de la API que impidió traer videos nuevos (el feed sigue con lo guardado). */
  error: YouTubeApiError['reason'] | null;
}

/**
 * Trae videos nuevos de las tendencias de Japón y de los canales seguidos (RSS),
 * los filtra y los guarda. Costo típico: ~5–10 unidades de cuota.
 */
export async function refreshFeed(
  db: SQLiteDatabase,
  interests: readonly Interest[],
  opts: { force?: boolean; now?: number } = {},
): Promise<RefreshResult> {
  const now = opts.now ?? Date.now();
  await purgeExpired(db, now);

  if (!opts.force) {
    const last = Number(await getMeta(db, META_KEY));
    const count = (await loadCandidates(db, now)).filter((c) => c.maxRatio <= 0.8).length;
    if (Number.isFinite(last) && now - last < REFRESH_EVERY && count >= MIN_CANDIDATES) {
      return { skipped: true, added: 0, error: null };
    }
  }

  const seeds = seedChannelsFor(interests);
  for (const s of seeds) {
    await upsertChannel(db, { id: s.id, title: s.title, origin: 'seed', interest: s.interest, affinity: 0.3 });
  }
  const categories = categoriesFor(interests);
  await seedCategoryAffinity(db, categories);

  let error: RefreshResult['error'] = null;
  const noteError = (e: unknown) => {
    if (e instanceof YouTubeApiError) error ??= e.reason;
    else error ??= 'offline';
  };

  // 1) Tendencias de Japón.
  const trends: ApiVideo[] = [];
  const trendResults = await Promise.allSettled(categories.map((c) => fetchMostPopular(c)));
  for (const r of trendResults) {
    if (r.status === 'fulfilled') trends.push(...r.value);
    else noteError(r.reason);
  }

  // 2) Canales seguidos por RSS (sin cuota) + videos con momentos a punto de caducar.
  const channelIds = await followedChannels(
    db,
    seeds.map((s) => s.id),
  );
  const fresh = await freshVideoIds(db, now);
  const rssIds: string[] = [];
  const rssResults = await Promise.allSettled(channelIds.map((id) => fetchChannelRss(id)));
  for (const r of rssResults) {
    if (r.status === 'fulfilled') rssIds.push(...r.value.map((e) => e.videoId).filter((id) => !fresh.has(id)));
  }
  const idsToFetch = [...new Set([...rssIds, ...(await staleMomentVideoIds(db, now))])];
  let rssVideos: ApiVideo[] = [];
  if (idsToFetch.length > 0) {
    try {
      rssVideos = await fetchVideosByIds(idsToFetch);
    } catch (e) {
      noteError(e);
    }
  }

  // 3) Filtrar y guardar.
  const seedIds = new Set(SEED_CHANNELS.map((s) => s.id));
  let added = 0;
  await db.withTransactionAsync(async () => {
    for (const [list, source] of [
      [trends, 'trend'],
      [rssVideos, 'rss'],
    ] as const) {
      for (const v of list) {
        const trusted = source === 'trend' || seedIds.has(v.snippet.channelId);
        const row = toVideoRow(v, source, trusted, now);
        if (!row) continue;
        await upsertChannel(db, { id: row.channel_id, title: v.snippet.channelTitle ?? null, origin: 'discovered' });
        await upsertVideo(db, row);
        added++;
      }
    }
  });

  if (added > 0) await setMeta(db, META_KEY, String(now));
  return { skipped: false, added, error };
}
