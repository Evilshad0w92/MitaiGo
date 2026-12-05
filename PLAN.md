# MitaiGo — Plan técnico (Fase 0, versión 3: feed de YouTube en japonés)

Este documento es solo el plan; todavía no hay código de la app. Paquetes, canales y políticas se verificaron el 2026-12-04.

## 0. Idea central

Abres la app y aparece un **feed de videos en japonés elegido por un algoritmo** que aprende de lo que ves. No tienes que buscar ni pegar enlaces. Encima de cada video hay herramientas para **escuchar, leer, guardar momentos y repasar**. Es tu método con el inglés (horas de contenido real que te interesa), pero con apoyo.

- **Ahora:** solo para tu uso personal. Intereses iniciales: gaming, anime, vlogs y japonés para estudiantes.
- **Después:** publicación abierta, con todos los intereses que cada usuario quiera. El diseño ya lo contempla (ver §8).

**Cambio a una restricción que aprobaste antes:** en lugar de "sin claves de API", ahora se usa **una clave gratuita de la YouTube Data API v3**, restringida a la app. La elegiste tú. No hay backend ni costo.

## 1. Fuentes de videos (todas legales y gratis)

| Fuente | Cómo | Costo de cuota |
|---|---|---|
| **Tendencias de Japón por categoría** | `videos.list?chart=mostPopular&regionCode=JP&videoCategoryId=…`. Categorías: Gaming (20), Cine y animación (1), Entretenimiento (24), Personas y blogs (22), Estilo y consejos (26). Viajes (19) no existe para JP ("Requested entity was not found", comprobado en la Fase 1). Personas y blogs (22) solo trae ~3 videos. | 1 unidad por cada 50 videos |
| **Canales semilla verificados** | RSS público `youtube.com/feeds/videos.xml?channel_id=…`, que trae los últimos 15 videos | 0 |
| **Canales descubiertos** | Si un canal de las tendencias te gusta (lo ves completo o guardas momentos), pasa a seguirse por RSS | 0 |
| **Metadatos y filtros** | `videos.list?id=…` (hasta 50 IDs por llamada), con las partes `snippet, contentDetails, status` | 1 unidad por cada 50 videos |
| **Wikimedia Commons** (pestaña Leer) | API de Commons: videos en japonés con licencia libre (CC BY/BY-SA/CC0/PD; se excluyen los que están en revisión de licencia) y sus subtítulos `TimedText`. Si no hay subtítulos, el audio se convierte en el teléfono (módulo local `modules/audio-segmenter`) y se transcribe por frases. Aprobado por el usuario el 2026-12-04. | 0 |
| **Reconocimiento de voz** (transcripción del momento, texto en vivo, práctica) | Reconocimiento del teléfono (`expo-speech-recognition`). Usa el modelo japonés sin conexión si está instalado; si no, el servicio en línea de Google. Aprobado por el usuario el 2026-12-04. | 0 (no usa la cuota de YouTube) |

La cuota es de 10.000 unidades al día. Un refresco del feed cuesta unas 10 unidades, así que para uso personal sobra.

### Canales semilla verificados

Para verificarlos, cada handle se resolvió a su channel ID y se comprobó que su RSS respondiera con contenido en japonés.

| Interés | Canal | Channel ID |
|---|---|---|
| Japonés para estudiantes | EASY JAPANESE PODCAST (@EasyJapanese) | UC16-9M0osgdFbLKXvCwpXaw |
| Japonés para estudiantes | 日本語の森 (@nihongonomori2013) | UCVx6RFaEAg46xfAsD2zz16w |
| Japonés para estudiantes | Miku Real Japanese (@MikuRealJapanese) | UCsQCbl3a9FtYvA55BxdzYiQ |
| Japonés para estudiantes | Nihongo con Teppei (@NihongoconTeppei), pensado para hispanohablantes | UCH88l3_ltyJm67gAFzDFNRw |
| Anime (oficial) | TOHO animation チャンネル (@TOHOanimation) | UC14Yc2Qv92DMuyNRlHvpo2Q |
| Anime (oficial) | KADOKAWAanime (@KADOKAWAanime) | UCY5fcqgSrQItPAX_Z5Frmwg |
| Japonés para estudiantes | Japanese with Asami (@asamijapanese), verificado con la API en la Fase 1 | UCMC02-lmky5-TY9e_N0X6oQ |

