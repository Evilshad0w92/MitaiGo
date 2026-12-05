import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { canContinue, passed, recordAttempt, trackLine, type DrillTracker, type Gate } from '../lang/drill';
import { TranscriptPanel } from '../lang/TranscriptPanel';
import { onRecognizerStart } from '../lang/transcribe';
import { useLiveTranscript, type LiveLine } from '../lang/useLiveTranscript';
import { useSettings } from '../settings/SettingsProvider';
import { clipAround, type Clip } from '../study/clip';
import { PracticePanel } from '../study/PracticePanel';
import { SaveMomentSheet, type MomentDraft } from '../study/SaveMomentSheet';
import { useSegmentPlayer } from '../study/useSegmentPlayer';
import { MIN_TOUCH, useTheme } from '../ui/theme';
import { Player } from '../youtube/Player';
import type { FeedVideo } from './repo';

const SPEEDS = [1, 0.75, 0.5] as const;
/** Una pausa que llega hasta este tiempo después de empezar a escuchar se considera del reconocedor. */
const AUTO_RESUME_WINDOW_MS = 2000;
const LIVE_PAUSE_GRACE_MS = 2500;

interface Props {
  video: FeedVideo;
  active: boolean;
  width: number;
  height: number;
  captions: boolean;
  onToggleCaptions: () => void;
  onViewEnd: (v: FeedVideo, watchedS: number) => void;
  onDismiss: (v: FeedVideo) => void;
  onBlock: (v: FeedVideo) => void;
  onUnplayable: (v: FeedVideo) => void;
  onSaveMoment: (v: FeedVideo, d: MomentDraft) => Promise<void>;
  /** Texto en vivo (reconocimiento de voz) activado. */
  live: boolean;
  onToggleLive: () => void;
  /** Pausar en algunas frases y pedir practicarlas para seguir. */
  drill: boolean;
  onToggleDrill: () => void;
}

