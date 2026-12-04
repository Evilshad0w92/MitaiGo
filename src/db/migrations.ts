import type { SQLiteDatabase } from 'expo-sqlite';

/**
 * Esquema según PLAN.md §6. Cada entrada de MIGRATIONS lleva la base de datos
 * de la versión i a la i+1. Nunca edites una migración ya publicada: agrega una nueva.
 */
export const MIGRATIONS: readonly string[] = [
  `
  CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);

  CREATE TABLE channels (
    id TEXT PRIMARY KEY,
    title TEXT,
    origin TEXT NOT NULL CHECK (origin IN ('seed','discovered')),
    interest TEXT,
    affinity REAL NOT NULL DEFAULT 0,
    blocked INTEGER NOT NULL DEFAULT 0,
    rss_checked_at INTEGER
  );

  CREATE TABLE videos (
    id TEXT PRIMARY KEY,
    channel_id TEXT NOT NULL,
    title TEXT NOT NULL,
    category_id TEXT,
    duration_s INTEGER,
    has_captions INTEGER,
    view_count INTEGER,
    audio_lang TEXT,
    published_at INTEGER,
    thumbnail_url TEXT,
    source TEXT NOT NULL CHECK (source IN ('trend','rss')),
    playable INTEGER NOT NULL DEFAULT 1,
    fetched_at INTEGER NOT NULL
  );
  CREATE INDEX idx_videos_fetched ON videos(fetched_at);

  CREATE TABLE category_affinity (
    category_id TEXT PRIMARY KEY,
    affinity REAL NOT NULL DEFAULT 0
  );

  CREATE TABLE video_stats (
    video_id TEXT PRIMARY KEY,
    impressions INTEGER NOT NULL DEFAULT 0,
    watched_s INTEGER NOT NULL DEFAULT 0,
    max_ratio REAL NOT NULL DEFAULT 0,
    quick_skips INTEGER NOT NULL DEFAULT 0,
    dismissed INTEGER NOT NULL DEFAULT 0,
    last_seen_at INTEGER
  );

  CREATE TABLE moments (
    id INTEGER PRIMARY KEY,
    video_id TEXT NOT NULL,
    start_ms INTEGER NOT NULL,
    end_ms INTEGER NOT NULL,
    sentence TEXT,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE cards (
    id INTEGER PRIMARY KEY,
    moment_id INTEGER NOT NULL REFERENCES moments(id) ON DELETE CASCADE,
    term TEXT,
    reading TEXT,
    meaning TEXT,
    fsrs TEXT NOT NULL,
    due INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX idx_cards_due ON cards(due);

  CREATE TABLE review_log (
    id INTEGER PRIMARY KEY,
    card_id INTEGER NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
    rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 4),
    reviewed_at INTEGER NOT NULL
  );

  CREATE TABLE watch_log (
    day TEXT PRIMARY KEY,
    seconds INTEGER NOT NULL
  );
  `,
];

/** Tablas con datos del usuario; se vacían con "Borrar todos mis datos". */
export const USER_TABLES = [
  'review_log',
  'cards',
  'moments',
  'video_stats',
  'category_affinity',
  'videos',
  'channels',
  'watch_log',
  'settings',
] as const;

export async function migrateDbIfNeeded(db: SQLiteDatabase): Promise<void> {
  // journal_mode no puede cambiarse dentro de una transacción.
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const current = row?.user_version ?? 0;
  for (let v = current; v < MIGRATIONS.length; v++) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(MIGRATIONS[v]);
      await db.execAsync(`PRAGMA user_version = ${v + 1}`);
    });
  }
}
