import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { formatDuration } from '../../feed/FeedItem';
import { fetchCommonsVideos, HEADERS, type CommonsVideo } from '../../read/commons';
import { remember } from '../../read/selected';
import { canTranscribeVideos } from '../../read/transcript';
import { Button } from '../../ui/components';
import { useTheme } from '../../ui/theme';

/** Pestaña "Leer": videos en japonés con licencia libre (Wikimedia Commons) para leer y practicar. */
export default function Read() {
  const { t } = useTranslation();
  const theme = useTheme();
  const [items, setItems] = useState<CommonsVideo[]>([]);
  const [subs, setSubs] = useState<Set<string>>(new Set());
  const [next, setNext] = useState<number | null>(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const busy = useRef(false);
  const transcribable = canTranscribeVideos();

  const load = useCallback(async (offset: number) => {
    if (busy.current) return;
    busy.current = true;
    setLoading(true);
    try {
      const page = await fetchCommonsVideos(offset);
      remember(page.items, page.withSubtitles);
      setItems((prev) => {
        const base = offset === 0 ? [] : prev;
        const seen = new Set(base.map((v) => v.name));
        return [...base, ...page.items.filter((v) => !seen.has(v.name))];
      });
      setSubs((prev) => new Set([...prev, ...page.withSubtitles]));
      setNext(page.nextOffset);
      setError(false);
    } catch (e) {
      console.warn('Commons', e);
      setError(true);
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Carga inicial; el setState ocurre después de la petición.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load(0);
  }, [load]);

  const badge = (v: CommonsVideo) =>
    subs.has(v.name) ? t('read.badgeSubs') : transcribable ? t('read.badgeTranscribe') : t('read.badgeListen');

  if (items.length === 0) {
    return (
      <View style={[styles.center, { backgroundColor: theme.bg }]}>
        {loading ? (
          <ActivityIndicator color={theme.primary} size="large" />
        ) : (
          <>
            <Text style={[styles.msg, { color: theme.text }]}>{error ? t('read.error') : t('read.empty')}</Text>
            <Button label={t('feed.retry')} onPress={() => void load(0)} />
          </>
        )}
      </View>
    );
  }

  return (
    <FlatList
      style={{ backgroundColor: theme.bg }}
      contentContainerStyle={styles.list}
      data={items}
      keyExtractor={(v) => v.name}
      ListHeaderComponent={<Text style={[styles.intro, { color: theme.muted }]}>{t('read.intro')}</Text>}
      renderItem={({ item }) => (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push({ pathname: '/read/[name]', params: { name: item.name } })}
          style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}
        >
          {item.thumbUrl ? (
            <Image source={{ uri: item.thumbUrl, headers: HEADERS }} style={styles.thumb} />
          ) : (
            <View style={styles.thumb} />
          )}
          <View style={styles.cardBody}>
            <Text style={[styles.title, { color: theme.text }]} numberOfLines={2}>
              {item.title}
            </Text>
            <Text style={[styles.meta, { color: theme.primary }]}>
              {formatDuration(item.durationS)} · {badge(item)}
            </Text>
            <Text style={[styles.meta, { color: theme.muted }]} numberOfLines={1}>
              {item.license} · {item.author}
            </Text>
          </View>
        </Pressable>
      )}
      onEndReached={() => next !== null && void load(next)}
      onEndReachedThreshold={1.5}
      ListFooterComponent={loading ? <ActivityIndicator color={theme.primary} style={styles.footer} /> : undefined}
    />
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  msg: { fontSize: 16, textAlign: 'center', lineHeight: 24 },
  list: { padding: 12, gap: 10 },
  intro: { fontSize: 13, lineHeight: 19, marginBottom: 4 },
  card: { flexDirection: 'row', borderWidth: 1, borderRadius: 14, overflow: 'hidden' },
  thumb: { width: 140, height: 79, backgroundColor: '#000' },
  cardBody: { flex: 1, padding: 10, gap: 3 },
  title: { fontSize: 15, fontWeight: '700', lineHeight: 20 },
  meta: { fontSize: 12 },
  footer: { margin: 16 },
});
