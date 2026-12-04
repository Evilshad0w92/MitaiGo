/**
 * @jest-environment node
 */
// Ejecuta las migraciones reales contra SQLite (node:sqlite) para validar el SQL.
import { DatabaseSync } from 'node:sqlite';

import { MIGRATIONS, USER_TABLES } from '../src/db/migrations';

describe('migraciones', () => {
  it('el SQL de todas las migraciones es válido y crea todas las tablas', () => {
    const db = new DatabaseSync(':memory:');
    for (const sql of MIGRATIONS) db.exec(sql);
    const tables = (db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[])
      .map((r) => r.name)
      .sort();
    expect(tables).toEqual([...USER_TABLES].sort());
  });

  it('las restricciones CHECK rechazan valores inválidos', () => {
    const db = new DatabaseSync(':memory:');
    for (const sql of MIGRATIONS) db.exec(sql);
    expect(() =>
      db.exec("INSERT INTO videos (id, channel_id, title, source, fetched_at) VALUES ('a','c','t','hack',0)"),
    ).toThrow();
    expect(() => db.exec("INSERT INTO channels (id, origin) VALUES ('c','otro')")).toThrow();
  });

  it('borrar un momento borra sus tarjetas (ON DELETE CASCADE)', () => {
    const db = new DatabaseSync(':memory:');
    db.exec('PRAGMA foreign_keys = ON');
    for (const sql of MIGRATIONS) db.exec(sql);
    db.exec("INSERT INTO moments (id, video_id, start_ms, end_ms, created_at) VALUES (1,'v',0,1000,0)");
    db.exec("INSERT INTO cards (moment_id, fsrs, due, created_at) VALUES (1,'{}',0,0)");
    db.exec('DELETE FROM moments WHERE id = 1');
    expect((db.prepare('SELECT COUNT(*) AS n FROM cards').get() as { n: number }).n).toBe(0);
  });
});
