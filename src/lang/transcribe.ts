import { Platform } from 'react-native';
import type {
  ExpoSpeechRecognitionModuleType,
  ExpoSpeechRecognitionOptions,
} from 'expo-speech-recognition/build/ExpoSpeechRecognitionModule.types';

/**
 * Reconocimiento de voz del teléfono (lo que suena por la bocina). Usa el modelo japonés sin
 * conexión si está instalado; si no, el servicio en línea de Google (aprobado por el usuario).
 * Necesita un development build: en Expo Go el módulo nativo no existe y queda desactivado.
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

/**
 * Al empezar a escuchar, el reconocedor de Google pide el foco de audio y el WebView pausa el
 * video. Quien reproduce video se suscribe aquí para reanudarlo si la pausa llega justo después.
 */
const startListeners = new Set<() => void>();
export function onRecognizerStart(fn: () => void): () => void {
  startListeners.add(fn);
  return () => startListeners.delete(fn);
}
export function markRecognizerStart(): void {
  startListeners.forEach((fn) => fn());
}

export function canTranscribe(): boolean {
  try {
    return speech()?.isRecognitionAvailable() ?? false;
  } catch {
    return false;
  }
}

/** Servicios de Android que hacen el reconocimiento sin conexión en la mayoría de teléfonos. */
const ON_DEVICE_PACKAGES = ['com.google.android.as', 'com.google.android.tts'];

export interface RecognitionPlan {
  /** Modelo japonés instalado en el teléfono: reconocimiento continuo, sin red y sin pitidos. */
  onDevice: boolean;
  servicePackage?: string;
}

let planCache: Promise<RecognitionPlan> | null = null;

async function findPlan(m: ExpoSpeechRecognitionModuleType): Promise<RecognitionPlan> {
  if (Platform.OS !== 'android') return { onDevice: false };
  let services: string[] = [];
  try {
    services = m.getSpeechRecognitionServices();
  } catch {
    // sin lista: se prueban los conocidos
  }
  const known = ON_DEVICE_PACKAGES.filter((p) => services.length === 0 || services.includes(p));
  for (const pkg of [...known, undefined]) {
    try {
      const { installedLocales } = await m.getSupportedLocales(pkg ? { androidRecognitionServicePackage: pkg } : {});
      if (installedLocales.some((l) => l.toLowerCase().startsWith('ja')))
        return { onDevice: true, servicePackage: pkg };
    } catch {
      // este servicio no responde; probar el siguiente
    }
  }
  return { onDevice: false };
}

export function recognitionPlan(refresh = false): Promise<RecognitionPlan> {
  const m = speech();
  if (!m) return Promise.resolve({ onDevice: false });
  if (refresh || !planCache) planCache = findPlan(m);
  return planCache;
}

/**
 * Opciones de inicio según el plan. Sin modelo instalado, el modo continuo de Android (sesión
 * segmentada) no da resultados con el servicio en línea, así que se usan sesiones cortas que
 * se reinician solas.
 */
export function startOptions(
  plan: RecognitionPlan,
  extra: Partial<ExpoSpeechRecognitionOptions> = {},
): ExpoSpeechRecognitionOptions {
  return {
    lang: LANG,
    interimResults: true,
    maxAlternatives: 1,
    continuous: plan.onDevice || Platform.OS === 'ios',
    requiresOnDeviceRecognition: plan.onDevice,
    addsPunctuation: plan.onDevice,
    androidRecognitionServicePackage: plan.servicePackage,
    androidIntentOptions: { EXTRA_MASK_OFFENSIVE_WORDS: false },
    volumeChangeEventOptions: { enabled: true, intervalMillis: 250 },
    iosCategory: { category: 'playAndRecord', categoryOptions: ['defaultToSpeaker', 'mixWithOthers'], mode: 'default' },
    ...extra,
  };
}

/** Abre la descarga del modelo japonés sin conexión (Android 13+). */
export async function downloadOfflineJapanese(): Promise<string> {
  const m = speech();
  if (!m) return 'unavailable';
  try {
    const res = await m.androidTriggerOfflineModelDownload({ locale: LANG });
    planCache = null;
    return res.status;
  } catch (e) {
    return e instanceof Error ? e.message : 'failed';
  }
}

