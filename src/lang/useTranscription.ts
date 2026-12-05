import { useCallback, useEffect, useRef, useState } from 'react';

import type { UiLanguage } from '../settings/model';
import type { Clip } from '../study/clip';
import { segmentSentence, type SentenceToken } from './dict';
import { openDict } from './openDict';
import { abortTranscription, canTranscribe, transcribe, type TranscribeError } from './transcribe';

/** Margen tras el final del tramo para que el reconocedor termine la última palabra. */
const TAIL_MS = 1200;

export type TranscriptionState =
  | { phase: 'off' }
  | { phase: 'listening'; partial: string }
  | { phase: 'done'; sentence: string; tokens: SentenceToken[] }
  | { phase: 'error'; error: TranscribeError };

/**
 * Al abrir la hoja de ⭐: repite el tramo y lo transcribe, y separa la frase en palabras.
 * `play` reproduce el tramo en el reproductor de YouTube.
 */
export function useTranscription(clip: Clip, play: (c: Clip) => void, lang: UiLanguage, initialSentence?: string) {
  const available = canTranscribe();
  const [state, setState] = useState<TranscriptionState>(
    available ? { phase: 'listening', partial: '' } : { phase: 'off' },
  );
  const run = useRef(0);
  const latest = useRef({ clip, play, lang });
  // La frase inicial se usa solo la primera vez; "Escuchar otra vez" sí transcribe.
  const initial = useRef(initialSentence?.trim() || null);
  useEffect(() => {
    latest.current = { clip, play, lang };
  });

  const start = useCallback(async () => {
    if (!available) return;
    const id = ++run.current;
    const { clip: c, play: p, lang: l } = latest.current;
    setState({ phase: 'listening', partial: '' });
    const given = initial.current;
    initial.current = null;
    const res = given
      ? { text: given }
      : await transcribe(c.endMs - c.startMs + TAIL_MS, () => p(c), {
          onPartial: (partial) => {
            if (run.current === id) setState({ phase: 'listening', partial });
          },
        });
    if (run.current !== id) return;
    if ('error' in res) {
      setState({ phase: 'error', error: res.error });
      return;
    }
    let tokens: SentenceToken[] = [];
    try {
      tokens = await segmentSentence(await openDict(), res.text, l);
    } catch {
      tokens = [{ surface: res.text, base: null, entry: null }];
    }
    if (run.current === id) setState({ phase: 'done', sentence: res.text, tokens });
  }, [available]);

  useEffect(() => {
    // Empieza a escuchar en cuanto se abre la hoja; el setState ocurre tras un await.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void start();
    return () => {
      // Invalida la transcripción en curso (contador, no un nodo de React).
      // eslint-disable-next-line react-hooks/exhaustive-deps
      run.current++;
      abortTranscription();
    };
  }, [start]);

  return { available, state, retry: start };
}
