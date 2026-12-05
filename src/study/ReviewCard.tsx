import { useSQLiteContext } from 'expo-sqlite';
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { romaji } from '../lang/dict';
import { SentenceView } from '../lang/SentenceView';
import { useSettings } from '../settings/SettingsProvider';
import { Button } from '../ui/components';
import { MIN_TOUCH, useTheme } from '../ui/theme';
import { Player } from '../youtube/Player';
import { formatClock } from './clip';
import { formatInterval, GRADES, previewIntervals, type StudyGrade } from './fsrs';
import { answerCard, deleteMoment, type ReviewItem } from './repo';
import { PracticePanel } from './PracticePanel';
import { ShadowingPanel } from './ShadowingPanel';
import { useSegmentPlayer } from './useSegmentPlayer';

const SPEEDS = [1, 0.75, 0.5] as const;
const GRADE_KEYS: Record<StudyGrade, string> = { 1: 'again', 2: 'hard', 3: 'good', 4: 'easy' };

interface Props {
  item: ReviewItem;
  width: number;
  left: number;
  doneToday: number;
  onDone: () => void;
}

/** Una tarjeta: escuchas el momento original, intentas recordarlo y luego calificas. */
export function ReviewCard({ item, width, left, doneToday, onDone }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { settings } = useSettings();
  const db = useSQLiteContext();
  const clip = useMemo(() => ({ startMs: item.startMs, endMs: item.endMs }), [item.startMs, item.endMs]);
  const {
    ref: playerRef,
    playing,
    onState,
    playSegment,
    pause,
  } = useSegmentPlayer({ initiallyPlaying: true, bound: clip, onEnd: () => flushEnd() });
  // Quien espera a que termine el tramo (el shadowing, para "Comparar").
  const endWaiters = useRef<(() => void)[]>([]);
  const flushEnd = () => {
    const waiting = endWaiters.current;
    endWaiters.current = [];
    waiting.forEach((resolve) => resolve());
  };
  const playOriginal = () =>
    new Promise<void>((resolve) => {
      endWaiters.current.push(resolve);
      playSegment(clip);
    });
  const [shadowing, setShadowing] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [speed, setSpeed] = useState<number>(1);
  const [busy, setBusy] = useState(false);
  const [intervals] = useState(() => previewIntervals(item.fsrs, Date.now()));
  const height = Math.round((width * 9) / 16);

  const grade = async (g: StudyGrade) => {
    if (busy) return;
    setBusy(true);
    pause();
    await answerCard(db, item, g);
    onDone();
  };

  const remove = () =>
    Alert.alert(t('review.deleteTitle'), t('review.deleteBody'), [
      { text: t('review.cancel'), style: 'cancel' },
      {
        text: t('review.delete'),
        style: 'destructive',
        onPress: async () => {
          await deleteMoment(db, item.momentId);
          onDone();
        },
      },
    ]);

  const hasText = !!(item.term || item.reading || item.meaning);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={[styles.media, { height }]}>
        {item.playable ? (
          <Player
            ref={playerRef}
            videoId={item.videoId}
            width={width}
            height={height}
            play={playing}
            captions={false}
            start={item.startMs / 1000}
            playbackRate={speed}
            onChangeState={onState}
            onReady={() => playSegment(clip)}
          />
        ) : (
          <Text style={styles.unavailable}>{t('review.unavailable')}</Text>
        )}
      </View>

      <View style={styles.body}>
        <Text style={[styles.counter, { color: theme.muted }]}>{t('review.counter', { left, done: doneToday })}</Text>

        <View style={styles.row}>
          <Ctl
            label={`🔁 ${formatClock(clip.startMs)}–${formatClock(clip.endMs)}`}
            onPress={() => playSegment(clip)}
            a11y={t('review.replay')}
            grow
          />
          <Ctl
            label={`${speed}x`}
            onPress={() => setSpeed(SPEEDS[(SPEEDS.indexOf(speed as (typeof SPEEDS)[number]) + 1) % SPEEDS.length])}
            a11y={t('feed.speed')}
          />
          <Ctl label="🗑" onPress={remove} a11y={t('review.deleteTitle')} />
        </View>

        {!revealed ? (
          <>
            <Text style={[styles.prompt, { color: theme.text }]}>{t('review.prompt')}</Text>
            <Text style={[styles.hint, { color: theme.muted }]}>{t('review.tapHint')}</Text>
            <Button label={t('review.show')} onPress={() => setRevealed(true)} />
          </>
        ) : (
          <>
            <View style={[styles.answer, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              {item.sentence && (
                <SentenceView sentence={item.sentence} lang={settings.nativeLang} highlight={item.term} />
              )}
              {hasText ? (
                <>
                  {item.reading && item.reading !== item.term && (
                    <Text style={[styles.reading, { color: theme.muted }]}>{item.reading}</Text>
                  )}
                  {item.term && <Text style={[styles.term, { color: theme.text }]}>{item.term}</Text>}
                  {(item.reading || item.term) && (
                    <Text style={[styles.romaji, { color: theme.muted }]}>{romaji(item.reading ?? item.term)}</Text>
                  )}
                  {item.meaning && <Text style={[styles.meaning, { color: theme.text }]}>{item.meaning}</Text>}
                </>
              ) : (
                !item.sentence && <Text style={[styles.meaning, { color: theme.muted }]}>{t('review.noText')}</Text>
              )}
              <Text style={[styles.source, { color: theme.muted }]} numberOfLines={2}>
                {item.title}
                {item.channelTitle ? ` · ${item.channelTitle}` : ''}
              </Text>
            </View>
            {shadowing ? (
              item.sentence ? (
                <PracticePanel sentence={item.sentence} playOriginal={playOriginal} />
              ) : (
                <ShadowingPanel clipMs={clip.endMs - clip.startMs} playOriginal={playOriginal} />
              )
            ) : (
              <Button label={t('shadowing.open')} variant="secondary" onPress={() => setShadowing(true)} />
            )}
            <Text style={[styles.hint, { color: theme.muted }]}>{t('review.gradeHint')}</Text>
            <View style={styles.grades}>
              {GRADES.map((g) => (
                <Pressable
                  key={g}
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() => grade(g)}
                  style={[
                    styles.grade,
                    {
                      backgroundColor: g === 3 ? theme.primary : theme.surface,
                      borderColor: g === 3 ? theme.primary : theme.border,
                    },
                  ]}
                >
                  <Text style={[styles.gradeLabel, { color: g === 3 ? theme.onPrimary : theme.text }]}>
                    {t(`review.grade.${GRADE_KEYS[g]}`)}
                  </Text>
                  <Text style={[styles.gradeTime, { color: g === 3 ? theme.onPrimary : theme.muted }]}>
                    {formatInterval(intervals[g])}
                  </Text>
                </Pressable>
              ))}
            </View>
          </>
        )}
      </View>
    </ScrollView>
  );
}

