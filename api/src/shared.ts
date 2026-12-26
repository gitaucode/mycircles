// Small pieces every part of the server uses: sign-in tokens, replies, media links, and how people and messages are read.
import type { Env } from './index';

export function b64(bytes: ArrayBuffer): string {
  const all = new Uint8Array(bytes); let text = '';
  for (let i = 0; i < all.length; i += 0x8000) text += String.fromCharCode(...all.subarray(i, i + 0x8000));
  return btoa(text);
}

export type MessageRow = {
  story_by?: string | null; story_text?: string | null; story_name?: string | null;
  id: string;
  circle_id: string;
  sender_id: string;
  sender_name: string;
  sender_initials: string;
  sender_gradient: number;
  type: string;
  text: string | null;
  voice_duration: string | null;
  memory_caption: string | null;
  media_id: string | null;
  created_at: string;
  seq: number;
  deleted_at: string | null;
  sender_avatar_id: string | null;
  sender_photo_id: string | null;
  plan_id: string | null; shared_post: string | null; stars: string | null;
  reply_to: string | null;
  r_type: string | null;
  r_text: string | null;
  r_name: string | null;
};

export async function getSigningKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

export function b64url(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function b64urlDecode(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(padded.padEnd(padded.length + (4 - padded.length % 4) % 4, '='));
  return Uint8Array.from(binary, c => c.charCodeAt(0));
}

export async function signJwt(payload: Record<string, unknown>, secret: string, ttlSeconds = 60 * 60 * 24 * 30): Promise<string> {
  const header = b64url(new TextEncoder().encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const body   = b64url(new TextEncoder().encode(JSON.stringify({
    ...payload,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  })));
  const key = await getSigningKey(secret);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${header}.${body}`));
  return `${header}.${body}.${b64url(sig)}`;
}

export async function verifyJwt(token: string, secret: string): Promise<Record<string, unknown> | null> {
  try {
    const [header, body, sig] = token.split('.');
    if (!header || !body || !sig) return null;
    const key = await getSigningKey(secret);
    const valid = await crypto.subtle.verify(
      'HMAC', key,
      b64urlDecode(sig),
      new TextEncoder().encode(`${header}.${body}`),
    );
    if (!valid) return null;
    const payload = JSON.parse(new TextDecoder().decode(b64urlDecode(body)));
    if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 100_000, hash: 'SHA-256' }, keyMaterial, 256,
  );
  return `${b64url(salt.buffer)}:${b64url(bits)}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [saltB64, hashB64] = stored.split(':');
  if (!saltB64 || !hashB64) return false;
  const salt = b64urlDecode(saltB64);
  const keyMaterial = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 100_000, hash: 'SHA-256' }, keyMaterial, 256,
  );
  return b64url(bits) === hashB64;
}

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type,Authorization,X-Circle-Id,X-Clock',
};

export const jsonHeaders = { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders };

export function json(data: unknown, init: ResponseInit = {}) {
  return new Response(JSON.stringify(data), {
    ...init,
    headers: { ...jsonHeaders, ...(init.headers as Record<string, string> | undefined) },
  });
}

export function notFound()    { return json({ message: 'Not found' },    { status: 404 }); }

export function badRequest(m: string) { return json({ message: m },      { status: 400 }); }

export function unauthorized()        { return json({ message: 'Unauthorized' }, { status: 401 }); }

export async function isCircleMember(circleId: string, userId: string, env: Env): Promise<boolean> {
  return Boolean(await env.DB.prepare(
    'SELECT 1 FROM circle_members WHERE circle_id = ? AND user_id = ?'
  ).bind(circleId, userId).first());
}

export const room = (circleId: string, env: Env) => env.ROOMS.get(env.ROOMS.idFromName(circleId));

// ─── Signed media links ───────────────────────────────────────────────────────
// Images and audio players cannot send a login header, so the API hands members a
// link that works for one to two days. Expiry is rounded so links stay cacheable.

export async function mediaUrl(id: string, origin: string, env: Env): Promise<string> {
  const day = 86400;
  const exp = (Math.floor(Date.now() / 1000 / day) + 2) * day;
  const sig = await crypto.subtle.sign(
    'HMAC', await getSigningKey(env.JWT_SECRET), new TextEncoder().encode(`media:${id}:${exp}`));
  return `${origin}${env.BASE_PATH ?? ''}/media/${id}?exp=${exp}&sig=${b64url(sig)}`;
}