/** Datos para diagnosticar en el teléfono por qué no se reconoce nada. */
export async function diagnostics(): Promise<string> {
  const m = speech();
  if (!m) return 'sin módulo (Expo Go)';
  const parts: string[] = [`disponible: ${canTranscribe()}`];
  try {
    parts.push(`servicios: ${m.getSpeechRecognitionServices().join(', ') || '—'}`);
    parts.push(`por defecto: ${m.getDefaultRecognitionService().packageName || '—'}`);
  } catch {
    // sin datos
  }
  const plan = await recognitionPlan(true);
  parts.push(plan.onDevice ? `modelo japonés: sí (${plan.servicePackage ?? 'por defecto'})` : 'modelo japonés: no');
  return parts.join(' · ');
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
  const plan = await recognitionPlan();

  return new Promise((resolve) => {
    const finals: string[] = [];
    let partial = '';
    let done = false;
    let started = false;
    let lastError: string | null = null;
    const deadline = Date.now() + ms;
    const subs = [
      m.addListener('start', () => {
        if (!started) startPlayback();
        started = true;
      }),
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
        lastError = e.error;
      }),
      // Las sesiones cortas terminan con el silencio: se reinician hasta acabar el tramo.
      m.addListener('end', () => {
        if (done) return;
        const fatal = lastError === 'not-allowed' || lastError === 'audio-capture';
        if (Date.now() < deadline - 300 && !fatal) {
          if (partial) finals.push(partial);
          partial = '';
          listen();
        } else finish();
      }),
    ];
    const timer = setTimeout(() => {
      try {
        m.stop();
      } catch {
        finish();
      }
    }, ms);

    function finish() {
      if (done) return;
      done = true;
      clearTimeout(timer);
      subs.forEach((s) => s.remove());
      const text = [...finals, partial].join('').trim();
      if (text) resolve({ text });
      else resolve({ error: lastError && lastError !== 'no-speech' ? 'failed' : 'nothing' });
    }

    function listen() {
      try {
        markRecognizerStart();
        m!.start(startOptions(plan));
      } catch {
        finish();
      }
    }
    listen();
  });
}

export function abortTranscription(): void {
  try {
    speech()?.abort();
  } catch {
    // nada que cancelar
  }
}

/** Codificación PCM de 16 bits (android.media.AudioFormat.ENCODING_PCM_16BIT). */
const ENCODING_PCM_16BIT = 2;
const FILE_TIMEOUT_MS = 25_000;

/**
 * Transcribe un WAV 16 kHz mono (una frase del video, ya convertida). No usa el micrófono.
 * Android 13+ e iOS; si el teléfono no lo permite, el reconocedor responde 'audio-capture'.
 */
export async function transcribeFile(uri: string): Promise<{ text: string } | { error: string }> {
  const m = speech();
  if (!m || !canTranscribe()) return { error: 'unavailable' };
  const plan = await recognitionPlan();
  const first = await recognizeFileOnce(m, uri, plan);
  // Si el modelo sin conexión falla o no responde con archivos, se reintenta en línea.
  if (plan.onDevice && 'error' in first && first.error !== 'audio-capture') {
    console.log('[Leer] reintento en línea tras', first.error);
    return recognizeFileOnce(m, uri, { onDevice: false });
  }
  return first;
}

function recognizeFileOnce(
  m: ExpoSpeechRecognitionModuleType,
  uri: string,
  plan: RecognitionPlan,
): Promise<{ text: string } | { error: string }> {
  return new Promise((resolve) => {
    const finals: string[] = [];
    let partial = '';
    let lastError: string | null = null;
    let done = false;
    const subs = [
      m.addListener('result', (e) => {
        const text = e.results[0]?.transcript ?? '';
        if (e.isFinal) {
          if (text) finals.push(text);
          partial = '';
        } else partial = text;
      }),
      m.addListener('error', (e) => {
        lastError = e.error;
      }),
      m.addListener('end', () => finish()),
    ];
    // Algunos servicios no avisan del final con archivos: tras el límite se cancela y se sigue.
    const timer = setTimeout(() => {
      lastError ??= 'timeout';
      try {
        m.abort();
      } catch {
        // nada
      }
      finish();
    }, FILE_TIMEOUT_MS);
    function finish() {
      if (done) return;
      done = true;
      clearTimeout(timer);
      subs.forEach((s) => s.remove());
      const text = [...finals, partial].join('').trim();
      if (text || !lastError || lastError === 'no-speech') resolve({ text });
      else resolve({ error: lastError });
    }
    try {
      markRecognizerStart();
      m.start(
        startOptions(plan, {
          continuous: false,
          interimResults: false,
          volumeChangeEventOptions: { enabled: false },
          audioSource: { uri, audioChannels: 1, audioEncoding: ENCODING_PCM_16BIT, sampleRate: 16000 },
        }),
      );
    } catch (e) {
      lastError = `start: ${e instanceof Error ? e.message : String(e)}`;
      finish();
    }
  });
}
