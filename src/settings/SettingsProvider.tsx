import { getLocales } from 'expo-localization';
import { useSQLiteContext } from 'expo-sqlite';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { USER_TABLES } from '../db/migrations';
import { setUiLanguage } from '../i18n';
import { defaultSettings, parseSettings, serializeSettings, type Settings } from './model';
import { clearTranscripts } from '../read/transcript';

interface SettingsContextValue {
  settings: Settings;
  update: (patch: Partial<Settings>) => Promise<void>;
  deleteAllData: () => Promise<void>;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

function deviceDefaults(): Settings {
  return defaultSettings(getLocales().map((l) => l.languageCode));
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const [settings, setSettings] = useState<Settings | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const rows = await db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM settings');
      const s = parseSettings(rows, deviceDefaults());
      await setUiLanguage(s.nativeLang);
      if (alive) setSettings(s);
    })();
    return () => {
      alive = false;
    };
  }, [db]);

  const update = useCallback(
    async (patch: Partial<Settings>) => {
      if (!settings) return;
      const next = { ...settings, ...patch };
      await db.withTransactionAsync(async () => {
        for (const r of serializeSettings(next)) {
          await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', r.key, r.value);
        }
        if (next.legalAcceptedAt === null) await db.runAsync("DELETE FROM settings WHERE key = 'legal_accepted_at'");
      });
      if (patch.nativeLang) await setUiLanguage(patch.nativeLang);
      setSettings(next);
    },
    [db, settings],
  );

  const deleteAllData = useCallback(async () => {
    await db.withTransactionAsync(async () => {
      for (const t of USER_TABLES) await db.execAsync(`DELETE FROM ${t}`);
    });
    // Transcripciones de videos de Commons (almacenamiento clave-valor aparte).
    await clearTranscripts().catch(() => {});
    const fresh = deviceDefaults();
    await setUiLanguage(fresh.nativeLang);
    setSettings(fresh);
  }, [db]);

  const value = useMemo(
    () => (settings ? { settings, update, deleteAllData } : null),
    [settings, update, deleteAllData],
  );

  if (!value) return null; // la carga dura milisegundos; el splash sigue visible
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings debe usarse dentro de <SettingsProvider>');
  return ctx;
}
