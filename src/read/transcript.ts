import Storage from 'expo-sqlite/kv-store';

import { AudioSegmenter } from '../../modules/audio-segmenter';
import { canTranscribe, transcribeFile } from '../lang/transcribe';
import { fetchSubtitleText, type CommonsVideo } from './commons';
import { parseSubtitles, type TimedLine } from './subtitles';

/**
 * Texto con tiempos de un video de Commons: sus subtítulos japoneses si existen o, si no,
 * la transcripción de su propio audio, por tramos (convertido en el teléfono y reconocido
 * frase a frase). Se guarda en el almacenamiento clave-valor (expo-sqlite/kv-store) a medida
 * que avanza, para retomar donde se quedó.
 */

export type TranscriptSource = 'subtitles' | 'speech';

export interface Transcript {
  source: TranscriptSource;
  lines: TimedLine[];
  /** false mientras falte transcribir parte del video. */
  complete: boolean;
  /** Segundo desde el que continuar si no está completo. */
  nextFromS?: number;
}

/** Tramo que se convierte de una vez: corto para que el texto aparezca enseguida. */
export const CHUNK_S = 30;
const key = (name: string) => `transcript:${name}`;

export async function cachedTranscript(name: string): Promise<Transcript | null> {
  const raw = await Storage.getItemAsync(key(name));
  if (!raw) return null;
  try {
    const t = JSON.parse(raw) as Transcript;
    // Una transcripción "terminada" sin frases es un intento fallido: se vuelve a intentar.
    if ((t.complete ?? true) && t.lines.length === 0) return null;
    return { ...t, complete: t.complete ?? true };
  } catch {
    return null;
  }
}

async function save(name: string, t: Transcript): Promise<Transcript> {
  await Storage.setItemAsync(key(name), JSON.stringify(t));
  return t;
}

export async function loadSubtitles(v: CommonsVideo): Promise<Transcript | null> {
  const raw = await fetchSubtitleText(v.name);
  const lines = raw ? parseSubtitles(raw) : [];
  return lines.length ? save(v.name, { source: 'subtitles', lines, complete: true }) : null;
}

/** ¿Este teléfono puede convertir y transcribir audio? (development build en Android). */
export function canTranscribeVideos(): boolean {
  return AudioSegmenter !== null && canTranscribe();
}

export class TranscribeVideoError extends Error {
  constructor(
    public readonly reason: 'unavailable' | 'noAudio' | 'nothing' | 'unsupported' | 'failed',
    public readonly detail: string | null = null,
  ) {
    super(reason);
  }
}

/**
 * Transcribe el video por tramos desde `fromS` (o desde donde se quedó), avisando con cada frase
 * nueva. La última frase de un tramo puede estar cortada: se descarta y el siguiente tramo
 * empieza en ella.
 */
export async function transcribeVideo(
  v: CommonsVideo,
  previous: TimedLine[],
  fromS: number,
  onUpdate: (lines: TimedLine[], doneUntilS: number) => void,
  isCancelled: () => boolean,
  onStep: (step: string) => void = () => {},
): Promise<Transcript> {
  const step = (msg: string) => {
    console.log('[Leer]', msg);
    onStep(msg);
  };
  const seg = AudioSegmenter;
  if (!seg || !canTranscribe()) throw new TranscribeVideoError('unavailable');
  // Primero se descarga el video al teléfono (con avance); luego se lee por tramos en local.
  let source: string;
  step('descargando el video…');
  const sub = seg.addListener('onProgress', (e) => {
    if (e.stage === 'download') onStep(`descargando el video… ${Math.round(e.progress * 100)}%`);
  });
  try {
    source = await seg.download(v.audioUrl);
  } catch (e) {
    step(`error de descarga: ${String(e)}`);
    throw new TranscribeVideoError('failed');
  } finally {
    sub.remove();
  }
  const lines = [...previous];
  let from = fromS;
  let lastRecognitionError: string | null = null;
  let end = false;
  while (!end) {
    if (isCancelled()) return save(v.name, { source: 'speech', lines, complete: false, nextFromS: from });
    let res;
    const t0 = Date.now();
    step(`audio ${Math.round(from)}–${Math.round(from + CHUNK_S)} s`);
    try {
      res = await seg.segmentRange(source, from, CHUNK_S);
    } catch (e) {
      step(`error de audio: ${String(e)}`);
      throw new TranscribeVideoError(String(e).includes('NO_AUDIO') ? 'noAudio' : 'failed');
    }
    step(`${res.segments.length} frases en ${((Date.now() - t0) / 1000).toFixed(1)} s${res.end ? ' (fin)' : ''}`);
    end = res.end;
    const segments = [...res.segments];
    let next = from + CHUNK_S;
    if (!end && segments.length > 1) {
      const cut = segments.pop()!;
      next = Math.max(from + 1, cut.startMs / 1000);
    }
    for (const [i, s] of segments.entries()) {
      if (isCancelled()) return save(v.name, { source: 'speech', lines, complete: false, nextFromS: s.startMs / 1000 });
      step(`reconociendo ${i + 1}/${segments.length}`);
      const r = await transcribeFile(s.uri);
      if ('error' in r) {
        lastRecognitionError = r.error;
        step(`reconocimiento: ${r.error}`);
      }
      if ('error' in r) {
        if (r.error === 'audio-capture' || r.error === 'unavailable') throw new TranscribeVideoError('unsupported');
      } else if (!r.text) {
        step('frase sin texto reconocido');
      } else if (r.text) {
        lines.push({ startS: s.startMs / 1000, endS: s.endMs / 1000, text: r.text });
        onUpdate([...lines], s.endMs / 1000);
      }
    }
    from = next;
    onUpdate([...lines], from);
    if (lines.length > 0) await save(v.name, { source: 'speech', lines, complete: end, nextFromS: from });
    void seg.clearCache().catch(() => {});
  }
  void seg.clearMedia().catch(() => {});
  if (lines.length === 0) {
    await Storage.removeItemAsync(key(v.name));
    throw new TranscribeVideoError(lastRecognitionError ? 'failed' : 'nothing', lastRecognitionError);
  }
  return { source: 'speech', lines, complete: true };
}

/** Borra todas las transcripciones guardadas ("Borrar todos mis datos"). */
export async function clearTranscripts(): Promise<void> {
  await Storage.clearAsync();
}