- **Resuelto en la Fase 1:** ANIPLEX channel queda descartado porque la API reporta 0 videos públicos. "Comprehensible Japanese" no se encontró por handle ni por búsqueda. La búsqueda sí devolvió otros canales de input comprensible (にほんごのじかん, Masa), pero todavía no los he revisado.
- **Descartados**: Muse Asia, porque publica doblajes en inglés.
- **Gaming y vlogs** salen sobre todo de las tendencias de Japón.

## 2. Filtros de seguridad y de idioma

Se aplican siempre, antes de que un video entre al feed:

- `status.embeddable == true` y `privacyStatus == public`.
- Se descartan los videos con restricción de edad (`contentDetails.contentRating.ytRating == 'ytAgeRestricted'`).
- Se descartan los videos `status.madeForKids == true`, porque la política III.E.4.j obliga a desactivar todo seguimiento en ellos.
- Se excluye la categoría Noticias y política (25), para evitar contenido "turbio" en las tendencias.
- **Idioma**: se acepta el video si `snippet.defaultAudioLanguage` empieza por `ja`, o si viene de un canal semilla o de las tendencias de Japón.
- Siempre está el botón **"No me interesa / bloquear canal"**, y el bloqueo es permanente.
- Si el reproductor da error al cargar (101, 150, 152 o 153), el video se marca y la app salta al siguiente automáticamente.

## 3. El algoritmo (en el dispositivo, función pura con tests)

- **Señales de lo que haces:**
  - Positivas: porcentaje del video que viste, ⭐ momentos guardados, volver a verlo.
  - Negativas: saltarlo en menos de 8 segundos, o "No me interesa".
- **Afinidades** por canal y por categoría (la categoría es la que da la API; no se infiere ninguna). Se actualizan con decaimiento exponencial, para que pesen más tus gustos recientes.
- **Puntuación de cada video:**
  `0.45·afinidad_canal + 0.25·afinidad_categoría + 0.10·frescura + 0.10·popularidad(log vistas) + 0.10·tiene_subtítulos (si prefieres el modo Lectura)`
- **Exploración:** 1 de cada 5 videos viene de una categoría o canal que casi no has visto, para que no te encierres en una burbuja.
- **Diversidad:** nunca más de 2 videos seguidos del mismo canal. Los videos que viste más del 80 % no se repiten.
- **Arranque en frío:** los intereses que marcas en el onboarding empiezan con el mismo peso.

## 4. Experiencia

- **Pestaña "Para ti"**: un feed vertical.
  - Todos los videos se muestran en 16:9 con los controles de estudio debajo (la API no indica si un video es vertical). Decidido el 2026-12-04, commit 0e05a8e.
  - El video se reproduce cuando está visible en más del 50 % de la pantalla.
- **3 modos de visionado:** 🎧 Oído (sin subtítulos), 📖 Lectura (subtítulos japoneses de YouTube) y 🆘 Apoyo (traducción automática de YouTube, que se activa en ⚙️). **Apoyo: pendiente, todavía sin interfaz.**
- **Controles de estudio:** ⏪ 5 s, bucle A–B, velocidad 0.5x / 0.75x / 1x y ⭐ Guardar momento. Si quieres, escribes la palabra o la frase, y la app la busca en JMdict (con furigana y romaji) y la traduce con ML Kit.
- **Repaso FSRS**: reproduce el momento exacto del video. Tope diario de 20 tarjetas.
- **Shadowing**: el tramo se repite en bucle, grabas tu voz y la escuchas después del original.
- **Pestañas:** Para ti · Repaso · Progreso · Perfil (ajustes, práctica de kana, créditos y legal).

