# MitaiGo — Memoria del proyecto

> Fuente de consulta rápida. Cada dato cita un archivo, un commit o una sección de PLAN.md.
> `[sin verificar]` = no comprobado con un comando o en un dispositivo real.

## Propósito y usuario
- App Expo/React Native (Android e iOS) para aprender japonés viendo videos reales de YouTube elegidos por un algoritmo — PLAN.md §0.
- Usuario actual: el dueño del repo, en uso personal; la publicación abierta es un objetivo posterior — PLAN.md §0, §8.
- Requisitos del usuario: fácil, nada tedioso, 100 % legal y gratis; feed aleatorio "estilo YouTube"; practicar la lectura con los mismos videos.
- "Terminado" significa: `npx expo lint` sin errores, `npx tsc --noEmit` limpio, `npx jest` en verde y la función probada en el emulador o el dispositivo — AGENTS.md ("Run lint and typecheck").

## Decisiones fijas
- Stack: expo ~58.1.1, react-native 0.88.1, React 19.3, TypeScript ~6.0, Expo Router con rutas en `src/app` — package.json, AGENTS.md.
- Datos locales: expo-sqlite (`src/db/migrations.ts`); esquema según PLAN.md §6, sin backend ni cuentas.
- i18n es/en con i18next: `src/i18n/es.json`, `src/i18n/en.json`.
- Reproductor oficial: react-native-youtube-iframe 2.4.1 + react-native-webview 14.0.1, con HTML local y Referer `https://com.mitaigo.app` — `src/youtube/Player.tsx`.
- Servicios de red aprobados:
  - YouTube Data API v3 con clave gratuita — PLAN.md §1.
  - RSS público de canales — PLAN.md §1.
  - Reconocimiento de voz de Google en línea como respaldo cuando no hay modelo japonés sin conexión. Lo eligió el usuario; se aplica en `src/lang/transcribe.ts` (commit 6a7ce40).
- Restricciones legales (políticas de YouTube), ver PLAN.md §5:
  - No se extraen los subtítulos de YouTube.
  - No se modifica ni se tapa el reproductor.
  - Los datos de la API se guardan como máximo 30 días (`API_DATA_TTL` en `src/feed/repo.ts`).
  - Sin puntos ni recompensas.
- YouTube: nunca extraer su audio ni sus subtítulos (Políticas III.I.7, III.I.14, III.E.6); el texto en vivo del feed solo escucha la bocina con el micrófono (commits 6a7ce40, b620405).
- Pestaña Leer: videos de Wikimedia Commons con licencia libre; ahí sí se convierte y transcribe el audio del propio video (sin micrófono) o se usan sus subtítulos — PLAN.md §1 (aprobado el 2026-12-04).
- Diccionario: JMdict (EDRDG, CC BY-SA 4.0) empaquetado en `assets/dict/jmdict.db`, generado con `tools/build-dict.mjs` desde jmdict-simplified 3.6.2. La atribución está en la pantalla legal — commit 4059b9c, LICENSES_CONTENT.md.
- Dependencias aprobadas: lista de PLAN.md §7, que incluye `expo-asset` (peer de expo-audio, aprobada el 2026-12-04).
- Decisiones del 2026-12-04, ya reflejadas en PLAN.md:
  - Todos los videos en 16:9 (PLAN.md §4).
  - Rutas en `src/app/` (PLAN.md §7).
  - Reconocimiento de voz de Google en línea como servicio aprobado (PLAN.md §1, §5).
  - Modo 🆘 Apoyo pendiente, sin interfaz (PLAN.md §4).

## Reglas de trabajo
- Preguntar antes de:
  - borrar archivos;
  - agregar una dependencia fuera de PLAN.md §7;
  - cambiar el esquema de la BD (nueva entrada en `MIGRATIONS`, nunca editar una existente);
  - usar un servicio de red nuevo;
  - incluir contenido cuya licencia no esté verificada.