export async function mediaLinkIsValid(id: string, url: URL, env: Env): Promise<boolean> {
  const exp = Number(url.searchParams.get('exp'));
  const sig = url.searchParams.get('sig');
  if (!sig || !Number.isFinite(exp) || exp < Date.now() / 1000) return false;
  try {
    return await crypto.subtle.verify(
      'HMAC', await getSigningKey(env.JWT_SECRET), b64urlDecode(sig),
      new TextEncoder().encode(`media:${id}:${exp}`));
  } catch { return false; }
}

export const isoTime = (t: string) => (t.includes('T') ? t : `${t.replace(' ', 'T')}Z`);

export async function mapMessage(row: MessageRow, origin: string, env: Env, reactions: Reaction[] = []) {
  const deleted = Boolean(row.deleted_at);
  return {
    id:            row.id,
    seq:           row.seq,
    circleId:      row.circle_id,
    senderId:      row.sender_id,
    senderName:    row.sender_name,
    senderInitials:row.sender_initials,
    senderGradient:row.sender_gradient,
    senderAvatarId:row.sender_avatar_id ?? undefined,
    senderPhotoUri:row.sender_photo_id ? await mediaUrl(row.sender_photo_id, origin, env) : undefined,
    type:          deleted ? 'deleted' : row.type,
    text:          deleted ? undefined : row.text ?? undefined,
    voiceDuration: deleted ? undefined : row.voice_duration ?? undefined,
    memoryCaption: deleted ? undefined : row.memory_caption ?? undefined,
    mediaId:       deleted ? undefined : row.media_id ?? undefined,
    mediaUrl:      !deleted && row.media_id ? await mediaUrl(row.media_id, origin, env) : undefined,
    planId:        row.plan_id ?? undefined,
    sharedPost:    deleted ? undefined : row.shared_post ?? undefined, // only the id: the app asks for the post itself, so blocks and deletions hold
    stars:         deleted ? undefined : row.stars ?? undefined, // whose stars to draw above the words
    replyTo:       !deleted && row.reply_to ? { id: row.reply_to, name: row.r_name ?? '', type: row.r_type ?? 'deleted', text: row.r_type === 'deleted' ? undefined : row.r_text ?? undefined } : undefined,
    story:         !deleted && row.story_by ? { userId: row.story_by, name: row.story_name ?? '', text: row.story_text ?? undefined } : undefined,
    reactions:     deleted ? [] : reactions,
    timestamp:     isoTime(row.created_at),
  };
}

// A person as this circle knows them. Expects aliases u (users) and ci (circle_identities).
// With a circle identity, nothing falls back to the real profile, or it would leak.
export const PERSON = {
  name: 'COALESCE(ci.name, u.name)',
  initials: 'COALESCE(ci.initials, u.initials)',
  gradient: 'COALESCE(ci.gradient_index, u.avatar_gradient_index)',
  avatar: 'CASE WHEN ci.user_id IS NULL THEN u.avatar_id ELSE ci.avatar_id END',
  photo: 'CASE WHEN ci.user_id IS NULL THEN u.photo_media_id ELSE ci.photo_media_id END',
};

export const identity = (user: string, circle: string) =>
  `LEFT JOIN circle_identities ci ON ci.user_id = ${user} AND ci.circle_id = ${circle}`;

// Hides messages from people this viewer has blocked. Takes the viewer as one bound value.
export const NOT_BLOCKED = 'NOT EXISTS (SELECT 1 FROM blocks b WHERE b.blocker_id = ? AND b.blocked_id = m.sender_id)';

export const MESSAGE_SELECT = `SELECT m.id, m.circle_id, m.sender_id, ${PERSON.name} AS sender_name,
    ${PERSON.initials} AS sender_initials, ${PERSON.gradient} AS sender_gradient,
    ${PERSON.avatar} AS sender_avatar_id, ${PERSON.photo} AS sender_photo_id,
    m.type, m.text, m.voice_duration, m.memory_caption, m.media_id, m.created_at, m.seq, m.deleted_at,
    m.plan_id, m.reply_to, CASE WHEN rm.deleted_at IS NULL THEN rm.type ELSE 'deleted' END AS r_type,
    substr(rm.text, 1, 140) AS r_text, COALESCE(ri.name, ru.name) AS r_name,
    m.shared_post, m.stars, m.story_by, m.story_text, COALESCE(si.name, su.name) AS story_name
  FROM messages m JOIN users u ON u.id = m.sender_id ${identity('m.sender_id', 'm.circle_id')}
  LEFT JOIN messages rm ON rm.id = m.reply_to LEFT JOIN users ru ON ru.id = rm.sender_id
  LEFT JOIN circle_identities ri ON ri.user_id = rm.sender_id AND ri.circle_id = rm.circle_id
  LEFT JOIN users su ON su.id = m.story_by LEFT JOIN circle_identities si ON si.user_id = m.story_by AND si.circle_id = m.circle_id`;

