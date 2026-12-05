/**
 * Videos en japonés de Wikimedia Commons (licencias libres revisadas por la comunidad).
 * Se reproducen y su audio se puede convertir y transcribir legalmente, a diferencia de YouTube.
 * Servicio de red aprobado por el usuario el 2026-12-04.
 */

const API = 'https://commons.wikimedia.org/w/api.php';
/** Wikimedia pide identificar al cliente; se usa un nombre genérico, sin datos personales. */
export const HEADERS = { 'User-Agent': 'MitaiGo/1.0 (language-learning app)', 'Api-User-Agent': 'MitaiGo/1.0' };
const SEARCH = 'filetype:video deepcat:"Videos in Japanese"';
const PAGE = 30;

/** Licencias que permiten reutilizar (con atribución); cualquier otra se descarta. */
const ALLOWED_LICENSE = /^(CC BY(-SA)? [\d.]+|CC0|Public domain|PD.*)/i;
/** Archivos con la licencia en duda o en proceso de borrado. */
const DOUBTFUL_CATEGORY = /License review needed|Deletion requests|Copyright violations|Unknown copyright/i;

export interface CommonsVideo {
  /** Nombre del archivo sin el prefijo "File:". */
  name: string;
  title: string;
  durationS: number;
  thumbUrl: string | null;
  /** Video para reproducir (480p si existe). */
  playUrl: string;
  /** Versión de la que se extrae el audio para transcribir. */
  audioUrl: string;
  license: string;
  licenseUrl: string | null;
  author: string;
  pageUrl: string;
}

interface Derivative {
  src: string;
  type?: string;
  transcodekey?: string;
}

interface RawPage {
  title: string;
  index?: number;
  videoinfo?: {
    url: string;
    mime: string;
    duration?: number;
    thumburl?: string;
    descriptionurl: string;
    derivatives?: Derivative[];
    extmetadata?: Record<string, { value: string } | undefined>;
  }[];
}

const stripHtml = (s: string) =>
  s
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

const pick = (ds: Derivative[], key: string) => ds.find((d) => d.transcodekey === key)?.src;

/** Convierte una página de la API en video utilizable, o null si no cumple licencia o formato. */
export function toCommonsVideo(p: RawPage): CommonsVideo | null {
  const v = p.videoinfo?.[0];
  if (!v || !(v.mime.startsWith('video/') || v.mime === 'application/ogg')) return null;
  const meta = v.extmetadata ?? {};
  const license = meta.LicenseShortName?.value ?? '';
  if (!ALLOWED_LICENSE.test(license)) return null;
  if (DOUBTFUL_CATEGORY.test(meta.Categories?.value ?? '')) return null;
  const ds = v.derivatives ?? [];
  const name = p.title.replace(/^File:/, '');
  return {
    name,
    title: stripHtml(meta.ObjectName?.value ?? '') || name.replace(/\.[^.]+$/, ''),
    durationS: Math.round(v.duration ?? 0),
    thumbUrl: v.thumburl ?? null,
    playUrl: pick(ds, '480p.vp9.webm') ?? pick(ds, '360p.webm') ?? pick(ds, '480p.webm') ?? v.url,
    // El audio de la versión 240p viene muy comprimido (~6 kbps); la de 480p se entiende mejor.
    audioUrl: pick(ds, '480p.vp9.webm') ?? pick(ds, '360p.webm') ?? pick(ds, '240p.vp9.webm') ?? v.url,
    license,
    licenseUrl: meta.LicenseUrl?.value ?? null,
    author: stripHtml(meta.Artist?.value ?? meta.Attribution?.value ?? '') || '—',
    pageUrl: v.descriptionurl,
  };
}

/** URLSearchParams de React Native no admite todo; se codifica a mano. */
function encode(params: Record<string, string>): string {
  return Object.entries(params)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');
}

async function api(params: Record<string, string>, post = false): Promise<unknown> {
  const body = encode({ format: 'json', formatversion: '1', ...params });
  const res = post
    ? await fetch(API, {
        method: 'POST',
        headers: { ...HEADERS, 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
      })
    : await fetch(`${API}?${body}`, { headers: HEADERS });
  if (!res.ok) throw new Error(`commons ${res.status}`);
  return res.json();
}

export interface CommonsPage {
  items: CommonsVideo[];
  /** Nombres con subtítulos japoneses en Commons. */
  withSubtitles: Set<string>;
  nextOffset: number | null;
}

/** Una página de videos en japonés, ordenados por relevancia de la búsqueda de Commons. */
export async function fetchCommonsVideos(offset = 0): Promise<CommonsPage> {
  const data = (await api({
    action: 'query',
    generator: 'search',
    gsrnamespace: '6',
    gsrsearch: SEARCH,
    gsrlimit: String(PAGE),
    gsroffset: String(offset),
    prop: 'videoinfo',
    viprop: 'url|mime|size|extmetadata|derivatives',
    viurlwidth: '480',
    viextmetadatafilter: 'LicenseShortName|LicenseUrl|Artist|Attribution|ObjectName|Categories',
  })) as { query?: { pages?: Record<string, RawPage> }; continue?: { gsroffset?: number } };
  const pages = Object.values(data.query?.pages ?? {}).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  const items = pages.map(toCommonsVideo).filter((v): v is CommonsVideo => v !== null);
  return {
    items,
    withSubtitles: await subtitleNames(items.map((v) => v.name)),
    nextOffset: data.continue?.gsroffset ?? null,
  };
}

const subtitlePage = (name: string) => `TimedText:${name}.ja.srt`;

async function subtitleNames(names: string[]): Promise<Set<string>> {
  if (names.length === 0) return new Set();
  const data = (await api({ action: 'query', titles: names.map(subtitlePage).join('|') }, true)) as {
    query?: { pages?: Record<string, { title: string; missing?: string; invalid?: string }> };
  };
  const found = new Set(
    Object.values(data.query?.pages ?? {})
      .filter((p) => p.missing === undefined && p.invalid === undefined)
      .map((p) => p.title),
  );
  return new Set(names.filter((n) => found.has(subtitlePage(n))));
}

/** Texto del subtítulo japonés (SRT), o null si no existe. */
export async function fetchSubtitleText(name: string): Promise<string | null> {
  const url = `https://commons.wikimedia.org/w/index.php?title=${encodeURIComponent(subtitlePage(name))}&action=raw`;
  const res = await fetch(url, { headers: HEADERS });
  return res.ok ? res.text() : null;
}