- Nunca trabajar fuera de `e:\MitaiGo`.
- La clave `EXPO_PUBLIC_YOUTUBE_API_KEY` solo vive en `.env` (en .gitignore); nunca se imprime ni se sube.
- Usar `npx expo install` para las dependencias — AGENTS.md.
- Antes de usar APIs de Expo, consultar la documentación versionada v58 — AGENTS.md.
- Si un comando falla 3 veces con el mismo error, detenerse y proponer 2 alternativas.
- Commits en español terminados en `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; push a `origin main` (autorizado por el usuario).
- Reportar cada avance en el chat y enviar notificación al móvil cuando se necesite una respuesta del usuario.
- Antes de dar algo por terminado: `npx expo lint`, `npx tsc --noEmit` y `npx jest`.

## Funcionalidades implementadas
- Bienvenida con idioma, intereses y casilla para aceptar términos; guards con `<Redirect>`: `src/app/onboarding.tsx`, `src/app/(tabs)/_layout.tsx` — 44231dc, f527221, 0e05a8e.
- Pantalla legal con botón Acepto y atribución de JMdict: `src/app/legal.tsx` — cb0ce64, 4059b9c.
- Logo, iconos y pantalla de carga: `assets/`, `app.json` (expo-splash-screen) — f527221, d44d332.
- Feed "Para ti":
  - Tendencias de Japón + RSS + filtros: `src/feed/refresh.ts`, `src/youtube/api.ts`, `src/youtube/rss.ts`, `src/youtube/filters.ts` — 5381858.
  - Ranker en el dispositivo con exploración y diversidad: `src/feed/ranker.ts` (PLAN.md §3) — 5381858.
  - Afinidades, vistas, descartar y bloquear canal: `src/feed/repo.ts`, `src/feed/useFeed.ts` — 5381858.
- Controles del feed (⏪5s, velocidad, Oído/Lectura, ⭐, 📝, 🎯, ⋯): `src/feed/FeedItem.tsx` — 5381858, accd167, b620405, 18b3f03.
- Momentos ⭐ con tramo ajustable: `src/study/SaveMomentSheet.tsx`, `src/study/clip.ts` — accd167.
- Repaso FSRS con tope diario y fragmento original: `src/app/(tabs)/review.tsx`, `src/study/ReviewCard.tsx`, `src/study/fsrs.ts`, `src/study/repo.ts` — accd167.
- Diccionario JMdict con sugerencias por kanji, kana o romaji: `src/lang/dict.ts`, `src/lang/openDict.ts`, `src/lang/useDictLookup.ts` — 4059b9c.
- Furigana y romaji: `src/lang/SentenceView.tsx`, `src/lang/segment.ts` (`tokenReading`) — 4059b9c, 6a7ce40.
- Shadowing (grabar y comparar con expo-audio): `src/study/ShadowingPanel.tsx` — 4059b9c.
- Transcripción automática del momento y separación de la frase en palabras tocables: `src/lang/transcribe.ts`, `src/lang/useTranscription.ts`, `src/lang/segment.ts` — 6a7ce40.
- Texto en vivo con líneas y tiempos (🔁, 🎙, ⭐ por línea): `src/lang/useLiveTranscript.ts`, `src/lang/TranscriptPanel.tsx` — b620405.
- Práctica de pronunciación (mantener para hablar, puntuación, comparar): `src/study/PracticePanel.tsx`, `src/lang/useSpeakAttempt.ts`, `src/lang/score.ts` — b620405.
- Pausa para practicar (cada 3 frases, mínimo cada 45 s; se pasa con 60 % o tras 3 intentos): `src/lang/drill.ts` — 18b3f03.
- Pestaña Leer (Commons): lista `src/app/(tabs)/read.tsx`, detalle `src/app/read/[name].tsx`, API `src/read/commons.ts`, subtítulos `src/read/subtitles.ts`, transcripción por frases `src/read/transcript.ts`, reproductor HTML5 `src/read/WebVideo.tsx`, módulo nativo `modules/audio-segmenter` — commits "Pestaña Leer…" y siguientes (`git log --grep=Leer`).
- Perfil (idioma, intereses, legal, borrar todos los datos): `src/app/(tabs)/profile.tsx`, `src/settings/SettingsProvider.tsx` — 44231dc.
- Progreso: solo un marcador de posición — `src/app/(tabs)/progress.tsx`.

## Pedidos del usuario
1. App para aprender idiomas legal y gratis → pivote a YouTube en japonés → pivote a feed aleatorio — hecho (PLAN.md v3, 44231dc).
2. Casilla de términos y logo llamativo — hecho (f527221).
3. expo-splash-screen e instalar como actualización sin desinstalar — hecho (d44d332, `autoIncrement` en eas.json).
4. Iterar más rápido que compilando en la nube — hecho con Expo Go y luego dev build (sin commit propio).
5. Arreglar los términos y el botón "Acepto y continuar" — hecho (cb0ce64, 0e05a8e).
6. Fase 3 (momentos + FSRS) — hecho (accd167).
7. Fase 4 (diccionario, furigana, romaji, shadowing) — hecho (4059b9c).
8. "No quiero escribir las cosas" → transcripción por voz, también en línea — hecho (6a7ce40).
9. Texto leyéndose mientras se reproduce el video (según una captura de otra app) — hecho con reconocimiento en vivo, sin subtítulos de YouTube (b620405).
10. Que el icono de micrófono regrese al momento y permita practicar — hecho (b620405).
11. Pausar en alguna frase y exigir práctica para avanzar — hecho (18b3f03).
12. Traducción de cada línea al idioma del usuario (visible en la captura) — pendiente: ML Kit requiere módulo nativo; no se implementó.
13. Memoria física del proyecto — hecho (71c0c68).
14. El texto en vivo se quedaba en "Escuchando…" — corregido el foco de audio (ab99143).
15. "La transcripción debe reconocer el video en sí, no por micrófono" → no es legal con YouTube; el usuario pidió otras fuentes → pestaña Leer con Wikimedia Commons y conversión de audio en el teléfono — hecho y probado en el emulador (video de 0:42 → 11 frases); [sin verificar] en el teléfono real.
16. Que transcriba solo, sin botón (se quedaba en 0%) → automático al abrir, por tramos de 30 s con `segmentRange` y avance guardado — hecho, probado en el emulador con el video de 3:29; en el teléfono funcionó tras descargar el video a la caché (`download` en el módulo) y no dar por buena una transcripción vacía.
17. La práctica (mantener para hablar) evaluaba antes de terminar → se sigue escuchando mientras el botón esté pulsado — `src/lang/useSpeakAttempt.ts`.

## Problemas conocidos y soluciones
- En Android, el HTML local del reproductor escucha las órdenes en `window`, pero el WebView las entrega en `document`, así que play, pausa y velocidad no funcionaban. Solución: un puente inyectado con `injectedJavaScriptBeforeContentLoaded` — `src/youtube/Player.tsx` (accd167).
- Autoplay sin falsear el user agent: se hace `seekTo` en `onReady` — `src/feed/FeedItem.tsx`, `src/study/ReviewCard.tsx` (accd167).
- Aparecían subtítulos traducidos al inglés en modo Oído. Solución: el puente hace `unloadModule('captions')`, y en Lectura fuerza la pista `ja` — `src/youtube/Player.tsx` (accd167).
- El video del feed seguía sonando en otras pestañas. Solución: `useFocusEffect` desactiva el elemento activo — `src/app/(tabs)/index.tsx` (accd167).
- Errores de reproducción 152/153: se usa `baseUrlOverride` como Referer — `src/youtube/Player.tsx` (5381858).
- Stack.Protected hacía arrancar la app en /legal. Solución: guards con `<Redirect>` — `src/app/_layout.tsx` (0e05a8e).
- El módulo de reconocimiento de voz no existe en Expo Go: se carga de forma opcional con `require` dentro de try/catch — `src/lang/transcribe.ts`.
- El reconocedor de Google (`com.google.android.tts`) pide el foco de audio exclusivo al empezar, y el WebView pausaba el video. Por eso el texto en vivo se quedaba en "Escuchando…". Solución: `markRecognizerStart`/`onRecognizerStart` y reanudar si la pausa llega antes de 2 s — `src/lang/transcribe.ts`, `src/feed/FeedItem.tsx`.
- Sin el modelo japonés sin conexión, el modo continuo (sesión segmentada) no da resultados en línea. Por eso se usan sesiones cortas que se reinician, y hay un botón para descargar el modelo — `startOptions` en `src/lang/transcribe.ts`.
- En los emuladores el micrófono no oye el video, así que la transcripción, el texto en vivo y la práctica solo se pueden validar en un teléfono — [sin verificar] en dispositivo real.
- El detector de frases con margen fijo (+12 dB) no encontraba voz en audio comprimido: umbral relativo al rango dinámico y ventanas de 8 s de respaldo; el audio de 240p de Commons va a ~6 kbps, se usa el de 480p — `modules/audio-segmenter`, `src/read/commons.ts`.
- Wikimedia responde 403 al User-Agent por defecto de okhttp: se envía `User-Agent: MitaiGo/1.0 (language-learning app)` en la API y en las miniaturas — `src/read/commons.ts`.
- `URLSearchParams` de React Native no admite un objeto como entrada: se codifica a mano — `src/read/commons.ts`.
- Los tipos de clase de react-native-webview no encajan con @types/react 19: se tipa como componente — `src/read/WebVideo.tsx`.
- Puerto 8081 ocupado por procesos de node que quedaron colgados: matarlos antes de reiniciar Metro.

## Cómo ejecutar y probar
- Expo Go (sin voz): `npx expo start --go --lan --port 8081`.
- Dev build (con voz, perfil `development` en eas.json):
  - Compilar: `npx eas-cli@latest build --profile development --platform android`.
  - Servir: `npx expo start --dev-client --lan --port 8081`.
- APK de prueba: perfil `preview` (versionCode remoto autoincremental) — eas.json.
- Emulador: AVD `Pixel_9` en `%LOCALAPPDATA%\Android\Sdk`. Abrir el dev build con `adb shell am start -a android.intent.action.VIEW -d "mitaigo://expo-development-client/?url=http%3A%2F%2F10.0.2.2%3A8081"`.
- Pruebas: `npx jest` (79 pruebas en el commit 18b3f03); `__tests__/repo.test.ts` y `__tests__/dict.test.ts` usan `node:sqlite`.
- Regenerar el diccionario: descargar jmdict-simplified a `tools/.cache/` y ejecutar `node tools/build-dict.mjs`.

## Pendientes
- Fase 5: práctica de kana, pantalla de Progreso (horas y palabras), Créditos y licencias — PLAN.md §4.
- Configurar `EXPO_PUBLIC_YOUTUBE_API_KEY` como secreto de EAS para los APK sin Metro: sin clave el feed muestra el error `noKey` — `src/youtube/api.ts`.
- Restringir la clave de la API al paquete Android y su SHA-1 — PLAN.md §5.
- Traducción de líneas con ML Kit (requiere módulo nativo y un dev build nuevo) — PLAN.md §7.
- Validar en un teléfono real la transcripción, el texto en vivo, la puntuación y la pausa para practicar — [sin verificar].
- Modo 🆘 Apoyo (traducción automática de YouTube) — PLAN.md §4.

## Última actualización
- 2026-12-04, sobre el commit 18b3f03.
