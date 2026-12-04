import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { normalizeReading, romaji, type DictEntry } from '../lang/dict';
import { useDictLookup } from '../lang/useDictLookup';
import { useSettings } from '../settings/SettingsProvider';
import { Button } from '../ui/components';
import { MIN_TOUCH, useTheme } from '../ui/theme';
import { adjustClip, formatClock, type Clip } from './clip';

export interface MomentDraft {
  clip: Clip;
  term: string;
  reading: string;
  meaning: string;
}

interface Props {
  initialClip: Clip;
  durationS: number | null;
  onPreview: (c: Clip) => void;
  onCancel: () => void;
  onSave: (d: MomentDraft) => void;
}

/**
 * Hoja inferior para guardar un momento. Deja ver el reproductor de arriba para escuchar
 * el tramo mientras lo ajustas. Todos los campos de texto son opcionales.
 */
export function SaveMomentSheet({ initialClip, durationS, onPreview, onCancel, onSave }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [clip, setClip] = useState(initialClip);
  const [term, setTerm] = useState('');
  const [reading, setReading] = useState('');
  const [meaning, setMeaning] = useState('');
  // Tras elegir una sugerencia del diccionario se ocultan las demás hasta que vuelvas a escribir.
  const [picked, setPicked] = useState<string | null>(null);
  const { settings } = useSettings();
  const suggestions = useDictLookup(picked === term ? '' : term, settings.nativeLang);

  const pick = (e: DictEntry) => {
    const word = e.kanji ?? e.kana;
    setTerm(word);
    setReading(e.kana);
    setMeaning(e.meaning);
    setPicked(word);
  };

  const nudge = (edge: 'start' | 'end', ms: number) => {
    const next = adjustClip(clip, edge, ms, durationS);
    setClip(next);
    onPreview(next);
  };

  const input = [styles.input, { color: theme.text, backgroundColor: theme.surface, borderColor: theme.border }];

  return (
    <Modal transparent animationType="slide" onRequestClose={onCancel} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
        <Pressable style={styles.flex} onPress={onCancel} accessibilityLabel={t('moment.cancel')} />
        <View
          style={[
            styles.sheet,
            { backgroundColor: theme.bg, borderColor: theme.border, paddingBottom: 16 + insets.bottom },
          ]}
        >
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            <Text style={[styles.title, { color: theme.text }]}>{t('moment.title')}</Text>

            <View style={styles.row}>
              <Step label="−1s" onPress={() => nudge('start', -1000)} a11y={t('moment.startEarlier')} />
              <Step label="+1s" onPress={() => nudge('start', 1000)} a11y={t('moment.startLater')} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('moment.listen')}
                onPress={() => onPreview(clip)}
                style={[styles.listen, { backgroundColor: theme.surface, borderColor: theme.border }]}
              >
                <Text style={[styles.listenText, { color: theme.text }]}>
                  ▶ {formatClock(clip.startMs)}–{formatClock(clip.endMs)}
                </Text>
              </Pressable>
              <Step label="−1s" onPress={() => nudge('end', -1000)} a11y={t('moment.endEarlier')} />
              <Step label="+1s" onPress={() => nudge('end', 1000)} a11y={t('moment.endLater')} />
            </View>
            <Text style={[styles.hint, { color: theme.muted }]}>{t('moment.adjustHint')}</Text>

            <TextInput
              style={input}
              value={term}
              onChangeText={setTerm}
              placeholder={t('moment.termDict')}
              placeholderTextColor={theme.muted}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="next"
            />
            {suggestions.length > 0 && (
              <View style={[styles.suggestions, { borderColor: theme.border }]}>
                {suggestions.map((e) => (
                  <Pressable
                    key={e.id}
                    accessibilityRole="button"
                    onPress={() => pick(e)}
                    style={[styles.suggestion, { borderBottomColor: theme.border }]}
                  >
                    <Text style={[styles.sugWord, { color: theme.text }]}>
                      {e.kanji ?? e.kana}
                      {e.kanji ? <Text style={[styles.sugKana, { color: theme.muted }]}>{`  ${e.kana}`}</Text> : null}
                    </Text>
                    <Text style={[styles.sugMeaning, { color: theme.muted }]} numberOfLines={1}>
                      {e.meaning}
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}
            <TextInput
              style={input}
              value={reading}
              onChangeText={setReading}
              onBlur={() => setReading((r) => normalizeReading(r))}
              placeholder={t('moment.reading')}
              placeholderTextColor={theme.muted}
              autoCapitalize="none"
              autoCorrect={false}
            />
            {reading.trim() !== '' && (
              <Text style={[styles.hint, { color: theme.muted }]}>{romaji(normalizeReading(reading))}</Text>
            )}
            <TextInput
              style={input}
              value={meaning}
              onChangeText={setMeaning}
              placeholder={t('moment.meaning')}
              placeholderTextColor={theme.muted}
            />
            <Text style={[styles.hint, { color: theme.muted }]}>{t('moment.optionalHint')}</Text>

            <View style={styles.actions}>
              <View style={styles.flex}>
                <Button label={t('moment.cancel')} variant="secondary" onPress={onCancel} />
              </View>
              <View style={styles.flex}>
                <Button label={t('moment.save')} onPress={() => onSave({ clip, term, reading, meaning })} />
              </View>
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function Step({ label, onPress, a11y }: { label: string; onPress: () => void; a11y: string }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      onPress={onPress}
      style={[styles.step, { backgroundColor: theme.surface, borderColor: theme.border }]}
    >
      <Text style={[styles.stepText, { color: theme.text }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  sheet: { borderTopLeftRadius: 20, borderTopRightRadius: 20, borderWidth: 1, maxHeight: '70%' },
  content: { padding: 16, gap: 10 },
  title: { fontSize: 18, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  step: {
    minHeight: MIN_TOUCH,
    minWidth: MIN_TOUCH,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  stepText: { fontSize: 14, fontWeight: '600' },
  listen: {
    flex: 1,
    minHeight: MIN_TOUCH,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listenText: { fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
  hint: { fontSize: 13 },
  input: { minHeight: MIN_TOUCH, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, fontSize: 16 },
  suggestions: { borderWidth: 1, borderRadius: 10, overflow: 'hidden' },
  suggestion: {
    minHeight: MIN_TOUCH,
    paddingHorizontal: 12,
    paddingVertical: 6,
    justifyContent: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  sugWord: { fontSize: 17, fontWeight: '700' },
  sugKana: { fontSize: 14, fontWeight: '400' },
  sugMeaning: { fontSize: 13 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 6 },
});
