import {
  requestRecordingPermissionsAsync,
  RecordingPresets,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
  useAudioRecorder,
} from 'expo-audio';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { MIN_TOUCH, useTheme } from '../ui/theme';

/** Margen de grabación sobre la duración del tramo, para terminar de repetirlo. */
const EXTRA_RECORD_S = 2;

interface Props {
  clipMs: number;
  /** Reproduce el tramo original y se resuelve cuando termina. */
  playOriginal: () => Promise<void>;
}

/**
 * Shadowing: escuchas el tramo, grabas tu voz repitiéndolo y comparas (original y luego tu voz).
 * La grabación se queda en el caché del dispositivo; no se sube a ningún sitio.
 */
export function ShadowingPanel({ clipMs, playOriginal }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [uri, setUri] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [denied, setDenied] = useState(false);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY, (status) => {
    if (!status.isFinished && !status.hasError) return;
    setRecording(false);
    if (status.url) setUri(status.url);
    void setAudioModeAsync({ allowsRecording: false });
  });
  const mine = useAudioPlayer(uri ? { uri } : null);
  const mineStatus = useAudioPlayerStatus(mine);

  const record = async () => {
    const perm = await requestRecordingPermissionsAsync();
    if (!perm.granted) {
      setDenied(true);
      return;
    }
    setDenied(false);
    mine.pause();
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    recorder.record({ forDuration: Math.ceil(clipMs / 1000) + EXTRA_RECORD_S });
    setRecording(true);
  };

  const stop = async () => {
    await recorder.stop();
    setRecording(false);
    if (recorder.uri) setUri(recorder.uri);
    await setAudioModeAsync({ allowsRecording: false });
  };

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
      <Text style={[styles.title, { color: theme.text }]}>{t('shadowing.title')}</Text>
      <Text style={[styles.hint, { color: theme.muted }]}>{t('shadowing.hint')}</Text>
      <View style={styles.row}>
        <Btn label={t('shadowing.original')} onPress={() => void playOriginal()} />
        {recording ? (
          <Btn label={t('shadowing.stop')} onPress={stop} danger />
        ) : (
          <Btn label={t('shadowing.record')} onPress={record} danger />
        )}
      </View>
      <View style={styles.row}>
        <Btn label={t('shadowing.mine')} onPress={playMine} disabled={!uri || recording || mineStatus.playing} />
        <Btn label={t('shadowing.compare')} onPress={compare} disabled={!uri || recording} />
      </View>
      {recording && <Text style={[styles.hint, { color: theme.danger }]}>{t('shadowing.recording')}</Text>}
      {denied && (
        <Text style={[styles.hint, { color: theme.danger }]} onPress={() => Linking.openSettings()}>
          {t('shadowing.denied')}
        </Text>
      )}
    </View>
  );
}

function Btn({
  label,
  onPress,
  disabled,
  danger,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.btn,
        { backgroundColor: theme.bg, borderColor: danger ? theme.danger : theme.border, opacity: disabled ? 0.4 : 1 },
      ]}
    >
      <Text style={[styles.btnText, { color: danger ? theme.danger : theme.text }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 10 },
  title: { fontSize: 16, fontWeight: '700' },
  hint: { fontSize: 13, lineHeight: 19 },
  row: { flexDirection: 'row', gap: 8 },
  btn: {
    flex: 1,
    minHeight: MIN_TOUCH,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  btnText: { fontSize: 15, fontWeight: '600' },
});
