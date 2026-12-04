# MitaiGo — Licencias del contenido del catálogo inicial

> **Estado (v2 del plan):** el contenido principal ahora son videos de YouTube que el usuario agrega, así que este catálogo queda como **complemento opcional**: un paquete "Lecturas" con audio y texto japonés en el que cada palabra se puede tocar. Está pendiente de tu decisión. Las filas en inglés (6–10) ya no se usarían. La sección de atribuciones de JMdict y mecab-ipadic sigue siendo obligatoria.

Verificado el 2026-12-04. Para cada grabación se consultó la API oficial de LibriVox (`librivox.org/api/feed/audiobooks`). Además se comprobó que cada página respondiera HTTP 200 y que contuviera el texto "public domain".

## Política de cada fuente

| Fuente | Qué permite (cita textual de la fuente) | Condición que cumple la app |
|---|---|---|
| LibriVox (audio) | "LibriVox recordings are in the public domain, which means people can do anything they like with them." / "all our recordings are public domain in the USA, but not necessarily in other countries" — https://librivox.org/pages/public-domain/ | Solo se eligen obras cuyo autor murió hace más de 70 años, para que también sean de dominio público en la UE, Latinoamérica y Japón. El año de muerte de cada autor está en la tabla de abajo. |
| Aozora Bunko (texto japonés para la transcripción) | Obras japonesas de dominio público, digitalizadas por voluntarios. | Usamos solo el texto de las obras de la tabla. Se atribuye "Aozora Bunko (青空文庫)". |
| Project Gutenberg (texto inglés para la transcripción) | Textos de dominio público en EE. UU. | Se usa solo el texto de la obra, **sin** el encabezado ni la marca "Project Gutenberg", como exige su licencia de marca. ⚠️ Las URLs de Gutenberg devolvieron HTTP 503 (bloqueo anti-bot) a la comprobación automática. Hay que verificarlas a mano. |
| VOA Learning English | "Learning English texts, MP3s, photos and videos are in the public domain." Excepción: "stories, photos and video images from news agencies such as AP, Reuters and AFP are copyrighted". Fuente: https://learningenglish.voanews.com/p/6861.html | Fuente aprobada para videos en inglés, **pero todavía no elegí ningún episodio concreto**. Cada episodio debe revisarse para descartar material de AP, Reuters o AFP. |
| Tatoeba (frases cortas) | Texto: "CC BY 2.0 FR"; una parte está en CC0 1.0. Audio: "The license covering an audio file is chosen by the contributor". "If the license field is empty, you may not reuse the audio outside the Tatoeba project." Fuente: https://tatoeba.org/en/downloads | Propuesta, pendiente de aprobación: un paquete de frases para principiantes. Solo incluiría audios con licencia CC BY o CC0 en el campo de licencia. Se descartan los audios con licencia NC, ND o vacía. |

## Catálogo inicial (10 elementos)

