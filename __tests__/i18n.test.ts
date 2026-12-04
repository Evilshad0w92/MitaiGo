import en from '../src/i18n/en.json';
import es from '../src/i18n/es.json';
import { INTERESTS, UI_LANGUAGES } from '../src/settings/model';

function keys(obj: object, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    v && typeof v === 'object' ? keys(v as object, `${prefix}${k}.`) : [`${prefix}${k}`],
  );
}

describe('traducciones', () => {
  it('español e inglés tienen exactamente las mismas claves', () => {
    expect(keys(es).sort()).toEqual(keys(en).sort());
  });

  it('ningún texto está vacío', () => {
    for (const dict of [es, en]) {
      for (const k of keys(dict)) {
        const v = k.split('.').reduce<unknown>((o, p) => (o as Record<string, unknown>)[p], dict);
        expect(typeof v === 'string' && v.trim().length > 0).toBe(true);
      }
    }
  });

  it('cada interés e idioma tiene etiqueta', () => {
    for (const i of INTERESTS) expect(es.interest[i]).toBeTruthy();
    for (const l of UI_LANGUAGES) expect(es.lang[l]).toBeTruthy();
  });
});
