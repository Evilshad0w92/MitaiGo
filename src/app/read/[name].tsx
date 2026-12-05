import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  FlatList,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import { canContinue, passed, recordAttempt, trackLine, type DrillTracker, type Gate } from '../../lang/drill';
import { SentenceView } from '../../lang/SentenceView';
import { useSettings } from '../../settings/SettingsProvider';
import { formatClock } from '../../study/clip';
import { PracticePanel } from '../../study/PracticePanel';
import { findVideo, hasSubtitles } from '../../read/selected';
import { lineAt, type TimedLine } from '../../read/subtitles';
import {
  cachedTranscript,
  canTranscribeVideos,
  loadSubtitles,
  MAX_TRANSCRIBE_S,
  transcribeVideo,
  TranscribeVideoError,
  type Transcript,
  type TranscribeStage,
} from '../../read/transcript';
import { WebVideo, type WebVideoHandle } from '../../read/WebVideo';
import { Button } from '../../ui/components';
import { MIN_TOUCH, useTheme } from '../../ui/theme';

const SPEEDS = [1, 0.75, 0.5] as const;

type Status =
  | { kind: 'loading' }
  | { kind: 'ready'; transcript: Transcript }
  | { kind: 'idle' }
  | { kind: 'working'; stage: TranscribeStage; progress: number; lines: TimedLine[] }
  | { kind: 'error'; reason: string };

