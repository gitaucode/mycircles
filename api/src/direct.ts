// Private chats between two people.
//
// Two rules matter here. Nobody is unmasked: someone who goes by another name in a circle keeps that name when messaged from there,
// and messaging their real account says nothing about that circle. And strangers cannot barge in: with no circle in common, one message
// is a request, and nothing more goes through until the other person says yes.
import type { Env } from './index';
import { badRequest, identity, isoTime, json, mediaUrl, notFound, PERSON, pushTo } from './shared';

const DAY = 24 * 3600_000;
const REAL = 'direct IS NULL'; // a true circle
const blocked = (a: string, b: string) => `EXISTS (SELECT 1 FROM blocks WHERE (blocker_id = ${a} AND blocked_id = ${b}) OR (blocker_id = ${b} AND blocked_id = ${a}))`;
// Both are in the circle under their own names. If either is not, the two are not said to share it.
const SHARED = (a: string, b: string) => `EXISTS (SELECT 1 FROM circle_members x JOIN circle_members y ON y.circle_id = x.circle_id AND y.user_id = ${b} JOIN circles c ON c.id = x.circle_id AND c.${REAL}
  WHERE x.user_id = ${a} AND NOT EXISTS (SELECT 1 FROM circle_identities i WHERE i.circle_id = x.circle_id AND i.user_id IN (${a}, ${b})))`;

type Thread = { id: string; asked_by: string | null; role: string; other: string | null; name: string | null; username: string | null; initials: string | null; gradient: number | null; avatar_id: string | null; photo_id: string | null; masked: number };
const THREADS = `SELECT c.id, c.asked_by, me.role, o.user_id AS other, ${PERSON.name} AS name, u.username, ${PERSON.initials} AS initials, ${PERSON.gradient} AS gradient, ${PERSON.avatar} AS avatar_id, ${PERSON.photo} AS photo_id, ci.user_id IS NOT NULL AS masked
  FROM circles c JOIN circle_members me ON me.circle_id = c.id AND me.user_id = ?1 LEFT JOIN circle_members o ON o.circle_id = c.id AND o.user_id != ?1 LEFT JOIN users u ON u.id = o.user_id ${identity('o.user_id', 'c.id')}
  WHERE c.direct IS NOT NULL`;

const mapThread = async (t: Thread, userId: string, origin: string, env: Env) => ({
  id: t.id, state: !t.other ? 'gone' : !t.asked_by ? 'open' : t.asked_by === userId ? 'asked' : 'asks',
  person: {
    id: t.other ?? '', name: t.name ?? 'Deleted account', username: t.masked || !t.other ? undefined : t.username ?? undefined,
    face: { initials: t.initials ?? '–', gradientIndex: t.gradient ?? 0, avatarId: t.avatar_id ?? undefined, photoUri: t.photo_id ? await mediaUrl(t.photo_id, origin, env) : undefined },
  },
});
const oneThread = (id: string, userId: string, env: Env) => env.DB.prepare(`${THREADS} AND c.id = ?2`).bind(userId, id).first<Thread>();

async function list(userId: string, origin: string, env: Env): Promise<Response> {
  const { results } = await env.DB.prepare(
    `SELECT t.*, m.sender_id, m.type, m.text, m.deleted_at, m.created_at AS at,
       (SELECT COUNT(*) FROM messages n WHERE n.circle_id = t.id AND n.seq > (SELECT last_read_seq FROM circle_members WHERE circle_id = t.id AND user_id = ?1) AND n.sender_id != ?1 AND n.deleted_at IS NULL) AS unread
     FROM (${THREADS}) t JOIN messages m ON m.seq = (SELECT MAX(seq) FROM messages WHERE circle_id = t.id)
     WHERE NOT EXISTS (SELECT 1 FROM blocks WHERE blocker_id = ?1 AND blocked_id = t.other) ORDER BY m.seq DESC LIMIT 200`
  ).bind(userId).all<Thread & { sender_id: string; type: string; text: string | null; deleted_at: string | null; at: string; unread: number }>();
  const all = await Promise.all(results.map(async (t) => ({
    ...(await mapThread(t, userId, origin, env)), at: isoTime(t.at), unread: t.unread, quiet: t.role === 'declined',
    last: `${t.sender_id === userId ? 'You: ' : ''}${t.deleted_at ? 'Message deleted' : t.type === 'memory' ? 'Photo' : t.type === 'voice' ? 'Voice note' : t.text ?? ''}`,
  })));
  // A request turned down stays out of sight, and the person who sent it is not told.
  return json({ chats: all.filter((t) => t.state !== 'asks'), asks: all.filter((t) => t.state === 'asks' && !t.quiet) });
}

