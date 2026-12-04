import type { SQLiteDatabase } from 'expo-sqlite';

import type { VideoRow } from '../youtube/filters';
import { updateAffinity, watchSignal, type Candidate } from './ranker';

const DAY = 86_400_000;
/** Política III.E.4.d: los datos de la API se guardan como máximo 30 días. */
export const API_DATA_TTL = 30 * DAY;
/** Los videos con momentos se vuelven a pedir antes de caducar. */
export const API_DATA_REFRESH_AFTER = 25 * DAY;

export interface FeedVideo extends Candidate {
  title: string;
  channelTitle: string;
  durationS: number | null;
  thumbnailUrl: string | null;
}

export async function getMeta(db: SQLiteDatabase, key: string): Promise<string | null> {
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', key);
  return row?.value ?? null;
}

export async function setMeta(db: SQLiteDatabase, key: string, value: string): Promise<void> {
  await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', key, value);
}

export async function upsertChannel(
  db: SQLiteDatabase,
  c: { id: string; title: string | null; origin: 'seed' | 'discovered'; interest?: string | null; affinity?: number },
): Promise<void> {
  await db.runAsync(
    `INSERT INTO channels (id, title, origin, interest, affinity) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET title = COALESCE(excluded.title, channels.title),
       origin = CASE WHEN channels.origin = 'seed' THEN 'seed' ELSE excluded.origin END,
       interest = COALESCE(channels.interest, excluded.interest)`,
    c.id,
    c.title,
    c.origin,
    c.interest ?? null,
    c.affinity ?? 0,
  );
}

export async function upsertVideo(db: SQLiteDatabase, v: VideoRow): Promise<void> {
  await db.runAsync(
    `INSERT INTO videos (id, channel_id, title, category_id, duration_s, has_captions, view_count, audio_lang,
       published_at, thumbnail_url, source, playable, fetched_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET channel_id = excluded.channel_id, title = excluded.title,
       category_id = excluded.category_id, duration_s = excluded.duration_s, has_captions = excluded.has_captions,
       view_count = excluded.view_count, audio_lang = excluded.audio_lang, published_at = excluded.published_at,
       thumbnail_url = excluded.thumbnail_url, fetched_at = excluded.fetched_at`,
    v.id,
    v.channel_id,
    v.title,
    v.category_id,
    v.duration_s,
    v.has_captions,
    v.view_count,
    v.audio_lang,
    v.published_at,
    v.thumbnail_url,
    v.source,
    v.playable,
    v.fetched_at,
  );
}

/** Arranque en frío: los intereses elegidos empiezan con el mismo peso positivo. */
export async function seedCategoryAffinity(db: SQLiteDatabase, categoryIds: readonly string[]): Promise<void> {
  for (const id of categoryIds) {
    await db.runAsync('INSERT OR IGNORE INTO category_affinity (category_id, affinity) VALUES (?, 0.5)', id);
  }
}

/** Borra los datos de la API caducados (salvo los videos con momentos guardados). */
export async function purgeExpired(db: SQLiteDatabase, now: number): Promise<void> {
  await db.runAsync(
    'DELETE FROM videos WHERE fetched_at < ? AND id NOT IN (SELECT video_id FROM moments)',
    now - API_DATA_TTL,
  );
}

/** IDs de videos con momentos cuyos datos hay que volver a pedir. */
export async function staleMomentVideoIds(db: SQLiteDatabase, now: number): Promise<string[]> {
  const rows = await db.getAllAsync<{ id: string }>(
    'SELECT id FROM videos WHERE fetched_at < ? AND id IN (SELECT video_id FROM moments)',
    now - API_DATA_REFRESH_AFTER,
  );
  return rows.map((r) => r.id);
}

export async function freshVideoIds(db: SQLiteDatabase, now: number): Promise<Set<string>> {
  const rows = await db.getAllAsync<{ id: string }>(
    'SELECT id FROM videos WHERE fetched_at >= ?',
    now - API_DATA_REFRESH_AFTER,
  );
  return new Set(rows.map((r) => r.id));
}

export async function followedChannels(db: SQLiteDatabase, seedIds: readonly string[]): Promise<string[]> {
  const rows = await db.getAllAsync<{ id: string }>(
    `SELECT id FROM channels WHERE blocked = 0 AND origin = 'discovered' AND affinity > 0.3`,
  );
  const blocked = new Set(
    (await db.getAllAsync<{ id: string }>('SELECT id FROM channels WHERE blocked = 1')).map((r) => r.id),
  );
  return [...new Set([...seedIds.filter((id) => !blocked.has(id)), ...rows.map((r) => r.id)])];
}

interface CandidateRow {
  id: string;
  channel_id: string;
  category_id: string | null;
  published_at: number | null;
  view_count: number | null;
  has_captions: number | null;
  impressions: number | null;
  max_ratio: number | null;
  title: string;
  channel_title: string | null;
  duration_s: number | null;
  thumbnail_url: string | null;
}

