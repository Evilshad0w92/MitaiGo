import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { UiLanguage } from '../settings/model';
import { formatClock } from '../study/clip';
import { MIN_TOUCH, useTheme } from '../ui/theme';
import { SentenceView } from './SentenceView';
import { diagnostics, downloadOfflineJapanese } from './transcribe';
import type { LiveLine, LiveStatus } from './useLiveTranscript';

interface Props {
  lines: LiveLine[];
  partial: string;
  status: LiveStatus;
  /** Nivel del micrófono (−2…10). */
  level: number;
  lastError: string | null;
  onDevice: boolean | null;
  lang: UiLanguage;
  onReplay: (l: LiveLine) => void;
  onPractice: (l: LiveLine) => void;
  onSave: (l: LiveLine) => void;
}

/** Texto en vivo del video: lo que se está oyendo arriba (resaltado) y las frases anteriores debajo. */
export function TranscriptPanel({
  lines,
  partial,
  status,
  level,
  lastError,
  onDevice,
  lang,
  onReplay,
  onPractice,
  onSave,
}: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [diag, setDiag] = useState<string | null>(null);
  const [download, setDownload] = useState<string | null>(null);
  const bars = Math.max(0, Math.min(5, Math.round((level + 2) / 2.4)));
  const newestFirst = [...lines].reverse();

  return (
    <ScrollView style={styles.flex} contentContainerStyle={styles.content} nestedScrollEnabled>
      {status !== 'listening' && status !== 'off' && (
        <Text style={[styles.status, { color: theme.danger }]}>{t(`live.status.${status}`)}</Text>
      )}
      {status === 'listening' && (
        <View style={[styles.card, styles.current, { backgroundColor: theme.surface }]}>
          <Text style={[styles.partial, { color: partial ? theme.text : theme.muted }]}>
            {partial || t('live.listening')}
          </Text>
          <View style={styles.meterRow}>
            {[0, 1, 2, 3, 4].map((b) => (
              <View
                key={b}
                style={[
                  styles.meterBar,
                  { height: 6 + b * 3, backgroundColor: b < bars ? theme.primary : theme.border },
                ]}
              />
            ))}
          </View>
          <Text style={[styles.diag, { color: theme.muted }]} onPress={async () => setDiag(await diagnostics())}>
            🎤 · {onDevice ? t('live.modeDevice') : t('live.modeOnline')}
            {lastError ? ` · ⚠️ ${lastError}` : ''}
          </Text>
          {diag && <Text style={[styles.diag, { color: theme.muted }]}>{diag}</Text>}
          {onDevice === false && Platform.OS === 'android' && (
            <Pressable
              accessibilityRole="button"
              onPress={async () => setDownload(await downloadOfflineJapanese())}
              style={styles.linkBtn}
            >
              <Text style={[styles.link, { color: theme.primary }]}>
                {download ? t('live.downloadStatus', { status: download }) : t('live.download')}
              </Text>
            </Pressable>
          )}
        </View>
      )}
      {newestFirst.map((l) => (
        <View key={l.id} style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <SentenceView sentence={l.text} lang={lang} underline />
          <View style={styles.footer}>
            <Text style={[styles.time, { color: theme.muted }]}>
              {formatClock(l.startS * 1000)} – {formatClock(l.endS * 1000)}
            </Text>
            <View style={styles.flex} />
            <Act label="🔁" onPress={() => onReplay(l)} a11y={t('live.replay')} />
            <Act label="🎙" onPress={() => onPractice(l)} a11y={t('live.practice')} />
            <Act label="⭐" onPress={() => onSave(l)} a11y={t('moment.save')} />
          </View>
        </View>
      ))}
      {status === 'listening' && lines.length === 0 && (
        <Text style={[styles.hint, { color: theme.muted }]}>{t('live.hint')}</Text>
      )}
    </ScrollView>
  );
}

function Act({ label, onPress, a11y }: { label: string; onPress: () => void; a11y: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={a11y} onPress={onPress} style={styles.act}>
      <Text style={styles.actText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: 12, gap: 10 },
  card: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 8 },
  current: { borderWidth: 2, borderColor: '#FFD60A' },
  partial: { fontSize: 20, lineHeight: 28 },
  footer: { flexDirection: 'row', alignItems: 'center' },
  time: { fontSize: 13, fontVariant: ['tabular-nums'] },
  act: { minWidth: MIN_TOUCH, minHeight: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
  actText: { fontSize: 20 },
  status: { fontSize: 14 },
  diag: { fontSize: 12, lineHeight: 17 },
  meterRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 20 },
  meterBar: { width: 6, borderRadius: 2 },
  linkBtn: { minHeight: MIN_TOUCH, justifyContent: 'center' },
  link: { fontSize: 14, fontWeight: '600' },
  hint: { fontSize: 13, textAlign: 'center' },
});