function Ctl({ label, onPress, a11y, grow }: { label: string; onPress: () => void; a11y: string; grow?: boolean }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      onPress={onPress}
      style={[styles.ctl, grow && styles.grow, { backgroundColor: theme.surface, borderColor: theme.border }]}
    >
      <Text style={[styles.ctlText, { color: theme.text }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: 24 },
  media: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#000' },
  unavailable: { color: '#fff', fontSize: 15, padding: 24, textAlign: 'center' },
  body: { padding: 16, gap: 12 },
  counter: { fontSize: 13 },
  row: { flexDirection: 'row', gap: 8 },
  ctl: {
    minHeight: MIN_TOUCH,
    minWidth: MIN_TOUCH,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grow: { flex: 1 },
  ctlText: { fontSize: 15, fontWeight: '600', fontVariant: ['tabular-nums'] },
  prompt: { fontSize: 18, fontWeight: '700', marginTop: 8 },
  hint: { fontSize: 13, lineHeight: 19 },
  answer: { borderWidth: 1, borderRadius: 14, padding: 16, gap: 6 },
  term: { fontSize: 28, fontWeight: '700' },
  reading: { fontSize: 18 },
  meaning: { fontSize: 17 },
  romaji: { fontSize: 14, fontStyle: 'italic' },
  source: { fontSize: 13, marginTop: 6 },
  grades: { flexDirection: 'row', gap: 8 },
  grade: {
    flex: 1,
    minHeight: 60,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  gradeLabel: { fontSize: 15, fontWeight: '700' },
  gradeTime: { fontSize: 12 },
});
