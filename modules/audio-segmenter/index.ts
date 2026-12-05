import { requireOptionalNativeModule } from 'expo';

/** Frase de audio: WAV 16 kHz mono y su posición en el video. */
export interface AudioSegment {
  uri: string;
  startMs: number;
  endMs: number;
}

interface AudioSegmenterNative {
  segment(url: string, maxSeconds: number): Promise<AudioSegment[]>;
  clearCache(): Promise<boolean>;
  addListener(event: 'onProgress', listener: (e: { progress: number }) => void): { remove: () => void };
}

/** Módulo nativo local (solo Android, en el development build). Null en Expo Go o iOS. */
export const AudioSegmenter = requireOptionalNativeModule<AudioSegmenterNative>('AudioSegmenter');