export function formatDuration(s: number | null): string {
  if (!s) return '';
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

export function FeedItem(p: Props) {
  const { video, active, width, height } = p;
  const { t } = useTranslation();
  const theme = useTheme();
  const {
    ref: player,
    playing: segPlaying,
    setPlaying: setSegPlaying,
    onState: segOnState,
    playSegment,
    pause,
    resumeAt,
  } = useSegmentPlayer({ initiallyPlaying: true, onEnd: () => flushEnd() });
  // Quien espera a que termine un tramo (práctica: "comparar").
  const endWaiters = useRef<(() => void)[]>([]);
  const flushEnd = () => {
    const waiting = endWaiters.current;
    endWaiters.current = [];
    waiting.forEach((resolve) => resolve());
  };
  const playClip = (c: Clip) =>
    new Promise<void>((resolve) => {
      endWaiters.current.push(resolve);
      playSegment(c);
    });
  const { settings } = useSettings();
  const [speed, setSpeed] = useState<number>(1);
  const [playing, setPlaying] = useState(false);
  const [started, setStarted] = useState(false);
  const [startAt, setStartAt] = useState(0);
  // El texto en vivo solo deja de escuchar si la pausa dura un poco (no por pausas momentáneas).
  const [livePlaying, setLivePlaying] = useState(false);
  const listenStartedAt = useRef(0);
  useEffect(
    () =>
      onRecognizerStart(() => {
        listenStartedAt.current = Date.now();
      }),
    [],
  );
  useEffect(() => {
    if (playing) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLivePlaying(true);
      return;
    }
    const id = setTimeout(() => setLivePlaying(false), LIVE_PAUSE_GRACE_MS);
    return () => clearTimeout(id);
  }, [playing]);
  // Momento en edición: tramo inicial y segundo donde retomar al cerrar la hoja.
  const [draft, setDraft] = useState<{ clip: Clip; resumeS: number; sentence?: string } | null>(null);
  // Frase del texto en vivo que se está practicando.
  const [practice, setPractice] = useState<LiveLine | null>(null);
  // Si la práctica es obligatoria para seguir (pausa automática), su progreso.
  const [gate, setGate] = useState<Gate | null>(null);
  const drill = useRef<DrillTracker>({ linesSinceLast: 0, lastAt: 0 });
  const [savedFlash, setSavedFlash] = useState(false);

  // Cronómetro de lo que realmente se reproduce (solo mientras está en "playing").
  const watched = useRef(0);
  const playingSince = useRef<number | null>(null);
  const reportRef = useRef({ video, onViewEnd: p.onViewEnd });
  useEffect(() => {
    reportRef.current = { video, onViewEnd: p.onViewEnd };
  });

  useEffect(() => {
    if (!active) return;
    setSegPlaying(true);
    watched.current = 0;
    playingSince.current = null;
    return () => {
      if (playingSince.current !== null) watched.current += (Date.now() - playingSince.current) / 1000;
      playingSince.current = null;
      reportRef.current.onViewEnd(reportRef.current.video, watched.current);
    };
  }, [active, setSegPlaying]);

  useEffect(() => {
    if (!savedFlash) return;
    const id = setTimeout(() => setSavedFlash(false), 2000);
    return () => clearTimeout(id);
  }, [savedFlash]);

  const onState = (s: string) => {
    // El reconocedor de Google pide el foco de audio al empezar y el WebView pausa el video.
    // Si la pausa llega justo después de que empezó a escuchar, se reanuda sola.
    if (s === 'paused' && Date.now() - listenStartedAt.current < AUTO_RESUME_WINDOW_MS) {
      listenStartedAt.current = 0;
      setTimeout(() => setSegPlaying(true), 150);
    }
    segOnState(s);
    if (s === 'playing') {
      playingSince.current ??= Date.now();
      setPlaying(true);
      setStarted(true);
    } else if (s === 'paused' || s === 'ended' || s === 'buffering') {
      if (playingSince.current !== null) {
        watched.current += (Date.now() - playingSince.current) / 1000;
        playingSince.current = null;
      }
      setPlaying(s === 'buffering');
    }
  };

  // La API no dice si un video es vertical, así que todos van en 16:9.
  const pw = width;
  const ph = Math.round((width * 9) / 16);

  const back5 = async () => {
    const now = await player.current?.getCurrentTime();
    if (now !== undefined) player.current?.seekTo(Math.max(0, now - 5), true);
  };

  // Cambiar subtítulos recrea el reproductor: se retoma en el mismo segundo.
  const toggleCaptions = async () => {
    const now = await player.current?.getCurrentTime().catch(() => 0);
    setStartAt(now ?? 0);
    p.onToggleCaptions();
  };

  const live = useLiveTranscript({
    enabled: p.live && active && !draft && !practice,
    playing: livePlaying,
    getTime: async () => player.current?.getCurrentTime(),
    onLine: (l) => {
      if (trackLine(drill.current, l.text, p.drill && !practice && !draft)) {
        setGate({ attempts: 0, best: 0 });
        openPractice(l);
      }
    },
  });
  const lineClip = (l: LiveLine): Clip => ({ startMs: l.startS * 1000, endMs: l.endS * 1000 });

  const openPractice = (l: LiveLine) => {
    pause();
    setPractice(l);
    void playClip(lineClip(l));
  };
  const closePractice = () => {
    if (practice) resumeAt(practice.endS);
    setPractice(null);
    setGate(null);
  };
  const practiceIdx = practice ? live.lines.findIndex((l) => l.id === practice.id) : -1;
  const goPractice = (delta: number) => {
    const l = live.lines[practiceIdx + delta];
    if (l) openPractice(l);
  };
  const saveLine = async (l: LiveLine) => {
    const now = (await player.current?.getCurrentTime().catch(() => 0)) ?? 0;
    pause();
    setDraft({ clip: lineClip(l), resumeS: practice ? l.endS : now, sentence: l.text });
  };

  const startMoment = async () => {
    const now = (await player.current?.getCurrentTime().catch(() => 0)) ?? 0;
    pause();
    setDraft({ clip: clipAround(now, video.durationS), resumeS: now });
  };

  const closeMoment = () => {
    if (draft && !practice) resumeAt(draft.resumeS);
    setDraft(null);
  };

  const saveMoment = async (d: MomentDraft) => {
    await p.onSaveMoment(video, d);
    setSavedFlash(true);
    closeMoment();
  };

  const more = () =>
    Alert.alert(video.title, undefined, [
      { text: t('feed.notInterested'), onPress: () => p.onDismiss(video) },
      {
        text: t('feed.blockChannel', { channel: video.channelTitle }),
        style: 'destructive',
        onPress: () => p.onBlock(video),
      },
      { text: t('feed.cancel'), style: 'cancel' },
    ]);

  return (
    <View style={{ width, height, backgroundColor: theme.bg }}>
      <View style={[styles.media, { height: ph }]}>
        {active ? (
          <Player
            key={p.captions ? 'cc' : 'nocc'}
            ref={player}
            videoId={video.id}
            width={pw}
            height={ph}
            play={active && segPlaying}
            captions={p.captions}
            start={startAt}
            playbackRate={speed}
            onChangeState={onState}
            onError={() => p.onUnplayable(video)}
            onReady={() => resumeAt(startAt)}
          />
        ) : (
          video.thumbnailUrl && (
            <Image source={{ uri: video.thumbnailUrl }} style={{ width: pw, height: ph }} resizeMode="cover" />
          )
        )}
      </View>

      <View style={styles.info}>
        <Text style={[styles.title, { color: theme.text }]} numberOfLines={p.live ? 1 : 2}>
          {video.title}
        </Text>
        <Text style={[styles.meta, { color: theme.muted }]} numberOfLines={1}>
          {video.channelTitle}
          {video.durationS ? ` · ${formatDuration(video.durationS)}` : ''}
        </Text>

        <View style={styles.controls}>
          <Ctl label="⏪ 5s" onPress={back5} disabled={!active || !playing} a11y={t('feed.back5')} />
          <Ctl
            label={`${speed}x`}
            onPress={() => setSpeed(SPEEDS[(SPEEDS.indexOf(speed as (typeof SPEEDS)[number]) + 1) % SPEEDS.length])}
            a11y={t('feed.speed')}
          />
          <Ctl label={p.captions ? '📖' : '🎧'} onPress={toggleCaptions} a11y={t('feed.modeHint')} />
          <Ctl label="⭐" onPress={startMoment} disabled={!active || !started} a11y={t('moment.save')} />
          <Ctl label="📝" onPress={p.onToggleLive} a11y={t('live.toggle')} selected={p.live} />
          {p.live && <Ctl label="🎯" onPress={p.onToggleDrill} a11y={t('drill.toggle')} selected={p.drill} />}
          <Ctl label="⋯" onPress={more} a11y={t('feed.more')} />
        </View>
        {(savedFlash || !p.live) && (
          <Text style={[styles.hint, { color: savedFlash ? theme.primary : theme.muted }]}>
            {savedFlash ? t('moment.saved') : started ? t('moment.starHint') : t('feed.swipeHint')}
          </Text>
        )}
      </View>
      {active && practice && (
        <ScrollView style={styles.practice} contentContainerStyle={styles.practiceContent} nestedScrollEnabled>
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
            key={practice.id}
            sentence={practice.text}
            playOriginal={() => playClip(lineClip(practice))}
            onPrev={!gate && practiceIdx > 0 ? () => goPractice(-1) : undefined}
            onNext={!gate && practiceIdx >= 0 && practiceIdx < live.lines.length - 1 ? () => goPractice(1) : undefined}
            onClose={gate ? undefined : closePractice}
            onSave={() => void saveLine(practice)}
            onAttempt={(score) => setGate((g) => (g ? recordAttempt(g, score) : g))}
          />
          {gate && (
            <Pressable
              accessibilityRole="button"
              disabled={!canContinue(gate)}
              onPress={closePractice}
              style={[styles.continue, { backgroundColor: theme.primary, opacity: canContinue(gate) ? 1 : 0.35 }]}
            >
              <Text style={[styles.continueText, { color: theme.onPrimary }]}>
                {passed(gate) ? t('drill.continue') : t('drill.skip')}
              </Text>
            </Pressable>
          )}
        </ScrollView>
      )}
      {active && !practice && p.live && (
        <TranscriptPanel
          lines={live.lines}
          partial={live.partial}
          status={live.status}
          level={live.level}
          lastError={live.lastError}
          onDevice={live.onDevice}
          lang={settings.nativeLang}
          onReplay={(l) => void playClip(lineClip(l))}
          onPractice={openPractice}
          onSave={(l) => void saveLine(l)}
        />
      )}
      {draft && (
        <SaveMomentSheet
          initialClip={draft.clip}
          initialSentence={draft.sentence}
          durationS={video.durationS}
          onPreview={playSegment}
          onCancel={closeMoment}
          onSave={saveMoment}
        />
      )}
    </View>
  );
}

