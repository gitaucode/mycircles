// Turns a pasted TikTok, Spotify, Apple Music or YouTube link into something the app can play.
// Every address we fetch or hand back is rebuilt from checked parts, never passed through as typed.
import type { Env } from './index';

export type LinkInfo = {
  service: 'tiktok' | 'spotify' | 'apple' | 'youtube';
  shape: 'tall' | 'wide' | 'song' | 'list';
  isSong: boolean;
  url: string; embed: string; title: string; by?: string; thumb?: string;
};
type Found = Omit<LinkInfo, 'title' | 'by' | 'thumb'> & { by?: string; lookup?: string; page?: string };

const SHORT = new Set(['vm.tiktok.com', 'vt.tiktok.com', 'spotify.link']);
const bare = (host: string) => host.toLowerCase().replace(/^(www|m)\./, '');

function parse(raw: string): URL | null {
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' && !url.port && !url.username ? url : null;
  } catch { return null; }
}
const isShort = (url: URL) => SHORT.has(url.hostname) || (bare(url.hostname) === 'tiktok.com' && url.pathname.startsWith('/t/'));

export function recognise(url: URL): Found | null {
  const host = bare(url.hostname), path = url.pathname;
  if (host === 'tiktok.com') {
    const m = path.match(/^\/(@[\w.-]{1,40})?\/?(?:video|photo)\/(\d{8,25})/);
    if (!m) return null;
    return { service: 'tiktok', shape: 'tall', isSong: false, by: m[1], url: `https://www.tiktok.com/${m[1] ?? '@'}/video/${m[2]}`,
      embed: `https://www.tiktok.com/player/v1/${m[2]}?autoplay=1&music_info=1&description=1&rel=0` };
  }
  if (host === 'open.spotify.com') {
    const m = path.match(/^\/(?:intl-[\w-]+\/)?(track|album|playlist|artist|episode|show)\/([A-Za-z0-9]{22})(?:\/|$)/);
    if (!m) return null;
    const clean = `https://open.spotify.com/${m[1]}/${m[2]}`;
    return { service: 'spotify', shape: ['track', 'episode'].includes(m[1]) ? 'song' : 'list', isSong: m[1] === 'track', url: clean,
      embed: `https://open.spotify.com/embed/${m[1]}/${m[2]}`, lookup: `https://open.spotify.com/oembed?url=${encodeURIComponent(clean)}` };
  }
  if (host === 'youtube.com' || host === 'music.youtube.com' || host === 'youtu.be') {
    const id = host === 'youtu.be' ? path.slice(1) : path.match(/^\/(?:shorts|live|embed)\/([^/]+)/)?.[1] ?? (path === '/watch' ? url.searchParams.get('v') : null);
    if (!id || !/^[\w-]{11}$/.test(id)) return null;
    const short = path.startsWith('/shorts/'), clean = short ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}`;
    return { service: 'youtube', shape: short ? 'tall' : 'wide', isSong: true, url: clean,
      embed: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0`,
      lookup: `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}` };
  }
  if (host === 'music.apple.com') {
    const m = path.match(/^\/([a-z]{2})\/(album|song|playlist)\/(?:([^/]+)\/)?((?:pl\.)?[\w-]+)$/);
    if (!m) return null;
    const inAlbum = m[2] === 'album' ? url.searchParams.get('i') : null;
    const song = m[2] === 'song' ? m[4] : inAlbum;
    if (song && !/^\d{5,15}$/.test(song)) return null;
    const rest = `music.apple.com/${m[1]}/${m[2]}/${m[3] ? `${m[3]}/` : ''}${m[4]}${inAlbum ? `?i=${inAlbum}` : ''}`;
    return { service: 'apple', shape: song ? 'song' : 'list', isSong: Boolean(song), url: `https://${rest}`, embed: `https://embed.${rest}`,
      page: song ? `https://music.apple.com/${m[1]}/song/${m[3] ? m[3] : 'song'}/${song}` : undefined,
      lookup: song ? `https://itunes.apple.com/lookup?id=${song}&country=${m[1]}` : `https://music.apple.com/api/oembed?url=${encodeURIComponent(`https://${rest}`)}` };
  }
  return null;
}

const get = (url: string, redirect: 'manual' | 'follow' = 'follow') =>
  fetch(url, { redirect, signal: AbortSignal.timeout(6000), headers: { 'User-Agent': 'Mozilla/5.0 (compatible; MyCircles link preview)' } });

// Share buttons give short links. Follow them, but only while they stay on these services.
async function unshorten(start: URL): Promise<URL | null> {
  let url = start;
  for (let hop = 0; hop < 4; hop++) {
    if (recognise(url)) return url;
    if (!isShort(url)) return null;
    const res = await get(url.href, 'manual');
    const next = res.headers.get('Location');
    if (next) {
      const to = parse(new URL(next, url).href);
      if (!to) return null;
      url = to;
    } else {
      const page = url.hostname === 'spotify.link' ? (await res.text()).slice(0, 300_000) : '';
      const m = page.match(/https:\/\/open\.spotify\.com\/(?:intl-[\w-]+\/)?(?:track|album|playlist|artist|episode|show)\/[A-Za-z0-9]{22}/);
      return m ? parse(m[0]) : null;
    }
  }
  return recognise(url) ? url : null;
}