// Who you could write to: people you share a circle with, under their own names.
async function people(userId: string, origin: string, env: Env): Promise<Response> {
  const { results } = await env.DB.prepare(
    `SELECT u.name, u.username, u.initials, u.avatar_gradient_index AS gradient, u.avatar_id, u.photo_media_id AS photo_id FROM users u
     WHERE u.id != ?1 AND u.password_hash IS NOT NULL AND ${SHARED('?1', 'u.id')} AND NOT ${blocked('?1', 'u.id')} ORDER BY lower(u.name) LIMIT 200`
  ).bind(userId).all<{ name: string; username: string; initials: string; gradient: number; avatar_id: string | null; photo_id: string | null }>();
  return json(await Promise.all(results.map(async (p) => ({ id: p.username, name: p.name, username: p.username,
    face: { initials: p.initials, gradientIndex: p.gradient, avatarId: p.avatar_id ?? undefined, photoUri: p.photo_id ? await mediaUrl(p.photo_id, origin, env) : undefined } }))));
}

// Opens the chat with someone, making it if it is new. Nothing shows up on their side until something is written.
async function start(request: Request, userId: string, origin: string, env: Env): Promise<Response> {
  const body = await request.json() as { username?: string; circleId?: string; userId?: string };
  let other: string | undefined, masked = false, together = false;
  if (body.circleId) {
    const both = await env.DB.prepare(
      `SELECT EXISTS (SELECT 1 FROM circle_identities i WHERE i.circle_id = c.id AND i.user_id IN (?1, ?2)) AS masked FROM circles c JOIN circle_members a ON a.circle_id = c.id AND a.user_id = ?1 JOIN circle_members b ON b.circle_id = c.id AND b.user_id = ?2 WHERE c.id = ?3 AND c.${REAL}`
    ).bind(userId, body.userId ?? '', body.circleId).first<{ masked: number }>();
    if (!both) return notFound();
    other = body.userId; masked = Boolean(both.masked); together = true;
  } else {
    other = (await env.DB.prepare('SELECT id FROM users WHERE username = ? AND password_hash IS NOT NULL').bind(`@${String(body.username ?? '').toLowerCase().replace(/^@/, '')}`).first<{ id: string }>())?.id;
  }
  if (!other) return notFound();
  if (other === userId) return badRequest('That is you');
  const how = await env.DB.prepare(`SELECT ${blocked('?1', '?2')} AS blocked, ${SHARED('?1', '?2')} AS shared`).bind(userId, other).first<{ blocked: number; shared: number }>();
  if (how!.blocked) return notFound();
  together ||= Boolean(how!.shared);

  const key = [userId, other].sort().join(':') + (masked ? `:${body.circleId}` : '');
  const found = await env.DB.prepare('SELECT id, asked_by FROM circles WHERE direct = ?').bind(key).first<{ id: string; asked_by: string | null }>();
  if (found) {
    if (found.asked_by === userId && together) await env.DB.prepare('UPDATE circles SET asked_by = NULL WHERE id = ?').bind(found.id).run();
    return json(await mapThread((await oneThread(found.id, userId, env))!, userId, origin, env));
  }
  if (!together) {
    const asked = await env.DB.prepare('SELECT COUNT(*) AS n FROM circles WHERE asked_by = ? AND created_at > ?').bind(userId, new Date(Date.now() - DAY).toISOString().slice(0, 19).replace('T', ' ')).first<{ n: number }>();
    if (asked!.n >= 10) return json({ message: 'You have written to a lot of new people today. Try again tomorrow.' }, { status: 429 });
  }
  const id = crypto.randomUUID();
  const enter = 'INSERT OR IGNORE INTO circle_members (circle_id, user_id, last_read_seq) SELECT c.id, ?2, (SELECT COALESCE(MAX(seq), 0) FROM messages) FROM circles c WHERE c.direct = ?1';
  await env.DB.batch([
    env.DB.prepare("INSERT INTO circles (id, name, emoji, vibe, type, privacy, created_by_user_id, direct, asked_by) VALUES (?, 'Private chat', '', '', 'Custom', 'Invite only', ?, ?, ?) ON CONFLICT DO NOTHING").bind(id, userId, key, together ? null : userId),
    env.DB.prepare(enter).bind(key, userId), env.DB.prepare(enter).bind(key, other),
    ...(masked ? [env.DB.prepare( // both keep the name and photo they have in the circle this came from
      `INSERT OR IGNORE INTO circle_identities (circle_id, user_id, name, initials, gradient_index, avatar_id, photo_media_id) SELECT c.id, i.user_id, i.name, i.initials, i.gradient_index, i.avatar_id, i.photo_media_id
       FROM circle_identities i JOIN circles c ON c.direct = ?1 WHERE i.circle_id = ?2 AND i.user_id IN (?3, ?4)`).bind(key, body.circleId, userId, other)] : []),
  ]);
  const made = await env.DB.prepare('SELECT id FROM circles WHERE direct = ?').bind(key).first<{ id: string }>();
  return json(await mapThread((await oneThread(made!.id, userId, env))!, userId, origin, env), { status: 201 });
}

