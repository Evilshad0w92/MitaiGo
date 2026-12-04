import { useEffect, useRef, useState } from 'react';

import type { PlayerHandle } from '../youtube/Player';
import type { Clip } from './clip';

const POLL_MS = 200;

/**
 * Controla el reproductor desde fuera (sin tocarlo por dentro): reproducir/pausar y
 * reproducir solo un tramo, pausando al llegar al final.
 */
export function useSegmentPlayer({
  initiallyPlaying,
  bound,
  onEnd,
}: {
  initiallyPlaying: boolean;
  bound?: Clip;
  /** Se llama cada vez que un tramo llega a su final. */
  onEnd?: () => void;
}) {
  const ref = useRef<PlayerHandle>(null);
  const onEndRef = useRef(onEnd);
  useEffect(() => {
    onEndRef.current = onEnd;
  });
  const [playing, setPlaying] = useState(initiallyPlaying);
  const [stopAtMs, setStopAtMs] = useState<number | null>(null);

  // Con `bound`, nunca se pasa del tramo: al llegar al final se pausa y vuelve al inicio.
  const stopAt = stopAtMs ?? bound?.endMs ?? null;
  const boundStart = bound?.startMs;
  useEffect(() => {
    if (!playing || stopAt === null) return;
    const id = setInterval(async () => {
      const t = await ref.current?.getCurrentTime().catch(() => undefined);
      if (t !== undefined && t * 1000 >= stopAt) {
        setPlaying(false);
        setStopAtMs(null);
        if (boundStart !== undefined) ref.current?.seekTo(boundStart / 1000, true);
        onEndRef.current?.();
      }
    }, POLL_MS);
    return () => clearInterval(id);
  }, [playing, stopAt, boundStart]);

  /** Mantiene el estado en sincronía cuando tocas el propio reproductor. */
  const onState = (s: string) => {
    if (s === 'playing') setPlaying(true);
    else if (s === 'paused' || s === 'ended') setPlaying(false);
  };

  const playSegment = (c: Clip) => {
    ref.current?.seekTo(c.startMs / 1000, true);
    setStopAtMs(c.endMs);
    setPlaying(true);
  };

  const pause = () => {
    setStopAtMs(null);
    setPlaying(false);
  };

  const resumeAt = (seconds: number) => {
    ref.current?.seekTo(seconds, true);
    setStopAtMs(null);
    setPlaying(true);
  };

  return { ref, playing, setPlaying, onState, playSegment, pause, resumeAt };
}
