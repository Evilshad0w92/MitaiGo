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
import { answerCard, deleteMoment, loadReviewQueue, saveMoment } from '../src/study/repo';
import type { VideoRow } from '../src/youtube/filters';

type Param = string | number | null;

function adapter(): SQLiteDatabase {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  for (const sql of MIGRATIONS) db.exec(sql);
  const a = {
    getAllAsync: async (sql: string, ...p: Param[]) => db.prepare(sql).all(...p),
    getFirstAsync: async (sql: string, ...p: Param[]) => db.prepare(sql).get(...p) ?? null,
    runAsync: async (sql: string, ...p: Param[]) => {
      const r = db.prepare(sql).run(...p);
      return { changes: Number(r.changes), lastInsertRowId: Number(r.lastInsertRowid) };
    },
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
    await dismissVideo(
      db,
      all.find((x) => x.id === 'a')!,
      NOW,
    );
    await blockChannel(db, 'C2');
    expect(await loadCandidates(db, NOW)).toHaveLength(0);
  });

  it('borra los datos de la API de más de 30 días, salvo los que tienen momentos', async () => {
    const db = adapter();
    const old = NOW - API_DATA_TTL - 1;
    await upsertVideo(db, row('old', 'C1', { fetched_at: old }));
    await upsertVideo(db, row('kept', 'C1', { fetched_at: old }));
    await upsertVideo(db, row('fresh', 'C1'));
    await db.runAsync("INSERT INTO moments (video_id, start_ms, end_ms, created_at) VALUES ('kept', 0, 1000, 0)");
    await purgeExpired(db, NOW);
    const ids = (await db.getAllAsync<{ id: string }>('SELECT id FROM videos ORDER BY id')).map((r) => r.id);
    expect(ids).toEqual(['fresh', 'kept']);
  });
});

describe('momentos y repaso', () => {
  async function withMoments(n: number) {
    const db = adapter();
    await upsertChannel(db, { id: 'C1', title: 'Canal', origin: 'discovered' });
    await upsertVideo(db, row('a', 'C1'));
    for (let i = 0; i < n; i++) {
      await saveMoment(
        db,
        {
          video: { id: 'a', channelId: 'C1', categoryId: '20' },
          clip: { startMs: i * 10_000, endMs: i * 10_000 + 5_000 },
          term: i === 0 ? ' 食べる ' : '',
          reading: '',
          meaning: '',
        },
        NOW + i,
      );
    }
    return db;
  }

  it('guardar un momento crea su tarjeta, lista para repasar, y sube la afinidad del canal', async () => {
    const db = await withMoments(1);
    const q = await loadReviewQueue(db, NOW + 10, 20);
    expect(q.items).toHaveLength(1);
    expect(q.items[0]).toMatchObject({
      videoId: 'a',
      title: 't-a',
      channelTitle: 'Canal',
      term: '食べる',
      reading: null,
    });
    expect((await loadAffinities(db)).channelAffinity.C1).toBeGreaterThan(0);
  });

  it('responder reprograma la tarjeta y la saca de la cola', async () => {
    const db = await withMoments(1);
    const [item] = (await loadReviewQueue(db, NOW + 10, 20)).items;
    await answerCard(db, item, 4, NOW + 20);
    const q = await loadReviewQueue(db, NOW + 30, 20);
    expect(q.items).toHaveLength(0);
    expect(q.doneToday).toBe(1);
    expect(q.nextDue).toBeGreaterThan(NOW + 86_400_000 / 2);
  });

  it('respeta el tope diario, pero deja terminar las que ya empezaste hoy', async () => {
    const db = await withMoments(3);
    let q = await loadReviewQueue(db, NOW + 10, 2);
    expect(q.items).toHaveLength(2);
    await answerCard(db, q.items[0], 1, NOW + 20); // "Otra vez": vuelve en minutos
    await answerCard(db, q.items[1], 4, NOW + 20);
    q = await loadReviewQueue(db, NOW + 30 * 60_000, 2);
    expect(q.items).toHaveLength(1); // solo la fallada; la tercera espera a mañana
    await answerCard(db, q.items[0], 3, NOW + 30 * 60_000);
    q = await loadReviewQueue(db, NOW + 31 * 60_000, 2);
    expect(q.items).toHaveLength(0);
    expect(q.capped).toBe(true);
  });

  it('borrar un momento borra su tarjeta y su historial', async () => {
    const db = await withMoments(1);
    const [item] = (await loadReviewQueue(db, NOW + 10, 20)).items;
    await answerCard(db, item, 1, NOW + 20);
    await deleteMoment(db, item.momentId);
    const counts = await db.getFirstAsync<{ c: number; r: number }>(
      'SELECT (SELECT COUNT(*) FROM cards) AS c, (SELECT COUNT(*) FROM review_log) AS r',
    );
    expect(counts).toEqual({ c: 0, r: 0 });
  });
});