// Asked before any message is saved. Null: go ahead.
export async function mayWrite(circleId: string, userId: string, type: string, env: Env): Promise<{ stop?: Response; direct: boolean; request?: boolean }> {
  const t = await env.DB.prepare('SELECT direct, asked_by, (SELECT user_id FROM circle_members WHERE circle_id = c.id AND user_id != ?2) AS other FROM circles c WHERE id = ?1').bind(circleId, userId).first<{ direct: string | null; asked_by: string | null; other: string | null }>();
  if (!t?.direct) return { direct: false };
  const no = (message: string) => ({ direct: true, stop: json({ message }, { status: 403 }) });
  if (!t.other) return no('This account was deleted, so nobody would read it.');
  if ((await env.DB.prepare(`SELECT ${blocked('?1', '?2')} AS n`).bind(userId, t.other).first<{ n: number }>())!.n) return no('You can’t message each other.');
  if (t.asked_by === userId) {
    if (type !== 'text') return no('You can send photos and voice notes once they accept.');
    if (await env.DB.prepare('SELECT 1 FROM messages WHERE circle_id = ? AND sender_id = ? LIMIT 1').bind(circleId, userId).first()) return no('They have to accept your first message before you can write again.');
    return { direct: true, request: true };
  }
  if (t.asked_by) await accept(circleId, userId, env); // answering is a yes
  return { direct: true };
}
const accept = (id: string, userId: string, env: Env) => env.DB.batch([
  env.DB.prepare('UPDATE circles SET asked_by = NULL WHERE id = ? AND direct IS NOT NULL').bind(id),
  env.DB.prepare("UPDATE circle_members SET role = 'member' WHERE circle_id = ? AND user_id = ?").bind(id, userId),
]);

const CHAT_ONLY = /^(messages|read|socket|socket-ticket)$/;
// A private chat is not a circle to anyone: no page, plans, people or invites.
export async function hiddenCircle(path: string, env: Env): Promise<boolean> {
  const at = path.match(/^\/circles\/([^/]+)(?:\/([^/]+))?/);
  if (!at || CHAT_ONLY.test(at[2] ?? '')) return false;
  return Boolean(await env.DB.prepare('SELECT 1 FROM circles WHERE id = ? AND direct IS NOT NULL').bind(at[1]).first());
}

export async function directRoutes(request: Request, path: string, userId: string, origin: string, env: Env, ctx: ExecutionContext): Promise<Response | null> {
  if (!path.startsWith('/direct')) return null;
  const { method } = request;
  if (path === '/direct') return method === 'GET' ? list(userId, origin, env) : method === 'POST' ? start(request, userId, origin, env) : null;
  if (path === '/direct/people' && method === 'GET') return people(userId, origin, env);
  const at = path.match(/^\/direct\/([^/]+)(?:\/(accept|decline))?$/), thread = at && await oneThread(at[1], userId, env);
  if (!at || !thread) return notFound();
  if (method === 'GET' && !at[2]) return json(await mapThread(thread, userId, origin, env));
  if (method === 'POST' && at[2] && thread.asked_by && thread.asked_by !== userId) {
    if (at[2] === 'accept') {
      await accept(thread.id, userId, env);
      const me = await env.DB.prepare(`SELECT ${PERSON.name} AS name FROM users u ${identity('u.id', '?2')} WHERE u.id = ?1`).bind(userId, thread.id).first<{ name: string }>();
      ctx.waitUntil(pushTo(env, [thread.asked_by], me!.name, 'Said yes to your message. You can chat now.', { circleId: thread.id }));
    } else await env.DB.prepare("UPDATE circle_members SET role = 'declined' WHERE circle_id = ? AND user_id = ?").bind(thread.id, userId).run();
    return json(await mapThread((await oneThread(thread.id, userId, env))!, userId, origin, env));
  }
  return at[2] ? json(await mapThread(thread, userId, origin, env)) : null;
}
