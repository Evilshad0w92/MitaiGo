import { requireOptionalNativeModule } from 'expo';

/** Frase de audio: WAV 16 kHz mono y su posición en el video. */
export interface AudioSegment {
  uri: string;
  startMs: number;
  endMs: number;
}

interface AudioSegmenterNative {
  /** Frases de [startS, startS + lengthS] y si se llegó al final del audio. */
  segmentRange(url: string, startS: number, lengthS: number): Promise<{ segments: AudioSegment[]; end: boolean }>;
  clearCache(): Promise<boolean>;
  /** Descarga (una vez) el video a la caché y devuelve su file:// URI. */
  download(url: string): Promise<string>;
  clearMedia(): Promise<boolean>;
  addListener(event: 'onProgress', listener: (e: { progress: number; stage?: string }) => void): { remove: () => void };
}

/** Módulo nativo local (solo Android, en el development build). Null en Expo Go o iOS. */
export const AudioSegmenter = requireOptionalNativeModule<AudioSegmenterNative>('AudioSegmenter');