## 5. Cumplimiento de las Políticas para desarrolladores de YouTube

Fuentes: https://developers.google.com/youtube/terms/developer-policies y su guía.

| Regla | Cómo se cumple |
|---|---|
| III.A.1: enlace a los Términos de YouTube, y el usuario los acepta | En el onboarding y en Perfil › Legal |
| III.A.2: política de privacidad que diga que se usan los YouTube API Services y enlace a la Política de privacidad de Google | En el onboarding (hay que aceptarla) y en Perfil › Legal |
| III.E.4.d: los datos de la API se guardan como máximo 30 días | Cada video guarda `fetched_at`. Una tarea refresca con `videos.list` (1 unidad cada 50) los que tienen más de 25 días y borra los que ya no se necesitan. Los momentos guardados se refrescan igual, y si un video deja de existir se marca "no disponible". |
| III.E.4.g: borrar los datos a petición del usuario | Botón "Borrar todos mis datos". Todo es local, así que el borrado es inmediato. |
| III.E.1: no descargar contenido ni ofrecer reproducción sin conexión | Solo el reproductor embebido |
| III.I.5 / III.I.6: no bloquear anuncios ni modificar el reproductor | Los controles van **fuera** del reproductor. No se tapa nada. |
| III.F.3.c: no premiar por ver contenido | **Sin puntos, insignias ni recompensas.** El contador de horas es solo informativo y no compara contra estadísticas de YouTube. |
| III.E.4.h y la guía: no crear métricas derivadas de los datos de la API | No se muestran métricas propias sobre videos o canales. Las vistas, títulos, etc. se muestran tal como los da la API. |
| Subtítulos de YouTube | No se extraen. El texto en vivo y las transcripciones salen solo del reconocimiento de voz del teléfono, que escucha lo que suena por la bocina. |
| III.D.1.d: no publicar la clave | La clave va en `.env` (en `.gitignore`), restringida al paquete Android y al bundle de iOS |

**Zona gris (dicha con honestidad):**
- La guía dice "no combinar los datos de la API con otros datos". Un ranking personal hecho en el dispositivo con tu propio comportamiento no está tratado explícitamente.
- La política III.I.1 prohíbe imitar la experiencia central de YouTube salvo que se agregue "valor independiente significativo". Las herramientas de estudio (momentos, FSRS, shadowing, diccionario) son ese valor.
- Para uso personal, el riesgo es bajo. **Antes de publicar** hay que pedir la **API Compliance Audit**, que es gratuita, y describir este caso de uso. Esa auditoría también es el camino para conseguir más cuota.

## 6. Esquema SQLite

