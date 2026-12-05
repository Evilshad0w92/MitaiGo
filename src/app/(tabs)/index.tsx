import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';

import { FeedItem } from '../../feed/FeedItem';
import { canTranscribe } from '../../lang/transcribe';
import type { FeedVideo } from '../../feed/repo';
import { useFeed } from '../../feed/useFeed';
import { useSettings } from '../../settings/SettingsProvider';
import { Button } from '../../ui/components';
import { useTheme } from '../../ui/theme';

// Se reproduce el video visible en más del 50 % de la pantalla.
const VIEWABILITY = { itemVisiblePercentThreshold: 50 };
type Visible = { item: FeedVideo | null; isViewable: boolean };

export default function ForYou() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { settings, update } = useSettings();
  const feed = useFeed();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [activeId, setActiveId] = useState<string | null>(null);
  // Texto en vivo: activado por defecto si el teléfono tiene reconocimiento de voz.
  const [live, setLive] = useState(() => canTranscribe());
  // Pausa para practicar: activada por defecto junto con el texto en vivo.
  const [drill, setDrill] = useState(true);
  const list = useRef<FlatList<FeedVideo>>(null);
  // Al cambiar de pestaña el video se detiene (el reproductor se desmonta).
  const [focused, setFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize({ width, height });
  };

  // FlatList exige que este callback no cambie entre renders.
  const [onViewable] = useState(() => ({ viewableItems }: { viewableItems: Visible[] }) => {
    const first = viewableItems.find((v) => v.isViewable);
    if (first?.item) setActiveId(first.item.id);
  });

  const captions = settings.defaultMode !== 'ear';
  const toggleCaptions = useCallback(() => update({ defaultMode: captions ? 'ear' : 'read' }), [captions, update]);

  const unplayable = (v: FeedVideo) => {
    // Salta solo al siguiente si el video no se puede reproducir aquí.
    const idx = feed.items.findIndex((x) => x.id === v.id);
    feed.unplayable(v);
    const next = feed.items[idx + 1];
    if (next) setActiveId(next.id);
  };

  let body: React.ReactNode;
  if (feed.loading || size.height === 0) {
    body = (
      <View style={styles.center}>
        <ActivityIndicator color={theme.primary} size="large" />
        <Text style={[styles.msg, { color: theme.muted }]}>{t('feed.loading')}</Text>
      </View>
    );
  } else if (feed.items.length === 0) {
    const msg = feed.error ? t(`feed.error.${feed.error}`) : t('feed.empty');
    body = (
      <View style={styles.center}>
        <Text style={[styles.msg, { color: theme.text }]}>{msg}</Text>
        <Button label={t('feed.retry')} onPress={feed.refresh} />
      </View>
    );
  } else {
    body = (
      <FlatList
        ref={list}
        data={feed.items}
        keyExtractor={(v) => v.id}
        renderItem={({ item }) => (
          <FeedItem
            video={item}
            active={focused && item.id === (activeId ?? feed.items[0]?.id)}
            width={size.width}
            height={size.height}
            captions={captions}
            onToggleCaptions={toggleCaptions}
            onViewEnd={feed.onViewEnd}
            onDismiss={feed.dismiss}
            onBlock={feed.block}
            onUnplayable={unplayable}
            onSaveMoment={feed.saveMoment}
            live={live}
            onToggleLive={() => setLive((v) => !v)}
            drill={drill}
            onToggleDrill={() => setDrill((v) => !v)}
          />
        )}
        getItemLayout={(_, index) => ({ length: size.height, offset: size.height * index, index })}
        pagingEnabled
        showsVerticalScrollIndicator={false}
        decelerationRate="fast"
        windowSize={3}
        initialNumToRender={2}
        maxToRenderPerBatch={2}
        viewabilityConfig={VIEWABILITY}
        onViewableItemsChanged={onViewable}
        onEndReached={feed.loadMore}
        onEndReachedThreshold={2}
        refreshControl={
          <RefreshControl refreshing={feed.refreshing} onRefresh={feed.refresh} tintColor={theme.primary} />
        }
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
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  msg: { fontSize: 16, textAlign: 'center', lineHeight: 24 },
});
