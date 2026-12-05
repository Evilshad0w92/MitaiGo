import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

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
        <Text style={[styles.detail, { color: theme.text }]}>
          {sel.entry.kanji ?? sel.entry.kana}（{sel.entry.kana} · {romaji(sel.entry.kana)}） — {sel.entry.meaning}
        </Text>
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
  detail: { fontSize: 15, lineHeight: 21 },
});
