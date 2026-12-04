import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { clipAround, type Clip } from '../study/clip';
import { SaveMomentSheet, type MomentDraft } from '../study/SaveMomentSheet';
import { useSegmentPlayer } from '../study/useSegmentPlayer';
import { MIN_TOUCH, useTheme } from '../ui/theme';
import { Player } from '../youtube/Player';
import type { FeedVideo } from './repo';

const SPEEDS = [1, 0.75, 0.5] as const;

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
  } = useSegmentPlayer({ initiallyPlaying: true });
  const [speed, setSpeed] = useState<number>(1);
  const [playing, setPlaying] = useState(false);
  const [started, setStarted] = useState(false);
  const [startAt, setStartAt] = useState(0);
  // Momento en edición: tramo inicial y segundo donde retomar al cerrar la hoja.
  const [draft, setDraft] = useState<{ clip: Clip; resumeS: number } | null>(null);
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

  const startMoment = async () => {
    const now = (await player.current?.getCurrentTime().catch(() => 0)) ?? 0;
    pause();
    setDraft({ clip: clipAround(now, video.durationS), resumeS: now });
  };

  const closeMoment = () => {
    if (draft) resumeAt(draft.resumeS);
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
        <Text style={[styles.title, { color: theme.text }]} numberOfLines={2}>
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
          <Ctl
            label={p.captions ? t('feed.modeRead') : t('feed.modeEar')}
            onPress={toggleCaptions}
            a11y={t('feed.modeHint')}
          />
          <Ctl label="⭐" onPress={startMoment} disabled={!active || !started} a11y={t('moment.save')} />
          <Ctl label="⋯" onPress={more} a11y={t('feed.more')} />
        </View>
        <Text style={[styles.hint, { color: savedFlash ? theme.primary : theme.muted }]}>
          {savedFlash ? t('moment.saved') : started ? t('moment.starHint') : t('feed.swipeHint')}
        </Text>
      </View>
      {draft && (
        <SaveMomentSheet
          initialClip={draft.clip}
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
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  a11y: string;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      disabled={disabled}
      onPress={onPress}
      style={[styles.ctl, { backgroundColor: theme.surface, borderColor: theme.border, opacity: disabled ? 0.4 : 1 }]}
    >
      <Text style={[styles.ctlText, { color: theme.text }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  media: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#000' },
  info: { padding: 16, gap: 6 },
  title: { fontSize: 17, fontWeight: '700', lineHeight: 23 },
  meta: { fontSize: 14 },
  controls: { flexDirection: 'row', gap: 8, marginTop: 8, flexWrap: 'wrap' },
  ctl: {
    minHeight: MIN_TOUCH,
    minWidth: MIN_TOUCH,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctlText: { fontSize: 15, fontWeight: '600' },
  hint: { fontSize: 13, marginTop: 6 },
});
