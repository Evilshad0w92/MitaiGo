/** Modelo de ajustes: lógica pura, sin dependencias de React ni de SQLite (testeable). */

export const UI_LANGUAGES = ['es', 'en'] as const;
export type UiLanguage = (typeof UI_LANGUAGES)[number];

/** Intereses iniciales (PLAN.md §0). Las categorías salen de la API de YouTube; 'learners' es un grupo curado de canales. */
export const INTERESTS = ['gaming', 'anime', 'vlogs', 'learners'] as const;
export type Interest = (typeof INTERESTS)[number];

export const VIEW_MODES = ['ear', 'read', 'help'] as const;
export type ViewMode = (typeof VIEW_MODES)[number];

export interface Settings {
  onboarded: boolean;
  nativeLang: UiLanguage;
  interests: Interest[];
  legalAcceptedAt: number | null;
  dailyReviewCap: number;
  defaultMode: ViewMode;
}

export const DEFAULT_REVIEW_CAP = 20;

export function pickUiLanguage(localeCodes: readonly (string | null | undefined)[]): UiLanguage {
  for (const code of localeCodes) {
    const base = code?.toLowerCase().split(/[-_]/)[0];
    if (base && (UI_LANGUAGES as readonly string[]).includes(base)) return base as UiLanguage;
  }
  return 'en';
}

export function defaultSettings(deviceLocales: readonly (string | null | undefined)[]): Settings {
  return {
    onboarded: false,
    nativeLang: pickUiLanguage(deviceLocales),
    interests: [...INTERESTS],
    legalAcceptedAt: null,
    dailyReviewCap: DEFAULT_REVIEW_CAP,
    defaultMode: 'ear',
  };
}

type Row = { key: string; value: string };

function oneOf<T extends string>(allowed: readonly T[], v: unknown, fallback: T): T {
  return typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;
}

/** Convierte filas clave/valor en Settings. Valores corruptos caen al valor por defecto. */
export function parseSettings(rows: readonly Row[], defaults: Settings): Settings {
  const m = new Map(rows.map((r) => [r.key, r.value]));
  let interests = defaults.interests;
  const rawInterests = m.get('interests');
  if (rawInterests !== undefined) {
    try {
      const arr: unknown = JSON.parse(rawInterests);
      if (Array.isArray(arr)) {
        interests = arr.filter((x): x is Interest => (INTERESTS as readonly unknown[]).includes(x));
      }
    } catch {
      // se conserva el valor por defecto
    }
  }
  const cap = Number.parseInt(m.get('daily_review_cap') ?? '', 10);
  const accepted = Number.parseInt(m.get('legal_accepted_at') ?? '', 10);
  return {
    onboarded: m.get('onboarded') === '1',
    nativeLang: oneOf(UI_LANGUAGES, m.get('native_lang'), defaults.nativeLang),
    interests,
    legalAcceptedAt: Number.isFinite(accepted) ? accepted : null,
    dailyReviewCap: Number.isFinite(cap) && cap > 0 ? cap : defaults.dailyReviewCap,
    defaultMode: oneOf(VIEW_MODES, m.get('default_mode'), defaults.defaultMode),
  };
}

export function serializeSettings(s: Settings): Row[] {
  const rows: Row[] = [
    { key: 'onboarded', value: s.onboarded ? '1' : '0' },
    { key: 'native_lang', value: s.nativeLang },
    { key: 'interests', value: JSON.stringify(s.interests) },
    { key: 'daily_review_cap', value: String(s.dailyReviewCap) },
    { key: 'default_mode', value: s.defaultMode },
  ];
  if (s.legalAcceptedAt !== null) rows.push({ key: 'legal_accepted_at', value: String(s.legalAcceptedAt) });
  return rows;
}

/** El onboarding sólo puede terminar con al menos un interés y los términos aceptados. */
export function canFinishOnboarding(interests: readonly Interest[], legalAccepted: boolean): boolean {
  return interests.length > 0 && legalAccepted;
}
