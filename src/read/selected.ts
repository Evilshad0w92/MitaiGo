import type { CommonsVideo } from './commons';

/** Videos ya cargados en la lista, para abrir el detalle sin volver a pedirlos. */
const byName = new Map<string, CommonsVideo>();
const subtitled = new Set<string>();

export function remember(videos: CommonsVideo[], withSubtitles: Set<string>): void {
  for (const v of videos) byName.set(v.name, v);
  for (const n of withSubtitles) subtitled.add(n);
}

export const findVideo = (name: string) => byName.get(name) ?? null;
export const hasSubtitles = (name: string) => subtitled.has(name);