```sql
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);

CREATE TABLE channels (
  id TEXT PRIMARY KEY, title TEXT,
  origin TEXT NOT NULL CHECK (origin IN ('seed','discovered')),
  interest TEXT,                    -- Solo para los canales semilla (etiqueta curada por nosotros)
  affinity REAL NOT NULL DEFAULT 0, blocked INTEGER NOT NULL DEFAULT 0,
  rss_checked_at INTEGER
);

CREATE TABLE videos (                -- Datos de la API: TTL de 30 días
  id TEXT PRIMARY KEY, channel_id TEXT NOT NULL, title TEXT NOT NULL,
  category_id TEXT, duration_s INTEGER, has_captions INTEGER, view_count INTEGER,
  audio_lang TEXT, published_at INTEGER, thumbnail_url TEXT,
  source TEXT NOT NULL CHECK (source IN ('trend','rss')),
  playable INTEGER NOT NULL DEFAULT 1, fetched_at INTEGER NOT NULL
);
CREATE INDEX idx_videos_fetched ON videos(fetched_at);

CREATE TABLE category_affinity (category_id TEXT PRIMARY KEY, affinity REAL NOT NULL DEFAULT 0);

CREATE TABLE video_stats (           -- Tu comportamiento (dato propio, no de la API)
  video_id TEXT PRIMARY KEY, impressions INTEGER DEFAULT 0, watched_s INTEGER DEFAULT 0,
  max_ratio REAL DEFAULT 0, quick_skips INTEGER DEFAULT 0, dismissed INTEGER DEFAULT 0,
  last_seen_at INTEGER
);

CREATE TABLE moments (id INTEGER PRIMARY KEY, video_id TEXT NOT NULL, start_ms INTEGER NOT NULL,
  end_ms INTEGER NOT NULL, sentence TEXT, created_at INTEGER NOT NULL);
CREATE TABLE cards (id INTEGER PRIMARY KEY, moment_id INTEGER NOT NULL REFERENCES moments(id) ON DELETE CASCADE,
  term TEXT, reading TEXT, meaning TEXT, fsrs TEXT NOT NULL, due INTEGER NOT NULL, created_at INTEGER NOT NULL);
CREATE INDEX idx_cards_due ON cards(due);
CREATE TABLE review_log (id INTEGER PRIMARY KEY, card_id INTEGER NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 4), reviewed_at INTEGER NOT NULL);
CREATE TABLE watch_log (day TEXT NOT NULL, seconds INTEGER NOT NULL, PRIMARY KEY (day));
```

## 7. Estructura y dependencias

```
src/app/  _layout · onboarding · (tabs)/{index=Para ti, review, progress, profile} · legal · (pendiente: kana)   ← rutas de Expo Router en src/app (AGENTS.md)
src/  db/ · youtube/{api.ts, rss.ts, player.tsx, filters.ts} · feed/{ranker.ts, refresh.ts, seedChannels.ts}
      lang/ja/ · features/{cards, shadowing, translation} · i18n/ · ui/
assets/dict/jmdict-ja.db · tools/build-dict.ts · __tests__/ (ranker, filters, parseo RSS, FSRS, puntuación)
```

| Paquete | Versión | Licencia |
|---|---|---|
| Módulo local `modules/audio-segmenter` (Kotlin, MediaExtractor/MediaCodec del sistema; sin ffmpeg) | — | propio |
| expo-sqlite/kv-store (caché de transcripciones; incluido en expo-sqlite) | 58.x | MIT |
| expo / expo-router / expo-dev-client / expo-sqlite / expo-audio / expo-asset (requerida por expo-audio, aprobada el 2026-12-04) / expo-file-system / expo-sharing / expo-localization | 58.x | MIT |
| react-native-youtube-iframe + react-native-webview | 2.4.1 / 14.0.1 | MIT |
| expo-speech-recognition | 58.1.2 | MIT |
| ts-fsrs | 6.0.1 | MIT |
| kuromoji / kuroshiro / kuroshiro-analyzer-kuromoji / wanakana | 0.1.2 / 1.2.1 / 1.1.0 / 5.3.1 | Apache-2.0 / MIT |
| @react-native-ml-kit/translate-text | 0.5.0 | MIT |
| i18next / react-i18next | 27.2.11 / 18.0.3 | MIT |
| @gorhom/bottom-sheet + reanimated + gesture-handler | 5.2.14 / 4.8.1 / 3.5.1 | MIT |
| typescript, jest, jest-expo, @types/jest (dev) | — | Apache-2.0 / MIT |

Para leer el RSS no hace falta una librería: el XML es simple y se parsea con un parser propio con tests. Salen respecto de la v2: expo-share-intent, expo-clipboard, whisper.rn y expo-video.

## 8. Camino a la publicación

1. Los intereses se convierten en una lista abierta: todas las categorías de YouTube más grupos curados de canales.
2. Antes de publicar: API Compliance Audit, política de privacidad y términos publicados en una URL.
3. Si la cuota no alcanza: pedir una ampliación a través de la auditoría, que es gratuita.
4. Una clave de API por plataforma (lo permite la guía): Android e iOS por separado.
