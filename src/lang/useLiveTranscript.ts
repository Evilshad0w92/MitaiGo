import { useEffect, useRef, useState } from 'react';

import { markRecognizerStart, recognitionPlan, speech, startOptions } from './transcribe';

/** Retraso típico entre lo que suena y el primer resultado parcial del reconocedor. */
const LATENCY_S = 1.2;
/** Líneas que se conservan en pantalla. */
const MAX_LINES = 60;

export interface LiveLine {
  id: number;
  text: string;
  /** Segundos del video. */
  startS: number;
  endS: number;
}

export type LiveStatus = 'off' | 'listening' | 'unavailable' | 'denied';

/**
 * Subtítulos en vivo: mientras el video suena, el reconocimiento de voz del teléfono lo escucha
 * por el micrófono y va formando líneas con su tiempo en el video. No usa los subtítulos de
 * YouTube (sus políticas no permiten extraerlos). Solo escucha mientras el video se reproduce.
 */
export function useLiveTranscript({
  enabled,
  playing,
  getTime,
  onLine,
}: {
  enabled: boolean;
  playing: boolean;
  getTime: () => Promise<number | undefined>;
  /** Se llama con cada frase nueva terminada. */
  onLine?: (l: LiveLine) => void;
}) {
  const [lines, setLines] = useState<LiveLine[]>([]);
  const [partial, setPartial] = useState('');
  const [status, setStatus] = useState<LiveStatus>('off');
  // Diagnóstico visible: nivel del micrófono (−2…10), último error y modo.
  const [level, setLevel] = useState(-2);
  const [lastError, setLastError] = useState<string | null>(null);
  const [onDevice, setOnDevice] = useState<boolean | null>(null);
  const getTimeRef = useRef(getTime);
  const onLineRef = useRef(onLine);
  useEffect(() => {
    getTimeRef.current = getTime;
    onLineRef.current = onLine;
  });

  const active = enabled && playing;

  useEffect(() => {
    if (!active) return;
    const m = speech();
    let stopped = false;
    let utteranceStart: number | null = null;
    let nextId = Date.now();
    const subs: { remove: () => void }[] = [];

    const now = async () => (await getTimeRef.current().catch(() => undefined)) ?? 0;

    const begin = async () => {
      if (!m || !m.isRecognitionAvailable()) {
        setStatus('unavailable');
        return;
      }
      const perm = await m.requestPermissionsAsync();
      if (!perm.granted) {
        setStatus('denied');
        return;
      }
      const plan = await recognitionPlan();
      if (stopped) return;
      setOnDevice(plan.onDevice);
      setStatus('listening');

      subs.push(
        m.addListener('result', async (e) => {
          const text = e.results[0]?.transcript?.trim() ?? '';
          if (!text) return;
          const t = await now();
          utteranceStart ??= Math.max(0, t - LATENCY_S);
          if (!e.isFinal) {
            setPartial(text);
            return;
          }
          const line: LiveLine = { id: nextId++, text, startS: utteranceStart, endS: Math.max(t, utteranceStart + 1) };
          utteranceStart = null;
          setPartial('');
          setLines((ls) => [...ls, line].slice(-MAX_LINES));
          onLineRef.current?.(line);
        }),
        m.addListener('volumechange', (e) => setLevel(e.value)),
        m.addListener('error', (e) => {
          if (e.error !== 'no-speech' && e.error !== 'aborted') setLastError(`${e.error}: ${e.message}`);
        }),
        // Sin modelo instalado las sesiones son cortas: se reinician mientras siga activo.
        m.addListener('end', () => {
          utteranceStart = null;
          if (!stopped) setTimeout(listen, 250);
        }),
      );

      function listen() {
        if (stopped) return;
        try {
          markRecognizerStart();
          m!.start(startOptions(plan));
        } catch {
          // Se reintentará con el siguiente 'end'.
        }
      }
      listen();
    };

    void begin();
    return () => {
      stopped = true;
      subs.forEach((s) => s.remove());
      try {
        m?.abort();
      } catch {
        // nada que cancelar
      }
      setPartial('');
      setStatus('off');
    };
  }, [active]);

  return { lines, partial, status, level, lastError, onDevice, clear: () => setLines([]) };
}