function Ctl({
  label,
  onPress,
  disabled,
  a11y,
  selected,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  a11y: string;
  selected?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      disabled={disabled}
      onPress={onPress}
      accessibilityState={{ selected: !!selected, disabled: !!disabled }}
      style={[
        styles.ctl,
        {
          backgroundColor: theme.surface,
          borderColor: selected ? theme.primary : theme.border,
          borderWidth: selected ? 2 : 1,
          opacity: disabled ? 0.4 : 1,
        },
      ]}
    >
      <Text style={[styles.ctlText, { color: theme.text }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  media: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#000' },
  info: { paddingHorizontal: 16, paddingTop: 10, gap: 4 },
  title: { fontSize: 17, fontWeight: '700', lineHeight: 23 },
  meta: { fontSize: 14 },
  controls: { flexDirection: 'row', gap: 6, marginTop: 6, flexWrap: 'wrap' },
  ctl: {
    minHeight: MIN_TOUCH,
    minWidth: MIN_TOUCH,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctlText: { fontSize: 15, fontWeight: '600' },
  hint: { fontSize: 13, marginTop: 6 },
  practice: { flex: 1 },
  practiceContent: { paddingHorizontal: 12, paddingBottom: 16, gap: 10 },
  gate: { borderWidth: 2, borderRadius: 12, padding: 10 },
  gateText: { fontSize: 15, fontWeight: '600', textAlign: 'center' },
  continue: { minHeight: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  continueText: { fontSize: 17, fontWeight: '700' },
});
