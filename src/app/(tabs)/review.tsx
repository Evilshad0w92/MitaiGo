import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';

import { useSettings } from '../../settings/SettingsProvider';
import { formatInterval } from '../../study/fsrs';
import { loadReviewQueue, type ReviewQueue } from '../../study/repo';
import { ReviewCard } from '../../study/ReviewCard';
import { useTheme } from '../../ui/theme';

/** Si la próxima tarjeta vuelve pronto (pasos de aprendizaje), la pantalla se recarga sola. */
const AUTO_RELOAD_WITHIN_MS = 15 * 60_000;

export default function Review() {
  const { t } = useTranslation();
  const theme = useTheme();
  const db = useSQLiteContext();
  const { settings } = useSettings();
  const [queue, setQueue] = useState<(ReviewQueue & { loadedAt: number }) | null>(null);
  const [width, setWidth] = useState(0);
  const cap = settings.dailyReviewCap;

  const reload = useCallback(async () => {
    const now = Date.now();
    setQueue({ ...(await loadReviewQueue(db, now, cap)), loadedAt: now });
  }, [db, cap]);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  const nextDue = queue?.items.length === 0 ? queue.nextDue : null;
  useEffect(() => {
    if (nextDue === null || queue?.capped) return;
    const wait = nextDue - Date.now();
    if (wait > AUTO_RELOAD_WITHIN_MS) return;
    const id = setTimeout(() => void reload(), Math.max(0, wait) + 500);
    return () => clearTimeout(id);
  }, [nextDue, queue?.capped, reload]);

  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);

  let body: React.ReactNode;
  if (!queue || width === 0) {
    body = <ActivityIndicator color={theme.primary} size="large" style={styles.center} />;
  } else if (queue.items.length === 0) {
    let msg: string;
    if (queue.capped) msg = t('review.capped', { count: cap });
    else if (queue.nextDue === null) msg = t('review.noCards');
    else msg = t('review.allDone', { when: formatInterval(queue.nextDue - queue.loadedAt) });
    body = (
      <View style={styles.center}>
        <Text style={styles.big}>{queue.nextDue === null ? '⭐' : '✓'}</Text>
        <Text style={[styles.msg, { color: theme.text }]}>{msg}</Text>
      </View>
    );
  } else {
    const item = queue.items[0];
    body = (
      <ReviewCard
        key={`${item.cardId}-${item.due}`}
        item={item}
        width={width}
        left={queue.items.length}
        doneToday={queue.doneToday}
        onDone={reload}
      />
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: theme.bg }]} onLayout={onLayout}>
      {body}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 32 },
  big: { fontSize: 48 },
  msg: { fontSize: 16, textAlign: 'center', lineHeight: 24 },
});
