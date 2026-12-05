import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';

import { useSettings } from '../settings/SettingsProvider';
import type { MomentDraft } from '../study/SaveMomentSheet';
import { saveMoment } from '../study/repo';
import { rankFeed } from './ranker';
import { refreshFeed, type RefreshResult } from './refresh';
import {
  blockChannel,
  dismissVideo,
  loadAffinities,
  loadCandidates,
  markUnplayable,
  recordView,
  type FeedVideo,
} from './repo';

export interface FeedState {
  items: FeedVideo[];
  loading: boolean;
  refreshing: boolean;
  error: RefreshResult['error'];
}

export function useFeed() {
  const db = useSQLiteContext();
  const { settings } = useSettings();
  const [state, setState] = useState<FeedState>({ items: [], loading: true, refreshing: false, error: null });
  const shown = useRef(new Set<string>());
  const busy = useRef(false);
  // Cambiar el modo (subtítulos) no debe recargar el feed: se lee desde una ref.
  const preferCaptions = useRef(settings.defaultMode !== 'ear');
  useEffect(() => {
    preferCaptions.current = settings.defaultMode !== 'ear';
  }, [settings.defaultMode]);

  const rank = useCallback(
    async (exclude: Set<string>) => {
      const now = Date.now();
      const [candidates, aff] = await Promise.all([loadCandidates(db, now), loadAffinities(db)]);
      const byId = new Map(candidates.map((c) => [c.id, c]));
      const ranked = rankFeed({
        candidates: candidates.filter((c) => !exclude.has(c.id)),
        ...aff,
        preferCaptions: preferCaptions.current,
        now,
        rng: Math.random,
        limit: 30,
      });
      return ranked.map((c) => byId.get(c.id)!);
    },
    [db],
  );

  const load = useCallback(
    async (mode: 'initial' | 'pull' | 'more') => {
      if (busy.current) return;
      busy.current = true;
      if (mode === 'pull') setState((s) => ({ ...s, refreshing: true }));
      try {
        const res = await refreshFeed(db, settings.interests, { force: mode === 'pull' });
        if (mode !== 'more') shown.current = new Set();
        const next = await rank(shown.current);
        next.forEach((v) => shown.current.add(v.id));
        setState((s) => ({
          items: mode === 'more' ? [...s.items, ...next] : next,
          loading: false,
          refreshing: false,
          error: res.error,
        }));
      } catch {
        setState((s) => ({ ...s, loading: false, refreshing: false, error: 'offline' }));
      } finally {
        busy.current = false;
      }
    },
    [db, settings.interests, rank],
  );

  useEffect(() => {
    // Carga de datos al montar: el setState ocurre después de un await.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load('initial');
  }, [load]);

  const remove = (id: string) => setState((s) => ({ ...s, items: s.items.filter((x) => x.id !== id) }));

  return {
    ...state,
    refresh: () => load('pull'),
    loadMore: () => load('more'),
    onViewEnd: (v: FeedVideo, watchedS: number) => recordView(db, v, watchedS, Date.now()).catch(() => {}),
    dismiss: async (v: FeedVideo) => {
      remove(v.id);
      await dismissVideo(db, v, Date.now());
    },
    block: async (v: FeedVideo) => {
      setState((s) => ({ ...s, items: s.items.filter((x) => x.channelId !== v.channelId) }));
      await blockChannel(db, v.channelId);
    },
    saveMoment: async (v: FeedVideo, d: MomentDraft) => {
      await saveMoment(db, { video: v, ...d }, Date.now());
    },
    unplayable: async (v: FeedVideo) => {
      remove(v.id);
      await markUnplayable(db, v.id);
    },
  };
}