/** Video de Commons con su texto sincronizado, práctica por frase y pausas para practicar. */
export default function ReadVideo() {
  const { name } = useLocalSearchParams<{ name: string }>();
  const video = findVideo(name);
  const { t } = useTranslation();
  const theme = useTheme();
  const { settings } = useSettings();
  const { width } = useWindowDimensions();
  const height = Math.round((width * 9) / 16);
  const player = useRef<WebVideoHandle>(null);
  const list = useRef<FlatList<TimedLine>>(null);
  const [status, setStatus] = useState<Status>({ kind: 'loading' });
  const [current, setCurrent] = useState(-1);
  const [speed, setSpeed] = useState<number>(1);
  const [drillOn, setDrillOn] = useState(true);
  const [practice, setPractice] = useState<number | null>(null);
  const [gate, setGate] = useState<Gate | null>(null);
  const drill = useRef<DrillTracker>({ linesSinceLast: 0, lastAt: 0 });
  const prevIdx = useRef(-1);
  const cancelled = useRef(false);

  const lines = status.kind === 'ready' ? status.transcript.lines : status.kind === 'working' ? status.lines : [];

  useEffect(() => {
    if (!video) return;
    cancelled.current = false;
    (async () => {
      const cached = await cachedTranscript(video.name);
      if (cached) return setStatus({ kind: 'ready', transcript: cached });
      if (hasSubtitles(video.name)) {
        const subs = await loadSubtitles(video).catch(() => null);
        if (subs) return setStatus({ kind: 'ready', transcript: subs });
      }
      setStatus({ kind: 'idle' });
    })();
    return () => {
      cancelled.current = true;
    };
  }, [video]);

  if (!video) {
    return (
      <View style={[styles.center, { backgroundColor: theme.bg }]}>
        <Text style={{ color: theme.text }}>{t('read.notFound')}</Text>
      </View>
    );
  }

  const transcribe = async () => {
    setStatus({ kind: 'working', stage: 'decode', progress: 0, lines: [] });
    try {
      const tr = await transcribeVideo(
        video,
        (stage, progress, partial) =>
          !cancelled.current && setStatus({ kind: 'working', stage, progress, lines: partial }),
        () => cancelled.current,
      );
      if (!cancelled.current) setStatus({ kind: 'ready', transcript: tr });
    } catch (e) {
      const reason = e instanceof TranscribeVideoError ? e.reason : 'failed';
      if (!cancelled.current) setStatus({ kind: 'error', reason });
    }
  };

  const playLine = (i: number) => player.current?.playSegment(lines[i].startS, lines[i].endS) ?? Promise.resolve();

  const openPractice = (i: number, gated: boolean) => {
    player.current?.pause();
    setGate(gated ? { attempts: 0, best: 0 } : null);
    setPractice(i);
    void playLine(i);
  };
  const closePractice = () => {
    if (practice !== null && gate) {
      player.current?.seek(lines[practice].endS);
      player.current?.play();
    }
    setPractice(null);
    setGate(null);
  };

  const onTime = (time: number) => {
    const idx = lineAt(lines, time);
    if (idx !== current) setCurrent(idx);
    const prev = prevIdx.current;
    prevIdx.current = idx;
    // Al terminar una frase, quizá toque pausar para practicarla.
    if (prev >= 0 && idx !== prev && practice === null && time >= lines[prev].endS) {
      if (trackLine(drill.current, lines[prev].text, drillOn)) openPractice(prev, true);
    }
    if (idx >= 0 && idx !== prev && practice === null) {
      list.current?.scrollToIndex({ index: idx, viewPosition: 0.2, animated: true });
    }
  };

  const header = (
    <View style={styles.headerBox}>
      <View style={styles.row}>
        <Chip
          label={`${speed}x`}
          onPress={() => {
            const next = SPEEDS[(SPEEDS.indexOf(speed as (typeof SPEEDS)[number]) + 1) % SPEEDS.length];
            setSpeed(next);
            player.current?.setRate(next);
          }}
        />
        <Chip label="🎯" selected={drillOn} onPress={() => setDrillOn((v) => !v)} />
        <View style={styles.flex} />
        <Text style={[styles.source, { color: theme.muted }]}>
          {status.kind === 'ready'
            ? status.transcript.source === 'subtitles'
              ? t('read.fromSubtitles')
              : t('read.fromSpeech')
            : ''}
        </Text>
      </View>
      <Text
        style={[styles.attribution, { color: theme.muted }]}
        onPress={() => Linking.openURL(video.pageUrl)}
        accessibilityRole="link"
      >
        {t('read.attribution', { author: video.author, license: video.license })}
      </Text>
      {status.kind === 'loading' && <ActivityIndicator color={theme.primary} />}
      {status.kind === 'idle' &&
        (canTranscribeVideos() ? (
          <View style={styles.gap}>
            <Text style={[styles.info, { color: theme.text }]}>
              {video.durationS > MAX_TRANSCRIBE_S ? t('read.tooLong') : t('read.noSubtitles')}
            </Text>
            <Button label={t('read.transcribe')} onPress={() => void transcribe()} />
          </View>
        ) : (
          <Text style={[styles.info, { color: theme.text }]}>{t('read.cannotTranscribe')}</Text>
        ))}
      {status.kind === 'working' && (
        <Text style={[styles.info, { color: theme.primary }]}>
          {status.stage === 'decode'
            ? t('read.decoding', { pct: Math.round(status.progress * 100) })
            : t('read.recognizing', { pct: Math.round(status.progress * 100) })}
        </Text>
      )}
      {status.kind === 'error' && (
        <View style={styles.gap}>
          <Text style={[styles.info, { color: theme.danger }]}>{t(`read.transcribeError.${status.reason}`)}</Text>
          <Button label={t('feed.retry')} onPress={() => void transcribe()} />
        </View>
      )}
    </View>
  );

  return (
    <View style={[styles.root, { backgroundColor: theme.bg }]}>
      <Stack.Screen options={{ title: video.title }} />
      <WebVideo
        ref={player}
        src={video.playUrl}
        poster={video.thumbUrl}
        width={width}
        height={height}
        onTime={onTime}
      />
      {practice !== null && lines[practice] ? (
        <FlatList
          data={[0]}
          keyExtractor={() => 'p'}
          contentContainerStyle={styles.practice}
          renderItem={() => (
            <View style={styles.gap}>
              {gate && (
                <View style={[styles.gate, { borderColor: theme.primary }]}>
                  <Text style={[styles.gateText, { color: theme.text }]}>
                    {passed(gate)
                      ? t('drill.passed', { score: gate.best })
                      : gate.attempts === 0
                        ? t('drill.prompt')
                        : t('drill.tryAgain', { score: gate.best })}
                  </Text>
                </View>
              )}
              <PracticePanel
                key={practice}
                sentence={lines[practice].text}
                playOriginal={() => playLine(practice)}
                onPrev={!gate && practice > 0 ? () => openPractice(practice - 1, false) : undefined}
                onNext={!gate && practice < lines.length - 1 ? () => openPractice(practice + 1, false) : undefined}
                onClose={gate ? undefined : closePractice}
                onAttempt={(score) => setGate((g) => (g ? recordAttempt(g, score) : g))}
              />
              {gate && (
                <Button
                  label={passed(gate) ? t('drill.continue') : t('drill.skip')}
                  onPress={closePractice}
                  disabled={!canContinue(gate)}
                />
              )}
            </View>
          )}
        />
      ) : (
        <FlatList
          ref={list}
          data={lines}
          keyExtractor={(l, i) => `${i}-${l.startS}`}
          ListHeaderComponent={header}
          contentContainerStyle={styles.lines}
          onScrollToIndexFailed={() => {}}
          renderItem={({ item, index }) => (
            <View
              style={[
                styles.card,
                {
                  backgroundColor: theme.surface,
                  borderColor: index === current ? '#FFD60A' : theme.border,
                  borderWidth: index === current ? 2 : 1,
                },
              ]}
            >
              <SentenceView sentence={item.text} lang={settings.nativeLang} underline />
              <View style={styles.row}>
                <Text style={[styles.time, { color: theme.muted }]}>
                  {formatClock(item.startS * 1000)} – {formatClock(item.endS * 1000)}
                </Text>
                <View style={styles.flex} />
                <Act label="🔁" onPress={() => void playLine(index)} a11y={t('live.replay')} />
                <Act label="🎙" onPress={() => openPractice(index, false)} a11y={t('live.practice')} />
              </View>
            </View>
          )}
        />
      )}
    </View>
  );
}

function Chip({ label, onPress, selected }: { label: string; onPress: () => void; selected?: boolean }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={[
        styles.chip,
        {
          backgroundColor: theme.surface,
          borderColor: selected ? theme.primary : theme.border,
          borderWidth: selected ? 2 : 1,
        },
      ]}
    >
      <Text style={[styles.chipText, { color: theme.text }]}>{label}</Text>
    </Pressable>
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
  root: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  flex: { flex: 1 },
  gap: { gap: 10 },
  headerBox: { gap: 8, marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chip: {
    minHeight: MIN_TOUCH,
    minWidth: MIN_TOUCH,
    paddingHorizontal: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: { fontSize: 15, fontWeight: '600' },
  source: { fontSize: 12 },
  attribution: { fontSize: 12, textDecorationLine: 'underline' },
  info: { fontSize: 15, lineHeight: 22 },
  lines: { padding: 12, gap: 10 },
  practice: { padding: 12 },
  card: { borderRadius: 16, padding: 14, gap: 8 },
  time: { fontSize: 13, fontVariant: ['tabular-nums'] },
  act: { minWidth: MIN_TOUCH, minHeight: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
  actText: { fontSize: 20 },
  gate: { borderWidth: 2, borderRadius: 12, padding: 10 },
  gateText: { fontSize: 15, fontWeight: '600', textAlign: 'center' },
});
