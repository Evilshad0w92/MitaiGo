import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';

import type { UiLanguage } from '../settings/model';
import en from './en.json';
import es from './es.json';

export const resources = {
  es: { translation: es },
  en: { translation: en },
} as const;

let ready: Promise<unknown> | null = null;

export async function setUiLanguage(lang: UiLanguage): Promise<void> {
  if (!ready) {
    ready = i18next.use(initReactI18next).init({
      resources,
      lng: lang,
      fallbackLng: 'en',
      interpolation: { escapeValue: false },
    });
    await ready;
    return;
  }
  await ready;
  await i18next.changeLanguage(lang);
}

export const LINKS = {
  youtubeTerms: 'https://www.youtube.com/t/terms',
  googlePrivacy: 'https://policies.google.com/privacy',
} as const;
