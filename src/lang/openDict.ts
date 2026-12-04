import { importDatabaseFromAssetAsync, openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';

/**
 * Diccionario JMdict (EDRDG, CC BY-SA 4.0) empaquetado como base de datos de solo lectura,
 * separada de la base del usuario. Se genera con tools/build-dict.mjs.
 * Cambia el nombre cuando se regenere el diccionario para que se vuelva a importar.
 */
const DICT_NAME = 'jmdict-2026-11-30.db';

let opening: Promise<SQLiteDatabase> | null = null;

export function openDict(): Promise<SQLiteDatabase> {
  opening ??= (async () => {
    await importDatabaseFromAssetAsync(DICT_NAME, { assetId: require('../../assets/dict/jmdict.db') });
    return openDatabaseAsync(DICT_NAME);
  })().catch((e) => {
    opening = null;
    throw e;
  });
  return opening;
}
