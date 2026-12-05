import type { ExpoSpeechRecognitionModuleType } from 'expo-speech-recognition/build/ExpoSpeechRecognitionModule.types';

/**
 * Transcripción de lo que suena (el tramo del video por el altavoz) con el reconocimiento de
 * voz del teléfono. Usa el modelo sin conexión de japonés si está instalado; si no, el servicio
 * en línea de Google (aprobado por el usuario). Necesita un development build: en Expo Go el
 * módulo nativo no existe y la función queda desactivada.
 */

let mod: ExpoSpeechRecognitionModuleType | null | undefined;

export function speech(): ExpoSpeechRecognitionModuleType | null {
  if (mod === undefined) {
    try {
      // Carga opcional: en Expo Go el módulo nativo no existe.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      mod = (require('expo-speech-recognition') as { ExpoSpeechRecognitionModule: ExpoSpeechRecognitionModuleType })
        .ExpoSpeechRecognitionModule;
    } catch {
      mod = null;
    }
  }
  return mod;
}

export const LANG = 'ja-JP';

export function canTranscribe(): boolean {
  try {
    return speech()?.isRecognitionAvailable() ?? false;
  } catch {
    return false;
  }
}

export async function hasOfflineJapanese(m: ExpoSpeechRecognitionModuleType): Promise<boolean> {
  try {
    const { installedLocales } = await m.getSupportedLocales({});
    return installedLocales.some((l) => l.toLowerCase().startsWith('ja'));
  } catch {
    return false;
  }
}

export type TranscribeError = 'unavailable' | 'denied' | 'nothing' | 'failed';

export interface Transcription {
  /** Se llama con el texto parcial mientras escucha. */
  onPartial?: (text: string) => void;
}

/**
 * Escucha durante `ms` milisegundos y devuelve lo reconocido.
 * `startPlayback` se llama justo cuando el micrófono ya está escuchando.
 */
export async function transcribe(
  ms: number,
  startPlayback: () => void,
  { onPartial }: Transcription = {},
): Promise<{ text: string } | { error: TranscribeError }> {
  const m = speech();
  if (!m || !canTranscribe()) return { error: 'unavailable' };
  const perm = await m.requestPermissionsAsync();
  if (!perm.granted) return { error: 'denied' };
  const offline = await hasOfflineJapanese(m);

  return new Promise((resolve) => {
    const finals: string[] = [];
    let partial = '';
    let done = false;
    const subs = [
      m.addListener('start', () => startPlayback()),
      m.addListener('result', (e) => {
        const text = e.results[0]?.transcript ?? '';
        if (e.isFinal) {
          if (text) finals.push(text);
          partial = '';
        } else {
          partial = text;
        }
        onPartial?.([...finals, partial].join(''));
      }),
      m.addListener('error', (e) => {
        // "no-speech" al final no es un fallo: simplemente no se oyó nada más.
        if (e.error !== 'no-speech' && e.error !== 'aborted') finish(finals.length ? undefined : 'failed');
      }),
      m.addListener('end', () => finish()),
    ];
    const timer = setTimeout(() => m.stop(), ms);

    function finish(err?: TranscribeError) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      subs.forEach((s) => s.remove());
      const text = [...finals, partial].join('').trim();
      if (err) resolve({ error: err });
      else if (!text) resolve({ error: 'nothing' });
      else resolve({ text });
    }

    try {
      m.start({
        lang: LANG,
        interimResults: true,
        continuous: true,
        maxAlternatives: 1,
        requiresOnDeviceRecognition: offline,
        addsPunctuation: offline,
        androidIntentOptions: {
          EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS: ms,
          EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS: ms,
          EXTRA_MASK_OFFENSIVE_WORDS: false,
        },
        iosCategory: {
          category: 'playAndRecord',
          categoryOptions: ['defaultToSpeaker', 'mixWithOthers'],
          mode: 'default',
        },
      });
    } catch {
      finish('failed');
    }
  });
}

export function abortTranscription(): void {
  try {
    speech()?.abort();
  } catch {
    // nada que cancelar
  }
}