| # | Idioma | Título | Autor (año de muerte) | Duración | Nivel propuesto | Audio (página LibriVox) | Texto para la transcripción | Licencia | Atribución |
|---|---|---|---|---|---|---|---|---|---|
| 1 | ja | ごん狐 (Gon gitsune) | 新美南吉 Niimi Nankichi (1943) | 15:42 | JLPT N3 | https://librivox.org/gongitsune-by-nankichi-niimi/ | https://www.aozora.gr.jp/cards/000121/files/628_14895.html | Dominio público | Lectura: LibriVox. Texto: Aozora Bunko. |
| 2 | ja | 杜子春 (Toshishun) | 芥川龍之介 Akutagawa Ryūnosuke (1927) | 27:27 | JLPT N3 | https://librivox.org/toshisyun-by-ryunosuke-akutagawa/ | https://www.aozora.gr.jp/cards/000879/files/43015_17432.html | Dominio público | Lectura: LibriVox. Texto: Aozora Bunko. |
| 3 | ja | コーカサスの禿鷹 (Caucasus no Hagetaka) | 豊島与志雄 Toyoshima Yoshio (1955) | 13:04 | JLPT N2 | https://librivox.org/caucasus-no-hagetaka-by-yoshio-toyoshima/ | https://www.aozora.gr.jp/cards/000906/files/42633_22951.html | Dominio público (en la UE desde el 1-1-2026) | Lectura: LibriVox. Texto: Aozora Bunko. |
| 4 | ja | グッド・バイ (Good-Bye) | 太宰治 Dazai Osamu (1948) | 42:15 | JLPT N2 | https://librivox.org/good-bye-by-osamu-dazai/ | https://www.aozora.gr.jp/cards/000035/files/258_20179.html | Dominio público | Lectura: LibriVox. Texto: Aozora Bunko. |
| 5 | ja | 萱草に寄す (Wasuregusa ni yosu), poesía | 立原道造 Tachihara Michizō (1939) | 13:17 | JLPT N2 | https://librivox.org/wasuregusaniyosu-by-michizou-tachihara/ | https://www.aozora.gr.jp/cards/000011/files/889_20333.html | Dominio público | Lectura: LibriVox. Texto: Aozora Bunko. |
| 6 | en | Denslow's Three Bears | W. W. Denslow (1915) | 7:14 | CEFR A2 | https://librivox.org/three-bears-by-w-w-denslow/ | https://www.childrenslibrary.org/icdl/SaveBook?bookid=denthre_00150032&lang=English&ilang=English (⚠️ no verificada) | Dominio público | Lectura: LibriVox. |
| 7 | en | Ring o' Roses (nursery rhymes) | Anónimo; ilustraciones de L. Leslie Brooke (1940) | 8:23 | CEFR A2 | https://librivox.org/ring-o-roses-by-anonymous-illustrated-by-l-leslie-brooke | https://www.gutenberg.org/ebooks/20652 (⚠️ 503) | Dominio público | Lectura: LibriVox. Texto: Project Gutenberg. |
| 8 | en | Aesop's Fables, Vol. 12 (fábulas 276–284) | Esopo | 11:25 | CEFR B1 | https://librivox.org/aesops-fables-volume-12-fables-276-284/ | https://www.gutenberg.org/ebooks/11339 (⚠️ 503) | Dominio público | Lectura: LibriVox. Texto: Project Gutenberg. |
| 9 | en | Aesop's Fables, Vol. 4 (fábulas 76–100) | Esopo | 27:58 | CEFR B1 | https://librivox.org/aesops-fables-volume-4-fables-76-100/ | https://www.gutenberg.org/ebooks/11339 (⚠️ 503) | Dominio público | Lectura: LibriVox. Texto: Project Gutenberg. |
| 10 | en | What the Wolf Really Said to Little Red Riding Hood | Bret Harte (1902) | 20:22 | CEFR B2 | https://librivox.org/what-the-wolf-really-said-to-little-red-riding-hood-by-bret-harte/ | https://www.gutenberg.org/ebooks/2507 (⚠️ 503) | Dominio público | Lectura: LibriVox. Texto: Project Gutenberg. |

En la app, las grabaciones largas se dividen en clips de 1 a 3 minutos para el feed "Momentos".

## Contenido descartado

- **小倉百人一首 (Ogura Hyakunin Isshu)**: está en dominio público, pero es japonés clásico. Enseñaría formas antiguas que no se usan hoy.
- **赤いろうそくと人魚 (Ogawa Mimei, 1961)**: en Japón ya es de dominio público, pero en la UE (vida + 70 años) no lo será hasta 2032.
- Cualquier audio de Tatoeba con licencia vacía, NC o ND.

## Datos y librerías con licencia que exigen atribución

| Recurso | Licencia | Atribución requerida |
|---|---|---|
| JMdict/EDICT (diccionario japonés) | EDRDG Licence (CC BY-SA 4.0), https://www.edrdg.org/edrdg/licence.html | "This application uses the JMdict dictionary files. These files are the property of the Electronic Dictionary Research and Development Group, and are used in conformance with the Group's licence." |
| Wiktionary vía kaikki.org (definiciones en inglés) | CC BY-SA 4.0 y GFDL | "Definitions from Wiktionary (kaikki.org extraction), CC BY-SA." |
| mecab-ipadic (dentro de kuromoji) | Licencia NAIST/ICOT (permisiva) | Hay que incluir el aviso de copyright de NAIST y la cláusula "NO WARRANTY" (está en `NOTICE.md` de kuromoji). |
| Modelos de Whisper (ggml) | MIT (OpenAI / whisper.cpp) | Aviso MIT. |