export async function loadCandidates(db: SQLiteDatabase, now: number): Promise<FeedVideo[]> {
  const rows = await db.getAllAsync<CandidateRow>(
    `SELECT v.id, v.channel_id, v.category_id, v.published_at, v.view_count, v.has_captions, v.title,
            v.duration_s, v.thumbnail_url, c.title AS channel_title, s.impressions, s.max_ratio
     FROM videos v
     LEFT JOIN channels c ON c.id = v.channel_id
     LEFT JOIN video_stats s ON s.video_id = v.id
     WHERE v.playable = 1 AND v.fetched_at >= ?
       AND COALESCE(c.blocked, 0) = 0 AND COALESCE(s.dismissed, 0) = 0`,
    now - API_DATA_TTL,
  );
  return rows.map((r) => ({
    id: r.id,
    channelId: r.channel_id,
    categoryId: r.category_id,
    publishedAt: r.published_at,
    viewCount: r.view_count,
    hasCaptions: r.has_captions === 1,
    impressions: r.impressions ?? 0,
    maxRatio: r.max_ratio ?? 0,
    title: r.title,
    channelTitle: r.channel_title ?? '',
    durationS: r.duration_s,
    thumbnailUrl: r.thumbnail_url,
  }));
}

export async function loadAffinities(db: SQLiteDatabase) {
  const ch = await db.getAllAsync<{ id: string; affinity: number }>('SELECT id, affinity FROM channels');
  const cat = await db.getAllAsync<{ category_id: string; affinity: number }>(
    'SELECT category_id, affinity FROM category_affinity',
  );
  return {
    channelAffinity: Object.fromEntries(ch.map((r) => [r.id, r.affinity])) as Record<string, number>,
    categoryAffinity: Object.fromEntries(cat.map((r) => [r.category_id, r.affinity])) as Record<string, number>,
  };
}

function today(now: number): string {
  const d = new Date(now);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

export async function applySignal(db: SQLiteDatabase, v: Pick<FeedVideo, 'channelId' | 'categoryId'>, signal: number) {
  const ch = await db.getFirstAsync<{ affinity: number }>('SELECT affinity FROM channels WHERE id = ?', v.channelId);
  await db.runAsync(
    'UPDATE channels SET affinity = ? WHERE id = ?',
    updateAffinity(ch?.affinity ?? 0, signal),
    v.channelId,
  );
  if (v.categoryId) {
    const cat = await db.getFirstAsync<{ affinity: number }>(
      'SELECT affinity FROM category_affinity WHERE category_id = ?',
      v.categoryId,
    );
    await db.runAsync(
      'INSERT OR REPLACE INTO category_affinity (category_id, affinity) VALUES (?, ?)',
      v.categoryId,
      updateAffinity(cat?.affinity ?? 0, signal, 0.1),
    );
  }
}

/** Registra que viste (o saltaste) un video y ajusta las afinidades. */
export async function recordView(db: SQLiteDatabase, v: FeedVideo, watchedS: number, now: number): Promise<void> {
  const secs = Math.max(0, Math.round(watchedS));
  const ratio = v.durationS && v.durationS > 0 ? Math.min(1, secs / v.durationS) : 0;
  const quick = watchSignal(secs, v.durationS) < 0 ? 1 : 0;
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO video_stats (video_id, impressions, watched_s, max_ratio, quick_skips, last_seen_at)
       VALUES (?, 1, ?, ?, ?, ?)
       ON CONFLICT(video_id) DO UPDATE SET impressions = impressions + 1, watched_s = watched_s + excluded.watched_s,
         max_ratio = MAX(max_ratio, excluded.max_ratio), quick_skips = quick_skips + excluded.quick_skips,
         last_seen_at = excluded.last_seen_at`,
      v.id,
      secs,
      ratio,
      quick,
      now,
    );
    await applySignal(db, v, watchSignal(secs, v.durationS));
    if (secs > 0) {
      await db.runAsync(
        `INSERT INTO watch_log (day, seconds) VALUES (?, ?)
         ON CONFLICT(day) DO UPDATE SET seconds = seconds + excluded.seconds`,
        today(now),
        secs,
      );
    }
  });
}

export async function dismissVideo(db: SQLiteDatabase, v: FeedVideo, now: number): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO video_stats (video_id, impressions, dismissed, last_seen_at) VALUES (?, 1, 1, ?)
       ON CONFLICT(video_id) DO UPDATE SET dismissed = 1, last_seen_at = excluded.last_seen_at`,
      v.id,
      now,
    );
    await applySignal(db, v, watchSignal(0, v.durationS, true));
  });
}

export async function blockChannel(db: SQLiteDatabase, channelId: string): Promise<void> {
  await db.runAsync(
    `INSERT INTO channels (id, origin, blocked, affinity) VALUES (?, 'discovered', 1, -1)
     ON CONFLICT(id) DO UPDATE SET blocked = 1, affinity = -1`,
    channelId,
  );
}

export async function markUnplayable(db: SQLiteDatabase, videoId: string): Promise<void> {
  await db.runAsync('UPDATE videos SET playable = 0 WHERE id = ?', videoId);
}
