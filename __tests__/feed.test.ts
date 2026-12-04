import { categoriesFor, SEED_CHANNELS, seedChannelsFor } from '../src/feed/seedChannels';
import {
  EXPLORE_EVERY,
  isEligible,
  rankFeed,
  updateAffinity,
  watchSignal,
  type Candidate,
  type RankInput,
} from '../src/feed/ranker';
import type { ApiVideo } from '../src/youtube/api';
import { parseIsoDuration, rejectReason, toVideoRow } from '../src/youtube/filters';
import { decodeXml, parseRss } from '../src/youtube/rss';

const NOW = Date.UTC(2026, 11, 4);

describe('RSS', () => {
  const xml = `<?xml version="1.0"?><feed>
    <entry><id>yt:video:abc</id><yt:videoId>abc</yt:videoId><yt:channelId>UC1</yt:channelId>
      <title>日本語 &amp; ゲーム &#12354;</title><published>2026-12-01T10:00:00+00:00</published></entry>
    <entry><yt:channelId>UC1</yt:channelId><title>sin id</title></entry>
    <entry><yt:videoId>def</yt:videoId><yt:channelId>UC1</yt:channelId><title>b</title></entry>
  </feed>`;

  it('extrae id, canal, título decodificado y fecha', () => {
    const e = parseRss(xml);
    expect(e).toHaveLength(2);
    expect(e[0]).toEqual({
      videoId: 'abc',
      channelId: 'UC1',
      title: '日本語 & ゲーム あ',
      publishedAt: Date.parse('2026-12-01T10:00:00Z'),
    });
    expect(e[1].publishedAt).toBeNull();
  });

  it('decodifica entidades hexadecimales y deja intactas las desconocidas', () => {
    expect(decodeXml('&#x3042;&lt;&foo;')).toBe('あ<&foo;');
  });
});

function apiVideo(over: Partial<{ [K in keyof ApiVideo]: Partial<ApiVideo[K]> }> = {}): ApiVideo {
  return {
    id: 'v1',
    snippet: {
      channelId: 'UC1',
      title: 't',
      categoryId: '20',
      publishedAt: '2026-12-01T00:00:00Z',
      liveBroadcastContent: 'none',
      thumbnails: { high: { url: 'https://i.ytimg.com/x.jpg' } },
      ...over.snippet,
    },
    contentDetails: { duration: 'PT10M5S', caption: 'true', ...over.contentDetails },
    status: { embeddable: true, privacyStatus: 'public', madeForKids: false, ...over.status },
    statistics: { viewCount: '1234', ...over.statistics },
  };
}

describe('filtros', () => {
  it('parsea duraciones ISO 8601', () => {
    expect(parseIsoDuration('PT1H2M3S')).toBe(3723);
    expect(parseIsoDuration('PT45S')).toBe(45);
    expect(parseIsoDuration('P1DT1M')).toBe(86460);
    expect(parseIsoDuration('P0D')).toBe(0);
    expect(parseIsoDuration('raro')).toBeNull();
    expect(parseIsoDuration(undefined)).toBeNull();
  });

  it('acepta un video normal de tendencias y lo convierte en fila', () => {
    const row = toVideoRow(apiVideo(), 'trend', true, NOW);
    expect(row).toMatchObject({
      id: 'v1',
      channel_id: 'UC1',
      duration_s: 605,
      has_captions: 1,
      view_count: 1234,
      source: 'trend',
      fetched_at: NOW,
      thumbnail_url: 'https://i.ytimg.com/x.jpg',
    });
  });

  it.each([
    ['notEmbeddable', { status: { embeddable: false } }],
    ['notPublic', { status: { privacyStatus: 'unlisted' } }],
    ['ageRestricted', { contentDetails: { contentRating: { ytRating: 'ytAgeRestricted' } } }],
    ['madeForKids', { status: { madeForKids: true } }],
    ['excludedCategory', { snippet: { categoryId: '25' } }],
    ['live', { snippet: { liveBroadcastContent: 'live' } }],
    ['notJapanese', { snippet: { defaultAudioLanguage: 'en' } }],
    ['tooShort', { contentDetails: { duration: 'PT5S' } }],
  ] as const)('rechaza: %s', (reason, over) => {
    expect(rejectReason(apiVideo(over as never), true)).toBe(reason);
  });

  it('sin idioma declarado solo se acepta si la fuente es de confianza', () => {
    expect(rejectReason(apiVideo(), false)).toBe('notJapanese');
    expect(rejectReason(apiVideo({ snippet: { defaultAudioLanguage: 'ja-JP' } }), false)).toBeNull();
  });
});

