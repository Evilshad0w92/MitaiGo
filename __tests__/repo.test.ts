/**
 * @jest-environment node
 */
// Prueba el SQL real del repositorio del feed contra SQLite (node:sqlite).
import { DatabaseSync } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';

import { MIGRATIONS } from '../src/db/migrations';
import {
  API_DATA_TTL,
  blockChannel,
  dismissVideo,
  loadAffinities,
  loadCandidates,
  purgeExpired,
  recordView,
  upsertChannel,
  upsertVideo,
} from '../src/feed/repo';
import type { VideoRow } from '../src/youtube/filters';

type Param = string | number | null;

function adapter(): SQLiteDatabase {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  for (const sql of MIGRATIONS) db.exec(sql);
  const a = {
    getAllAsync: async (sql: string, ...p: Param[]) => db.prepare(sql).all(...p),
    getFirstAsync: async (sql: string, ...p: Param[]) => db.prepare(sql).get(...p) ?? null,
    runAsync: async (sql: string, ...p: Param[]) => db.prepare(sql).run(...p),
    withTransactionAsync: async (fn: () => Promise<void>) => {
      db.exec('BEGIN');
      try {
        await fn();
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
  };
  return a as unknown as SQLiteDatabase;
}

const NOW = Date.UTC(2026, 11, 4, 12);

function row(id: string, channel: string, over: Partial<VideoRow> = {}): VideoRow {
  return {
    id,
    channel_id: channel,
    title: `t-${id}`,
    category_id: '20',
    duration_s: 600,
    has_captions: 1,
    view_count: 100,
    audio_lang: 'ja',
    published_at: NOW,
    thumbnail_url: null,
    source: 'trend',
    playable: 1,
    fetched_at: NOW,
    ...over,
  };
}

describe('repositorio del feed', () => {
  it('guarda videos y canales, y los devuelve como candidatos', async () => {
    const db = adapter();
    await upsertChannel(db, { id: 'C1', title: 'Canal', origin: 'discovered' });
    await upsertVideo(db, row('a', 'C1'));
    await upsertVideo(db, row('a', 'C1', { title: 'nuevo' })); // upsert, no duplica
    const c = await loadCandidates(db, NOW);
    expect(c).toHaveLength(1);
    expect(c[0]).toMatchObject({ id: 'a', title: 'nuevo', channelTitle: 'Canal', hasCaptions: true, impressions: 0 });
  });

  it('un canal semilla sigue siendo semilla aunque aparezca en tendencias', async () => {
    const db = adapter();
    await upsertChannel(db, { id: 'S', title: 'Semilla', origin: 'seed', interest: 'learners', affinity: 0.3 });
    await upsertChannel(db, { id: 'S', title: null, origin: 'discovered' });
    const r = (await db.getFirstAsync<{ origin: string; title: string; affinity: number }>(
      'SELECT origin, title, affinity FROM channels WHERE id = ?',
      'S',
    ))!;
    expect(r).toEqual({ origin: 'seed', title: 'Semilla', affinity: 0.3 });
  });

  it('registrar una vista suma estadísticas, horas y afinidad', async () => {
    const db = adapter();
    await upsertChannel(db, { id: 'C1', title: 'x', origin: 'discovered' });
    await upsertVideo(db, row('a', 'C1'));
    const [v] = await loadCandidates(db, NOW);
    await recordView(db, v, 500, NOW);
    await recordView(db, v, 30, NOW);
    const s = (await db.getFirstAsync<{ impressions: number; watched_s: number; max_ratio: number }>(
      'SELECT impressions, watched_s, max_ratio FROM video_stats WHERE video_id = ?',
      'a',
    ))!;
    expect(s.impressions).toBe(2);
    expect(s.watched_s).toBe(530);
    expect(s.max_ratio).toBeCloseTo(500 / 600);
    const log = await db.getAllAsync<{ seconds: number }>('SELECT seconds FROM watch_log');
    expect(log[0].seconds).toBe(530);
    const aff = await loadAffinities(db);
    expect(aff.channelAffinity.C1).toBeGreaterThan(0);
    expect(aff.categoryAffinity['20']).toBeGreaterThan(0);
  });

  it('descartar o bloquear saca los videos del feed', async () => {
    const db = adapter();
    await upsertChannel(db, { id: 'C1', title: 'x', origin: 'discovered' });
    await upsertChannel(db, { id: 'C2', title: 'y', origin: 'discovered' });
    await upsertVideo(db, row('a', 'C1'));
    await upsertVideo(db, row('b', 'C2'));
    await upsertVideo(db, row('c', 'C2'));
    const all = await loadCandidates(db, NOW);
    await dismissVideo(db, all.find((x) => x.id === 'a')!, NOW);
    await blockChannel(db, 'C2');
    expect(await loadCandidates(db, NOW)).toHaveLength(0);
  });

  it('borra los datos de la API de más de 30 días, salvo los que tienen momentos', async () => {
    const db = adapter();
    const old = NOW - API_DATA_TTL - 1;
    await upsertVideo(db, row('old', 'C1', { fetched_at: old }));
    await upsertVideo(db, row('kept', 'C1', { fetched_at: old }));
    await upsertVideo(db, row('fresh', 'C1'));
    await db.runAsync(
      "INSERT INTO moments (video_id, start_ms, end_ms, created_at) VALUES ('kept', 0, 1000, 0)",
    );
    await purgeExpired(db, NOW);
    const ids = (await db.getAllAsync<{ id: string }>('SELECT id FROM videos ORDER BY id')).map((r) => r.id);
    expect(ids).toEqual(['fresh', 'kept']);
  });
});
