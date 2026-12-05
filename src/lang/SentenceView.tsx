import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import type { UiLanguage } from '../settings/model';
import { useTheme } from '../ui/theme';
import { romaji, segmentSentence, type SentenceToken } from './dict';
import { openDict } from './openDict';
import { tokenReading } from './segment';

/**
 * Frase con furigana sobre cada palabra con kanji. Al tocar una palabra se muestra
 * su forma de diccionario, lectura y significado.
 */
export function SentenceView({
  sentence,
  lang,
  highlight,
  underline,
  size = 22,
}: {
  sentence: string;
  lang: UiLanguage;
  highlight?: string | null;
  /** Subraya cada palabra del diccionario con un color, para ver dónde empieza y termina. */
  underline?: boolean;
  size?: number;
}) {
  const theme = useTheme();
  const { t } = useTranslation();
  const [tokens, setTokens] = useState<SentenceToken[] | null>(null);
  const [selected, setSelected] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const t = await segmentSentence(await openDict(), sentence, lang);
        if (!cancelled) setTokens(t);
      } catch {
        if (!cancelled) setTokens([{ surface: sentence, base: null, entry: null }]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sentence, lang]);

  if (!tokens) return <Text style={[styles.plain, { color: theme.text }]}>{sentence}</Text>;
  const sel = selected !== null ? tokens[selected] : null;

  return (
    <View style={styles.box}>
      <View style={styles.row}>
        {tokens.map((tok, i) => {
          const reading = tok.entry && tok.base ? tokenReading(tok.surface, tok.base, tok.entry.kana) : null;
          const isHighlight = !!highlight && !!tok.entry && (tok.entry.kanji ?? tok.entry.kana) === highlight;
          return (
            <Pressable
              key={i}
              disabled={!tok.entry}
              onPress={() => setSelected(i === selected ? null : i)}
              style={[
                styles.token,
                (i === selected || isHighlight) && { backgroundColor: theme.border },
                underline &&
                  tok.entry && {
                    borderBottomWidth: 3,
                    borderBottomColor: UNDERLINES[i % UNDERLINES.length],
                  },
              ]}
            >
              <Text style={[styles.ruby, { color: theme.muted }]}>{reading ?? ' '}</Text>
              <Text
                style={[
                  styles.word,
                  { fontSize: size, lineHeight: size * 1.35, color: tok.entry ? theme.text : theme.muted },
                ]}
              >
                {tok.surface}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {sel?.entry && (
        <Modal transparent animationType="fade" onRequestClose={() => setSelected(null)}>
          <Pressable style={styles.backdrop} onPress={() => setSelected(null)} accessibilityLabel={t('word.close')}>
            <Pressable style={[styles.card, { backgroundColor: theme.bg, borderColor: theme.border }]}>
              {sel.entry.kanji && <Text style={[styles.cardKana, { color: theme.muted }]}>{sel.entry.kana}</Text>}
              <Text style={[styles.cardWord, { color: theme.text }]}>{sel.entry.kanji ?? sel.entry.kana}</Text>
              <Text style={[styles.cardRomaji, { color: theme.muted }]}>{romaji(sel.entry.kana)}</Text>
              {sel.surface !== (sel.entry.kanji ?? sel.entry.kana) && (
                <Text style={[styles.cardNote, { color: theme.muted }]}>
                  {t('word.appearsAs', { form: sel.surface })}
                </Text>
              )}
              <View style={styles.senses}>
                {sel.entry.meaning.split(' | ').map((m, k) => (
                  <Text key={k} style={[styles.sense, { color: theme.text }]}>
                    {k + 1}. {m}
                  </Text>
                ))}
              </View>
              <Text style={[styles.cardSource, { color: theme.muted }]}>JMdict</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => setSelected(null)}
                style={[styles.closeBtn, { backgroundColor: theme.surface }]}
              >
                <Text style={[styles.closeText, { color: theme.text }]}>{t('word.close')}</Text>
              </Pressable>
            </Pressable>
          </Pressable>
        </Modal>
      )}
    </View>
  );
}

const UNDERLINES = ['#7C9CF5', '#E879A6', '#5FBF8F', '#B48CF2', '#F2A65A'];

const styles = StyleSheet.create({
  box: { gap: 6 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end' },
  token: { alignItems: 'center', paddingHorizontal: 2, borderRadius: 6 },
  ruby: { fontSize: 11, lineHeight: 14 },
  word: { fontSize: 22, lineHeight: 30 },
  plain: { fontSize: 20, lineHeight: 28 },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: { width: '100%', maxWidth: 420, borderRadius: 20, borderWidth: 1, padding: 22, gap: 4 },
  cardKana: { fontSize: 16 },
  cardWord: { fontSize: 38, fontWeight: '700' },
  cardRomaji: { fontSize: 15, fontStyle: 'italic' },
  cardNote: { fontSize: 13, marginTop: 4 },
  senses: { marginTop: 12, gap: 6 },
  sense: { fontSize: 17, lineHeight: 24 },
  cardSource: { fontSize: 11, marginTop: 10 },
  closeBtn: { marginTop: 14, minHeight: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  closeText: { fontSize: 16, fontWeight: '700' },
});