function cand(id: string, channelId: string, over: Partial<Candidate> = {}): Candidate {
  return {
    id,
    channelId,
    categoryId: '20',
    publishedAt: NOW,
    viewCount: 1000,
    hasCaptions: false,
    impressions: 0,
    maxRatio: 0,
    ...over,
  };
}

function input(candidates: Candidate[], over: Partial<RankInput> = {}): RankInput {
  return {
    candidates,
    channelAffinity: {},
    categoryAffinity: { '20': 0.5 },
    preferCaptions: false,
    now: NOW,
    rng: () => 0,
    ...over,
  };
}

describe('ranker', () => {
  it('ordena por afinidad de canal', () => {
    const out = rankFeed(
      input([cand('a', 'C1'), cand('b', 'C2')], { channelAffinity: { C1: -0.5, C2: 0.8 }, limit: 2 }),
    );
    expect(out.map((c) => c.id)).toEqual(['b', 'a']);
  });

  it('nunca pone más de 2 seguidos del mismo canal si hay alternativa', () => {
    const cands = [
      cand('a1', 'A'),
      cand('a2', 'A'),
      cand('a3', 'A'),
      cand('a4', 'A'),
      cand('b1', 'B'),
      cand('b2', 'B'),
    ];
    const out = rankFeed(input(cands, { channelAffinity: { A: 0.9, B: 0.0 }, limit: 4 }));
    const ch = out.map((c) => c.channelId);
    expect(ch.slice(0, 3)).toEqual(['A', 'A', 'B']);
    for (let i = 2; i < ch.length; i++) expect(ch[i] === ch[i - 1] && ch[i] === ch[i - 2]).toBe(false);
  });

  it('1 de cada 5 viene de algo poco explorado', () => {
    const known = Array.from({ length: 8 }, (_, i) => cand(`k${i}`, `K${i % 4}`));
    const unknown = cand('u', 'NEW', { categoryId: '1', viewCount: 10 });
    const aff = { K0: 0.9, K1: 0.9, K2: 0.9, K3: 0.9 };
    const out = rankFeed(input([...known, unknown], { channelAffinity: aff, limit: 6 }));
    expect(out[EXPLORE_EVERY - 1].id).toBe('u');
  });

  it('excluye lo ya visto (>80 %) y lo ignorado varias veces', () => {
    expect(isEligible(cand('x', 'C', { maxRatio: 0.85 }))).toBe(false);
    expect(isEligible(cand('x', 'C', { impressions: 3, maxRatio: 0.1 }))).toBe(false);
    expect(isEligible(cand('x', 'C', { impressions: 3, maxRatio: 0.5 }))).toBe(true);
  });

  it('con modo Lectura prefiere videos con subtítulos', () => {
    const cands = [cand('nocc', 'C'), cand('cc', 'D', { hasCaptions: true })];
    expect(rankFeed(input(cands, { preferCaptions: true, limit: 1 }))[0].id).toBe('cc');
  });

  it('las apariciones sin ver bajan la puntuación', () => {
    const cands = [cand('seen', 'C', { impressions: 2 }), cand('new', 'D')];
    expect(rankFeed(input(cands, { limit: 1 }))[0].id).toBe('new');
  });
});

describe('señales y afinidad', () => {
  it('saltar en menos de 8 s es negativo; ver casi todo es muy positivo', () => {
    expect(watchSignal(3, 600)).toBeLessThan(0);
    expect(watchSignal(500, 600)).toBe(1);
    expect(watchSignal(60, 600)).toBeGreaterThan(0);
    expect(watchSignal(100, 600, true)).toBe(-1);
  });

  it('un Short corto visto entero no cuenta como salto', () => {
    expect(watchSignal(7, 7.5)).toBeGreaterThan(0);
  });

  it('la afinidad se mueve hacia la señal y se queda en [-1, 1]', () => {
    expect(updateAffinity(0, 1)).toBeCloseTo(0.2);
    let a = 0;
    for (let i = 0; i < 100; i++) a = updateAffinity(a, 1);
    expect(a).toBeLessThanOrEqual(1);
    expect(a).toBeGreaterThan(0.99);
  });
});

describe('canales semilla e intereses', () => {
  it('cada interés usa sus categorías y canales', () => {
    expect(categoriesFor(['gaming', 'anime'])).toEqual(['20', '1']);
    expect(categoriesFor(['learners'])).toEqual([]);
    expect(seedChannelsFor(['learners']).every((c) => c.interest === 'learners')).toBe(true);
  });

  it('los IDs de canal semilla tienen formato válido y no se repiten', () => {
    const ids = SEED_CHANNELS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^UC[\w-]{22}$/);
  });
});
