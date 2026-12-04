/** Feed RSS público de un canal (últimos ~15 videos). No usa cuota de la API. */

export interface RssEntry {
  videoId: string;
  channelId: string;
  title: string;
  publishedAt: number | null;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

export function decodeXml(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

function tag(block: string, name: string): string | null {
  const m = block.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`));
  return m ? decodeXml(m[1].trim()) : null;
}

export function parseRss(xml: string): RssEntry[] {
  const entries: RssEntry[] = [];
  for (const m of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const block = m[1];
    const videoId = tag(block, 'yt:videoId');
    const channelId = tag(block, 'yt:channelId');
    if (!videoId || !channelId) continue;
    const published = tag(block, 'published');
    const t = published ? Date.parse(published) : NaN;
    entries.push({
      videoId,
      channelId,
      title: tag(block, 'title') ?? '',
      publishedAt: Number.isFinite(t) ? t : null,
    });
  }
  return entries;
}

export async function fetchChannelRss(channelId: string): Promise<RssEntry[]> {
  const res = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`);
  if (!res.ok) throw new Error(`RSS ${res.status}`);
  return parseRss(await res.text());
}
