import {
  canFinishOnboarding,
  defaultSettings,
  parseSettings,
  pickUiLanguage,
  serializeSettings,
} from '../src/settings/model';

describe('pickUiLanguage', () => {
  it('elige el primer idioma soportado del dispositivo', () => {
    expect(pickUiLanguage(['ja', 'es-MX', 'en'])).toBe('es');
    expect(pickUiLanguage(['EN_us'])).toBe('en');
  });
  it('usa inglés si ninguno es soportado o la lista está vacía', () => {
    expect(pickUiLanguage(['ja', 'fr'])).toBe('en');
    expect(pickUiLanguage([])).toBe('en');
    expect(pickUiLanguage([null, undefined])).toBe('en');
  });
});

describe('parseSettings / serializeSettings', () => {
  const defaults = defaultSettings(['es']);

  it('sin filas devuelve los valores por defecto', () => {
    const s = parseSettings([], defaults);
    expect(s).toEqual(defaults);
    expect(s.onboarded).toBe(false);
    expect(s.dailyReviewCap).toBe(20);
  });

  it('ida y vuelta conserva los valores', () => {
    const s = {
      ...defaults,
      onboarded: true,
      nativeLang: 'en' as const,
      interests: ['gaming' as const, 'anime' as const],
      legalAcceptedAt: 1733300000000,
      dailyReviewCap: 35,
      defaultMode: 'read' as const,
    };
    expect(parseSettings(serializeSettings(s), defaults)).toEqual(s);
  });

  it('valores corruptos caen al valor por defecto', () => {
    const s = parseSettings(
      [
        { key: 'native_lang', value: 'klingon' },
        { key: 'interests', value: '{no es json' },
        { key: 'daily_review_cap', value: '-3' },
        { key: 'default_mode', value: 'x' },
        { key: 'legal_accepted_at', value: 'abc' },
      ],
      defaults,
    );
    expect(s.nativeLang).toBe('es');
    expect(s.interests).toEqual(defaults.interests);
    expect(s.dailyReviewCap).toBe(20);
    expect(s.defaultMode).toBe('ear');
    expect(s.legalAcceptedAt).toBeNull();
  });

  it('descarta intereses desconocidos', () => {
    const s = parseSettings([{ key: 'interests', value: '["gaming","porno","vlogs"]' }], defaults);
    expect(s.interests).toEqual(['gaming', 'vlogs']);
  });
});

describe('canFinishOnboarding', () => {
  it('exige al menos un interés y aceptar los términos', () => {
    expect(canFinishOnboarding(['gaming'], true)).toBe(true);
    expect(canFinishOnboarding([], true)).toBe(false);
    expect(canFinishOnboarding(['gaming'], false)).toBe(false);
  });
});
