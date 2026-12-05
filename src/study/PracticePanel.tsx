import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { SentenceView } from '../lang/SentenceView';
import { useSpeakAttempt } from '../lang/useSpeakAttempt';
import { useSettings } from '../settings/SettingsProvider';
import { MIN_TOUCH, useTheme } from '../ui/theme';

interface Props {
  sentence: string;
  /** Reproduce el tramo original del video y se resuelve al terminar. */
  playOriginal: () => Promise<void>;
  onPrev?: () => void;
  onNext?: () => void;
  onClose?: () => void;
  onSave?: () => void;
  /** Se llama con la puntuación de cada intento. */
  onAttempt?: (score: number) => void;
}

const LEVEL_COLOR = { excellent: '#34C38F', good: '#5FBF8F', close: '#F2A65A', again: '#E5484D' } as const;

/**
 * Práctica de una frase: escuchas el original, mantienes pulsado para decirla, ves tu
 * puntuación y comparas tu voz con el original.
 */
export function PracticePanel({ sentence, playOriginal, onPrev, onNext, onClose, onSave, onAttempt }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { settings } = useSettings();
  const speak = useSpeakAttempt(sentence, settings.nativeLang);
  const uri = speak.attempt?.uri ?? null;
  const mine = useAudioPlayer(uri ? { uri } : null);
  const mineStatus = useAudioPlayerStatus(mine);
  const onAttemptRef = useRef(onAttempt);
  useEffect(() => {
    onAttemptRef.current = onAttempt;
  });
  useEffect(() => {
    if (speak.attempt) onAttemptRef.current?.(speak.attempt.score);
  }, [speak.attempt]);

  const playMine = async () => {
    if (!uri) return;
    await mine.seekTo(0);
    mine.play();
  };
  const compare = async () => {
    mine.pause();
    await playOriginal();
    await playMine();
  };

  return (
    <View style={[styles.box, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <View style={styles.nav}>
        <Icon label="‹" onPress={onPrev} disabled={!onPrev} a11y={t('practice.prev')} />
        <Icon label="›" onPress={onNext} disabled={!onNext} a11y={t('practice.next')} />
        <View style={styles.flex} />
        {onSave && <Icon label="⭐" onPress={onSave} a11y={t('moment.save')} />}
        {onClose && <Icon label="✕" onPress={onClose} a11y={t('practice.close')} />}
      </View>

      <SentenceView sentence={sentence} lang={settings.nativeLang} size={26} underline />

      <View style={styles.actions}>
        <Icon label="🔊" onPress={() => void playOriginal()} a11y={t('practice.original')} big />
        <Icon label="▶🎙" onPress={playMine} disabled={!uri || mineStatus.playing} a11y={t('practice.mine')} big />
        <Icon label="🔊🎙" onPress={compare} disabled={!uri} a11y={t('practice.compare')} big />
      </View>

      {speak.attempt && !speak.listening && (
        <View style={styles.result}>
          <Text style={[styles.score, { color: LEVEL_COLOR[speak.attempt.level] }]}>
            {speak.attempt.score}% {t(`practice.level.${speak.attempt.level}`)}
          </Text>
          <Text style={[styles.said, { color: theme.muted }]}>
            {t('practice.youSaid')} {speak.attempt.said}
          </Text>
        </View>
      )}
      {speak.error && <Text style={[styles.said, { color: theme.danger }]}>{t(`practice.error.${speak.error}`)}</Text>}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('practice.hold')}
        onPressIn={() => void speak.start()}
        onPressOut={speak.stop}
        style={[
          styles.hold,
          { backgroundColor: speak.listening ? theme.primary : theme.bg, borderColor: theme.border },
        ]}
      >
        <Text style={styles.holdIcon}>🎙</Text>
        <Text style={[styles.holdText, { color: speak.listening ? theme.onPrimary : theme.text }]}>
          {speak.listening ? t('practice.listening') : t('practice.hold')}
        </Text>
      </Pressable>
    </View>
  );
}

function Icon({
  label,
  onPress,
  disabled,
  a11y,
  big,
}: {
  label: string;
  onPress?: () => void;
  disabled?: boolean;
  a11y: string;
  big?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      disabled={disabled}
      onPress={onPress}
      style={[styles.icon, big && styles.iconBig, { opacity: disabled ? 0.35 : 1, borderColor: theme.border }]}
    >
      <Text style={[styles.iconText, big && styles.iconTextBig, { color: theme.text }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderRadius: 16, padding: 14, gap: 14 },
  nav: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  flex: { flex: 1 },
  actions: { flexDirection: 'row', justifyContent: 'space-around' },
  icon: {
    minWidth: MIN_TOUCH,
    minHeight: MIN_TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
  },
  iconBig: { minWidth: 72, minHeight: 52, borderWidth: 1, borderRadius: 14 },
  iconText: { fontSize: 22 },
  iconTextBig: { fontSize: 20 },
  result: { alignItems: 'center', gap: 4 },
  score: { fontSize: 26, fontWeight: '800' },
  said: { fontSize: 14, textAlign: 'center' },
  hold: { minHeight: 72, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  holdIcon: { fontSize: 26 },
  holdText: { fontSize: 16, fontWeight: '700' },
});
