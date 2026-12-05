import type { SQLiteDatabase } from 'expo-sqlite';

import { applySignal, type FeedVideo } from '../feed/repo';
import type { Clip } from './clip';
import { newCard, review, startOfDay, type StudyGrade } from './fsrs';

/** Guardar un momento es la señal más clara de que algo te gusta. */
export const MOMENT_SIGNAL = 1;

export interface MomentInput {
  video: Pick<FeedVideo, 'id' | 'channelId' | 'categoryId'>;
  clip: Clip;
  term: string;
  reading: string;
  meaning: string;
  /** Frase transcrita del momento (opcional). */
  sentence?: string;
}

const clean = (s: string) => (s.trim() === '' ? null : s.trim());

/** Guarda el momento y crea su tarjeta, que se puede repasar desde ya. */
export async function saveMoment(db: SQLiteDatabase, m: MomentInput, now: number): Promise<number> {
  let momentId = 0;
  await db.withTransactionAsync(async () => {
    const res = await db.runAsync(
      'INSERT INTO moments (video_id, start_ms, end_ms, sentence, created_at) VALUES (?, ?, ?, ?, ?)',
      m.video.id,
      Math.round(m.clip.startMs),
      Math.round(m.clip.endMs),
      clean(m.sentence ?? ''),
      now,
    );
    momentId = Number(res.lastInsertRowId);
    const card = newCard(now);
    await db.runAsync(
      `INSERT INTO cards (moment_id, term, reading, meaning, fsrs, due, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      momentId,
      clean(m.term),
      clean(m.reading),
      clean(m.meaning),
      card.fsrs,
      card.due,
      now,
    );
    await applySignal(db, { channelId: m.video.channelId, categoryId: m.video.categoryId }, MOMENT_SIGNAL);
  });
  return momentId;
}

export interface ReviewItem {
  cardId: number;
  momentId: number;
  videoId: string;
  title: string;
  channelTitle: string;
  playable: boolean;
  startMs: number;
  endMs: number;
  term: string | null;
  reading: string | null;
  meaning: string | null;
  sentence: string | null;
  fsrs: string;
  due: number;
}

interface ReviewRow {
  card_id: number;
  moment_id: number;
  video_id: string;
  title: string | null;
  channel_title: string | null;
  playable: number | null;
  start_ms: number;
  end_ms: number;
  term: string | null;
  reading: string | null;
  meaning: string | null;
  sentence: string | null;
  fsrs: string;
  due: number;
}

export interface ReviewQueue {
  items: ReviewItem[];
  /** Tarjetas distintas repasadas hoy. */
  doneToday: number;
  /** Quedan tarjetas pendientes pero ya llegaste al tope diario. */
  capped: boolean;
  /** Próximo repaso pendiente (ms) cuando hoy ya no queda nada, o null si no hay tarjetas. */
  nextDue: number | null;
}

/**
 * Tarjetas que tocan ahora. El tope diario cuenta tarjetas distintas: las que ya empezaste
 * hoy (por ejemplo, las que fallaste y vuelven en 1 minuto) siempre se pueden terminar.
 */
export async function loadReviewQueue(db: SQLiteDatabase, now: number, cap: number): Promise<ReviewQueue> {
  const done = new Set(
    (
      await db.getAllAsync<{ card_id: number }>(
        'SELECT DISTINCT card_id FROM review_log WHERE reviewed_at >= ?',
        startOfDay(now),
      )
    ).map((r) => r.card_id),
  );
  const rows = await db.getAllAsync<ReviewRow>(
    `SELECT c.id AS card_id, m.id AS moment_id, m.video_id, v.title, ch.title AS channel_title, v.playable,
            m.start_ms, m.end_ms, m.sentence, c.term, c.reading, c.meaning, c.fsrs, c.due
     FROM cards c
     JOIN moments m ON m.id = c.moment_id
     LEFT JOIN videos v ON v.id = m.video_id
     LEFT JOIN channels ch ON ch.id = v.channel_id
     WHERE c.due <= ?
     ORDER BY c.due, c.id`,
    now,
  );
  let freeSlots = Math.max(0, cap - done.size);
  const items: ReviewItem[] = [];
  for (const r of rows) {
    if (!done.has(r.card_id)) {
      if (freeSlots === 0) continue;
      freeSlots--;
    }
    items.push({
      cardId: r.card_id,
      momentId: r.moment_id,
      videoId: r.video_id,
      title: r.title ?? '',
      channelTitle: r.channel_title ?? '',
      playable: r.playable !== 0,
      startMs: r.start_ms,
      endMs: r.end_ms,
      term: r.term,
      reading: r.reading,
      meaning: r.meaning,
      sentence: r.sentence,
      fsrs: r.fsrs,
      due: r.due,
    });
  }
  const capped = items.length < rows.length;
  let nextDue: number | null = null;
  if (items.length === 0) {
    if (capped) {
      nextDue = startOfDay(startOfDay(now) + 36 * 3_600_000); // mañana
    } else {
      const row = await db.getFirstAsync<{ due: number | null }>(
        'SELECT MIN(due) AS due FROM cards WHERE due > ?',
        now,
      );
      nextDue = row?.due ?? null;
    }
  }
  return { items, doneToday: done.size, capped, nextDue };
}

export async function answerCard(
  db: SQLiteDatabase,
  item: Pick<ReviewItem, 'cardId' | 'fsrs'>,
  grade: StudyGrade,
  now: number = Date.now(),
): Promise<void> {
  const next = review(item.fsrs, grade, now);
  await db.withTransactionAsync(async () => {
    await db.runAsync('UPDATE cards SET fsrs = ?, due = ? WHERE id = ?', next.fsrs, next.due, item.cardId);
    await db.runAsync(
      'INSERT INTO review_log (card_id, rating, reviewed_at) VALUES (?, ?, ?)',
      item.cardId,
      grade,
      now,
    );
  });
}

/** Borra el momento con su tarjeta y su historial de repaso (ON DELETE CASCADE). */
export async function deleteMoment(db: SQLiteDatabase, momentId: number): Promise<void> {
  await db.runAsync('DELETE FROM moments WHERE id = ?', momentId);
}

export async function countMoments(db: SQLiteDatabase): Promise<number> {
  const row = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM moments');
  return row?.n ?? 0;
}
