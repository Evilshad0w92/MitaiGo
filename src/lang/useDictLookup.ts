import { useEffect, useState } from 'react';

import type { UiLanguage } from '../settings/model';
import { lookup, type DictEntry } from './dict';
import { openDict } from './openDict';

const DEBOUNCE_MS = 200;

/** Sugerencias de JMdict mientras escribes (en kanji, kana o romaji). */
export function useDictLookup(text: string, lang: UiLanguage): DictEntry[] {
  const [results, setResults] = useState<{ text: string; items: DictEntry[] }>({ text: '', items: [] });

  useEffect(() => {
    const q = text.trim();
    if (!q) return;
    let cancelled = false;
    const id = setTimeout(async () => {
      try {
        const items = await lookup(await openDict(), q, lang);
        if (!cancelled) setResults({ text: q, items });
      } catch {
        if (!cancelled) setResults({ text: q, items: [] });
      }
    }, DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(id);
    };
  }, [text, lang]);

  // Si el texto cambió y aún no hay respuesta, no se muestran sugerencias viejas.
  return results.text === text.trim() ? results.items : [];
}
