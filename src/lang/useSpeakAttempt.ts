import { useEffect, useRef, useState } from 'react';

import type { UiLanguage } from '../settings/model';
import { sentenceReading } from './dict';
import { openDict } from './openDict';
import { pronunciationScore, scoreLevel, type ScoreLevel } from './score';
import { recognitionPlan, speech, startOptions } from './transcribe';

export interface Attempt {
  said: string;
  score: number;
  level: ScoreLevel;
  /** Grabación de tu voz (Android 13+ / iOS), para compararla con el original. */
  uri: string | null;
}

export type AttemptError = 'unavailable' | 'denied' | 'nothing';

/**
 * "Mantén para hablar": reconoce lo que dices, guarda la grabación y puntúa qué tanto se
 * parece a la frase original (comparando lecturas en kana).
 */
export function useSpeakAttempt(target: string, lang: UiLanguage) {
  const [listening, setListening] = useState(false);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [error, setError] = useState<AttemptError | null>(null);
  const cleanup = useRef<(() => void) | null>(null);
  // Mientras mantienes pulsado se sigue escuchando aunque hagas pausas (el reconocedor en línea
  // termina solo tras un silencio corto; se reinicia hasta que sueltas el botón).
  const holding = useRef(false);

  useEffect(() => () => cleanup.current?.(), []);

  const start = async () => {
    const m = speech();
    if (!m || !m.isRecognitionAvailable()) {
      setError('unavailable');
      return;
    }
    const perm = await m.requestPermissionsAsync();
    if (!perm.granted) {
      setError('denied');
      return;
    }
    cleanup.current?.();
    holding.current = true;
    setError(null);
    setListening(true);
    const finals: string[] = [];
    let partial = '';
    let uri: string | null = null;
    const subs = [
      m.addListener('audiostart', (e) => {
        uri = e?.uri ?? null;
      }),
      m.addListener('result', (e) => {
        const text = e.results[0]?.transcript ?? '';
        if (e.isFinal) {
          if (text) finals.push(text);
          partial = '';
        } else partial = text;
      }),
      m.addListener('end', () => {
        if (holding.current && !done) {
          if (partial) finals.push(partial);
          partial = '';
          listen();
        } else void finish();
      }),
    ];
    let done = false;
    const finish = async () => {
      if (done) return;
      done = true;
      subs.forEach((s) => s.remove());
      cleanup.current = null;
      setListening(false);
      const said = [...finals, partial].join('').trim();
      if (!said) {
        setError('nothing');
        return;
      }
      let score = 0;
      try {
        const db = await openDict();
        const [a, b] = await Promise.all([sentenceReading(db, target, lang), sentenceReading(db, said, lang)]);
        score = pronunciationScore(a, b);
      } catch {
        score = pronunciationScore(target, said);
      }
      setAttempt({ said, score, level: scoreLevel(score), uri });
    };
    cleanup.current = () => {
      done = true;
      subs.forEach((s) => s.remove());
      try {
        m.abort();
      } catch {
        // nada
      }
    };
    const plan = await recognitionPlan();
    let first = true;
    function listen() {
      try {
        // La grabación de tu voz llega por la misma vía que el modelo sin conexión; con el
        // servicio en línea no se guarda audio (no habrá "comparar"), pero sí la puntuación.
        m!.start(
          startOptions(plan, {
            recordingOptions: plan.onDevice && first ? { persist: true } : undefined,
            androidIntentOptions: {
              EXTRA_MASK_OFFENSIVE_WORDS: false,
              EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS: 4000,
              EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS: 4000,
            },
            iosCategory: { category: 'playAndRecord', categoryOptions: ['defaultToSpeaker'], mode: 'default' },
          }),
        );
        first = false;
      } catch {
        void finish();
      }
    }
    listen();
    // Si soltaste antes de que empezara a escuchar, se detiene enseguida.
    if (!holding.current) stop();
  };

  /** Al soltar el botón: deja de escuchar y procesa lo dicho. */
  const stop = () => {
    holding.current = false;
    try {
      speech()?.stop();
    } catch {
      // nada
    }
  };

  return { listening, attempt, error, start, stop, reset: () => setAttempt(null) };
}