export type Reaction = { emoji: string; userIds: string[] };

export async function reactionsFor(ids: string[], env: Env): Promise<Map<string, Reaction[]>> {
  const found = new Map<string, Reaction[]>();
  if (ids.length === 0) return found;
  const { results } = await env.DB.prepare(
    `SELECT message_id, emoji, user_id FROM message_reactions WHERE message_id IN (SELECT value FROM json_each(?)) ORDER BY rowid`
  ).bind(JSON.stringify(ids)).all<{ message_id: string; emoji: string; user_id: string }>();
  for (const { message_id, emoji, user_id } of results) {
    const list = found.get(message_id) ?? [];
    const same = list.find(x => x.emoji === emoji);
    if (same) same.userIds.push(user_id); else list.push({ emoji, userIds: [user_id] });
    found.set(message_id, list);
  }
  return found;
}

// The person who started a circle, or someone they made a moderator.
export const runsCircle = (circle: string, who: string) =>
  `(EXISTS (SELECT 1 FROM circles rc WHERE rc.id = ${circle} AND rc.direct IS NULL AND rc.created_by_user_id = ${who}) OR EXISTS (SELECT 1 FROM circle_members rm WHERE rm.circle_id = ${circle} AND rm.user_id = ${who} AND rm.role = 'moderator'))`;

export async function notifyCircleMembers(env: Env, circleId: string, senderId: string, title: string, body: string) {
  try {
    const { results } = await env.DB.prepare(
      'SELECT u.push_token FROM users u JOIN circle_members cm ON u.id = cm.user_id WHERE cm.circle_id = ? AND u.id != ? AND u.push_token IS NOT NULL AND NOT EXISTS (SELECT 1 FROM blocks b WHERE b.blocker_id = u.id AND b.blocked_id = ?)'
    ).bind(circleId, senderId, senderId).all<{ push_token: string }>();
    await push(results.map(r => r.push_token), title, body, { circleId }); // opens this chat when tapped
  } catch (e) {
    console.error('Push error:', e);
  }
}

// To these people and nobody else. `data` says what opens when they tap it.
export async function pushTo(env: Env, userIds: string[], title: string, body: string, data: { circleId?: string; path?: string }) {
  try {
    const { results } = await env.DB.prepare('SELECT push_token FROM users WHERE push_token IS NOT NULL AND id IN (SELECT value FROM json_each(?))')
      .bind(JSON.stringify(userIds)).all<{ push_token: string }>();
    await push(results.map(r => r.push_token), title, body, data);
  } catch (e) {
    console.error('Push error:', e);
  }
}

async function push(tokens: string[], title: string, body: string, data: { circleId?: string; path?: string }) {
  if (tokens.length === 0) return;
  await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(tokens.map(to => ({ to, sound: 'default', title, body, channelId: 'default', data }))),
  });
}

// A line the app adds to a chat by itself, such as "The camera is open". Tapping it opens the plan.
export async function postNotice(env: Env, circleId: string, senderId: string, text: string, planId: string): Promise<void> {
  const id = crypto.randomUUID();
  await env.DB.prepare(
    `INSERT INTO messages (id, circle_id, sender_id, type, text, plan_id, seq) SELECT ?, ?, ?, 'moment', ?, ?, COALESCE(MAX(seq), 0) + 1 FROM messages`
  ).bind(id, circleId, senderId, text, planId).run();
  const row = await env.DB.prepare(`${MESSAGE_SELECT} WHERE m.id = ?`).bind(id).first<MessageRow>();
  if (row) await room(circleId, env).broadcast(JSON.stringify({ event: 'message', message: await mapMessage(row, '', env) })).catch(() => {});
}

export const EMOJI = /^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator}|\u200d|\ufe0f){1,8}$/u;