const words = (value: unknown, max = 160) => (typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : undefined);
const picture = (value: unknown) => (typeof value === 'string' && /^https:\/\/[^\s"'<>]{1,500}$/.test(value) ? value : undefined);

const plain = (html?: string) => html?.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&quot;/g, '"').replace(/&#x27;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

// Apple's song lookup turns away some servers, ours included, so its public page is the backup.
// Failing both, the link still plays, named after the words in its address.
async function appleSong(lookup: string, page: string): Promise<{ title: string; by?: string; thumb?: string } | null> {
  const res = await get(lookup).catch(() => null);
  const body = res?.ok ? await res.json().catch(() => null) as { results?: Record<string, unknown>[] } | null : null;
  if (body?.results) {
    const song = body.results[0];
    if (!song) return null;
    const art = typeof song.artworkUrl100 === 'string' ? song.artworkUrl100.replace('100x100', '300x300') : null;
    return { title: words(song.trackName) ?? 'Song', by: words(song.artistName, 80), thumb: picture(art) };
  }
  const site = await get(page).catch(() => null);
  if (site?.status === 404) return null;
  const html = site?.ok ? (await site.text()).slice(0, 200_000) : '';
  const meta = (name: string) => plain(html.match(new RegExp(`<meta (?:name|property)="${name}" content="([^"]*)"`))?.[1]);
  const title = words(meta('apple:title')), full = meta('og:title');
  const by = title && full?.startsWith(`${title} by `) ? full.slice(title.length + 4).replace(/ on Apple\s?Music$/, '') : undefined;
  const slug = (page.split('/').at(-2) ?? '').replace(/%[0-9a-f]{2}/gi, '').replace(/-/g, ' ');
  return { title: title ?? words(slug.charAt(0).toUpperCase() + slug.slice(1)) ?? 'Song', by: words(by, 80), thumb: picture(meta('og:image')?.replace(/\/\d+x\d+[a-z]*(-\d+)?\.(jpg|png|webp)$/, '/300x300bb.jpg')) };
}

export async function lookUp(raw: string, userId: string, env: Env): Promise<LinkInfo | 'busy' | null> {
  const typed = parse(raw.trim().slice(0, 600));
  if (!typed) return null;
  let found = recognise(typed);
  if (!found && !isShort(typed)) return null;
  const key = found?.url ?? `https://${typed.hostname}${typed.pathname}`;
  const saved = await env.DB.prepare('SELECT data FROM links WHERE url = ?').bind(key).first<{ data: string }>();
  if (saved) return JSON.parse(saved.data) as LinkInfo;
  if (env.AUTH_LIMIT && !(await env.AUTH_LIMIT.limit({ key: `link:${userId}` })).success) return 'busy';

  try {
    if (!found) {
      const full = await unshorten(typed);
      found = full && recognise(full);
      if (!found) return null;
    }
    const { lookup, page, ...rest } = found;
    let info: LinkInfo;
    if (!lookup) info = { ...rest, title: found.by ? `${found.by} on TikTok` : 'TikTok video' };
    else if (page) {
      const about = await appleSong(lookup, page);
      if (!about) return null;
      info = { ...rest, ...about };
    } else {
      const res = await get(lookup);
      if (!res.ok) return null; // private, deleted, or never existed
      const body = await res.json() as Record<string, unknown>;
      info = { ...rest, title: words(body.title) ?? 'Link', by: words(body.author_name, 80), thumb: picture(body.thumbnail_url) };
    }
    const data = JSON.stringify(info);
    await env.DB.batch([...new Set([key, info.url])].map((url) => env.DB.prepare('INSERT OR REPLACE INTO links (url, data) VALUES (?, ?)').bind(url, data)));
    return info;
  } catch (e) {
    console.warn('Link lookup failed', e);
    return null;
  }
}

// ── Links already shared in chats ────────────────────────────────────────────

const IN_TEXT = /https:\/\/[^\s<>"']+/;
export function linkIn(text: string | null): string | null {
  const raw = text?.match(IN_TEXT)?.[0].replace(/[.,!?;:)\]]+$/, '');
  const url = raw ? parse(raw) : null;
  return url && (recognise(url) || isShort(url)) ? raw! : null;
}
function keyOf(raw: string): string {
  const url = parse(raw)!;
  return recognise(url)?.url ?? `https://${url.hostname}${url.pathname}`;
}
// SQL that narrows messages down before the exact check above.
export const HAS_LINK = `(m.text LIKE '%https://%' AND (m.text LIKE '%tiktok.com/%' OR m.text LIKE '%spotify%' OR m.text LIKE '%youtu%' OR m.text LIKE '%music.apple.com/%'))`;

// What we already know about these links. Whoever sent one looked it up, so nothing is fetched here.
export async function savedLinks(raws: string[], env: Env): Promise<Map<string, LinkInfo>> {
  const keys = new Map(raws.map((raw) => [raw, keyOf(raw)]));
  const { results } = await env.DB.prepare('SELECT url, data FROM links WHERE url IN (SELECT value FROM json_each(?))')
    .bind(JSON.stringify([...new Set(keys.values())])).all<{ url: string; data: string }>();
  const known = new Map(results.map((row) => [row.url, JSON.parse(row.data) as LinkInfo]));
  return new Map([...keys].flatMap(([raw, key]) => { const info = known.get(key); return info ? [[raw, info] as const] : []; }));
}

// Not every YouTube link is a song, so a playlist only takes the ones that look like music.
export function isMusic(link: LinkInfo): boolean {
  if (link.service !== 'youtube') return link.isSong;
  return link.shape === 'wide' && /official|audio|lyric|music|remix|\bmix\b|\bft\.?\b|\bfeat\b|vevo|- topic/i.test(`${link.title} ${link.by ?? ''}`);
}
