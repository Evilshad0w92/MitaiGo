import Storage from 'expo-sqlite/kv-store';

import { AudioSegmenter } from '../../modules/audio-segmenter';
import { canTranscribe, transcribeFile } from '../lang/transcribe';
import { fetchSubtitleText, type CommonsVideo } from './commons';
import { parseSubtitles, type TimedLine } from './subtitles';

/**
 * Texto con tiempos de un video de Commons: sus subtítulos japoneses si existen o, si no,
 * la transcripción de su propio audio (convertido en el teléfono y reconocido por frases).
 * Se guarda en el almacenamiento clave-valor (expo-sqlite/kv-store), no en la base principal.
 */

export type TranscriptSource = 'subtitles' | 'speech';

export interface Transcript {
  source: TranscriptSource;
  lines: TimedLine[];
}

/** Límite de duración que se transcribe (memoria y tiempo razonables). */
export const MAX_TRANSCRIBE_S = 15 * 60;
const key = (name: string) => `transcript:${name}`;

export async function cachedTranscript(name: string): Promise<Transcript | null> {
  const raw = await Storage.getItemAsync(key(name));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Transcript;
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
  return lines.length ? save(v.name, { source: 'subtitles', lines }) : null;
}

/** ¿Este teléfono puede convertir y transcribir audio? (development build en Android). */
export function canTranscribeVideos(): boolean {
  return AudioSegmenter !== null && canTranscribe();
}

export type TranscribeStage = 'decode' | 'recognize';

export class TranscribeVideoError extends Error {
  constructor(public readonly reason: 'unavailable' | 'noAudio' | 'nothing' | 'unsupported' | 'failed') {
    super(reason);
  }
}

/** Convierte el audio a frases WAV y las transcribe una por una. */
export async function transcribeVideo(
  v: CommonsVideo,
  onProgress: (stage: TranscribeStage, progress: number, partial: TimedLine[]) => void,
  isCancelled: () => boolean,
): Promise<Transcript> {
  if (!AudioSegmenter || !canTranscribe()) throw new TranscribeVideoError('unavailable');
  const sub = AudioSegmenter.addListener('onProgress', (e) => onProgress('decode', e.progress, []));
  let segments;
  try {
    onProgress('decode', 0, []);
    segments = await AudioSegmenter.segment(v.audioUrl, MAX_TRANSCRIBE_S);
  } catch (e) {
    throw new TranscribeVideoError(String(e).includes('NO_AUDIO') ? 'noAudio' : 'failed');
  } finally {
    sub.remove();
  }
  console.log('DBG segments', segments.length, JSON.stringify(segments.slice(0, 3)));
  const lines: TimedLine[] = [];
  for (let i = 0; i < segments.length; i++) {
    if (isCancelled()) throw new TranscribeVideoError('failed');
    const s = segments[i];
    const res = await transcribeFile(s.uri);
    console.log('DBG seg', i, JSON.stringify(res));
    if ('error' in res) {
      if (res.error === 'audio-capture' || res.error === 'unavailable') throw new TranscribeVideoError('unsupported');
    } else if (res.text) {
      lines.push({ startS: s.startMs / 1000, endS: s.endMs / 1000, text: res.text });
    }
    onProgress('recognize', (i + 1) / segments.length, [...lines]);
  }
  void AudioSegmenter.clearCache().catch(() => {});
  if (lines.length === 0) throw new TranscribeVideoError('nothing');
  return save(v.name, { source: 'speech', lines });
}

/** Borra todas las transcripciones guardadas ("Borrar todos mis datos"). */
export async function clearTranscripts(): Promise<void> {
  await Storage.clearAsync();
}
