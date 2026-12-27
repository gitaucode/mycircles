// Everything that reaches past a circle: public posts and their comments, finding people and circles, asking to join, and answering reports.
//
// One rule runs through this file. A person can have a different name inside a circle, and nothing here may connect the two.
// So people are known here by username, and their internal id is never sent.
import { wipe } from './files';
import type { Env } from './index';
import { clock, starsOf } from './stars';
import { linkIn, LinkInfo, savedLinks } from './links';
import { oneCirclePost } from './social';
import { dropPhoto, flagPerson, HELD, lookAt, refuses, REFUSED, Verdict } from './photos';
import { badRequest, EMOJI, isoTime, json, mediaUrl, notFound, pushTo, runsCircle } from './shared';

const PAGE = 15, HIDE_AFTER = 3;
const DAY = 24 * 3600_000;
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
const tooMany = (message: string) => json({ message }, { status: 429 });

const FACE = 'u.name, u.username, u.initials, u.avatar_gradient_index AS gradient, u.avatar_id, u.photo_media_id AS photo_id';
type FaceRow = { name: string; username: string; initials: string; gradient: number; avatar_id: string | null; photo_id: string | null };
async function person(row: FaceRow, origin: string, env: Env) {
  return {
    id: row.username, name: row.name, username: row.username,
    face: { initials: row.initials, gradientIndex: row.gradient, avatarId: row.avatar_id ?? undefined, photoUri: row.photo_id ? await mediaUrl(row.photo_id, origin, env) : undefined },
  };
}
// Out in the open a block works both ways: neither sees the other.
const apart = (who: string) => `NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = ?1 AND b.blocked_id = ${who}) OR (b.blocker_id = ${who} AND b.blocked_id = ?1))`;

const byUsername = (name: string, viewer: string, env: Env) => env.DB.prepare(
  `SELECT u.id, u.bio, u.sign, u.song, ${FACE} FROM users u WHERE u.username = ?2 AND u.password_hash IS NOT NULL AND ${apart('u.id')}`
).bind(viewer, `@${name.toLowerCase().replace(/^@/, '')}`).first<FaceRow & { id: string; bio: string | null; sign: string | null; song: string | null }>();

// ─── Posts ────────────────────────────────────────────────────────────────────

type PostRow = FaceRow & { id: string; user_id: string; text: string | null; media_id: string | null; created_at: string; hidden: number; sensitive: number; held: number; comments: number; expires_at: string | null; repost_of: string | null; reposts: number; reposted: number; outside: number; sort?: string };
const GHOST_HOURS = [1, 24, 72, 168];
// A held photo's clock starts when it goes up.
const THERE = "(p.expires_at IS NULL OR p.held = 1 OR p.expires_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))";
// People you share a circle with, both under your own names. Anything else could hint at who someone is in there.
const FRIEND = `(p.user_id = ?1 OR EXISTS (SELECT 1 FROM circle_members x JOIN circle_members y ON y.circle_id = x.circle_id AND y.user_id = p.user_id JOIN circles c ON c.id = x.circle_id AND c.direct IS NULL
  WHERE x.user_id = ?1 AND NOT EXISTS (SELECT 1 FROM circle_identities i WHERE i.circle_id = x.circle_id AND i.user_id IN (?1, p.user_id))))`;
// A repost without words is only as visible as what it points at.
const ORIGINAL = `(p.repost_of IS NULL OR p.text IS NOT NULL OR EXISTS (SELECT 1 FROM posts o WHERE o.id = p.repost_of AND o.hidden = 0 AND o.expires_at IS NULL AND ${apart('o.user_id')}))`;
const POSTS = `SELECT p.*, u.outside, ${FACE}, (SELECT COUNT(*) FROM posts r WHERE r.repost_of = p.id AND r.hidden = 0) AS reposts, EXISTS (SELECT 1 FROM posts r WHERE r.repost_of = p.id AND r.user_id = ?1 AND r.text IS NULL) AS reposted, (SELECT COUNT(*) FROM post_comments pc WHERE pc.post_id = p.id AND pc.hidden = 0 AND ${apart('pc.user_id')}) AS comments
  FROM posts p JOIN users u ON u.id = p.user_id WHERE (p.hidden = 0 OR p.user_id = ?1) AND ${THERE} AND ${apart('p.user_id')} AND ${ORIGINAL}`;

async function mapPosts(rows: PostRow[], userId: string, origin: string, env: Env, inner = false): Promise<any[]> {
  const links = await savedLinks(rows.flatMap((p) => linkIn(p.text) ?? []), env);
  const { results: tallies } = await env.DB.prepare(
    `SELECT post_id, emoji, COUNT(*) AS n, MAX(user_id = ?1) AS mine FROM post_reactions WHERE post_id IN (SELECT value FROM json_each(?2)) GROUP BY post_id, emoji ORDER BY n DESC`
  ).bind(userId, JSON.stringify(rows.map((p) => p.id))).all<{ post_id: string; emoji: string; n: number; mine: number }>();
  // What each repost points at, one level deep. Missing means deleted, hidden, or by someone blocked.
  const ids = inner ? [] : [...new Set(rows.flatMap((p) => p.repost_of ?? []))];
  const originals = ids.length ? await mapPosts((await env.DB.prepare(`${POSTS} AND p.id IN (SELECT value FROM json_each(?2)) AND p.hidden = 0`).bind(userId, JSON.stringify(ids)).all<PostRow>()).results, userId, origin, env, true) : [];
  return Promise.all(rows.map(async (p) => {
    const raw = linkIn(p.text), link: LinkInfo | undefined = raw ? links.get(raw) : undefined;
    return {
      kind: raw ? 'link' as const : p.media_id ? 'photo' as const : 'text' as const, public: true as const, id: p.id, at: p.created_at, mine: p.user_id === userId, hidden: Boolean(p.hidden), held: p.held ? true : undefined, sensitive: p.sensitive && p.media_id ? true : undefined, until: p.expires_at && !p.held ? p.expires_at : undefined,
      from: await person(p, origin, env), photoUri: p.media_id ? await mediaUrl(p.media_id, origin, env) : undefined, url: raw ?? undefined, link,
      text: (raw ? p.text!.replace(raw, '').replace(/\s{2,}/g, ' ').trim() : p.text) || undefined,
      tally: tallies.filter((t) => t.post_id === p.id).map((t) => ({ emoji: t.emoji, count: t.n, mine: Boolean(t.mine) })), replies: p.comments, reposts: p.reposts, reposted: Boolean(p.reposted),
      outside: Boolean(p.outside) && !p.hidden && !p.expires_at, repost: p.repost_of ? originals.find((o) => o.id === p.repost_of) ?? null : undefined,
    };
  }));
}
export async function listPosts(userId: string, before: string, origin: string, env: Env, author?: string) {
  // In the open feed, you and your friends count as a day newer, so people you know come first.
  const time = author ? 'p.created_at' : `CASE WHEN ${FRIEND} THEN strftime('%Y-%m-%dT%H:%M:%fZ', p.created_at, '+1 day') ELSE p.created_at END`;
  const { results } = await env.DB.prepare(
    `SELECT * FROM (SELECT q.*, ${time.replaceAll('p.', 'q.')} || '|' || q.id AS sort FROM (${POSTS} ${author ? 'AND p.user_id = ?3' : ''}) q) WHERE sort < ?2 ORDER BY sort DESC LIMIT ${PAGE + 1}`
  ).bind(...[userId, before, ...(author ? [author] : [])]).all<PostRow>();
  const page = results.slice(0, PAGE), last = page[page.length - 1];
  return { items: await mapPosts(page, userId, origin, env), next: results.length > PAGE ? last.sort! : null };
}
const seePost = (id: string, userId: string, env: Env) => env.DB.prepare(`${POSTS} AND p.id = ?2`).bind(userId, id).first<PostRow>();

// Only a post this person can see, and that is not hidden while reports are checked, can be passed on.
export const canShare = async (id: string, userId: string, env: Env) => { const post = await seePost(id, userId, env); return Boolean(post && !post.hidden); };

async function addPost(request: Request, userId: string, origin: string, env: Env, ctx: ExecutionContext): Promise<Response> {
  const body = await request.json() as { text?: string; mediaId?: string; sensitive?: boolean; ghost?: number };
  const ghost = body.ghost ?? null;
  if (ghost !== null && !GHOST_HOURS.includes(ghost)) return badRequest('Pick how long it should stay');
  const text = typeof body.text === 'string' ? body.text.trim() : '';
  if (!text && !body.mediaId) return badRequest('Write something or add a photo');
  if (text.length > 500) return badRequest('Keep it under 500 characters');
  if (body.mediaId && !await env.DB.prepare("SELECT 1 FROM media WHERE id = ? AND owner_user_id = ? AND circle_id IS NULL AND content_type LIKE 'image/%'").bind(body.mediaId, userId).first())
    return badRequest('Upload the photo first');
  const today = await env.DB.prepare('SELECT COUNT(*) AS n FROM posts WHERE user_id = ? AND created_at > ?').bind(userId, ago(DAY)).first<{ n: number }>();
  if (today!.n >= 20) return tooMany('That is a lot of public posts for one day. Try again tomorrow.');
  let check: Verdict = { say: 'fine' };
  if (body.mediaId) {
    if (env.AUTH_LIMIT && !(await env.AUTH_LIMIT.limit({ key: `photo:${userId}` })).success) return tooMany('Slow down a little. Try again in a minute.');
    check = await lookAt(body.mediaId, env);
    if (check.say === 'no') {
      if (check.why === 'child') await flagPerson(userId, env);
      await dropPhoto(body.mediaId, env);
      return json({ message: REFUSED[check.why!] }, { status: 422 });
    }
  }
  const held = check.say === 'unsure' ? 1 : 0, sensitive = body.mediaId && (body.sensitive === true || check.say === 'sensitive') ? 1 : 0;
  const id = crypto.randomUUID(), now = new Date().toISOString();
  // Counting and saving is one step, so posting twice at once cannot slip past the limit.
  const saved = await env.DB.prepare(
    `INSERT INTO posts (id, user_id, text, media_id, created_at, sensitive, held, hidden, ghost_hours, expires_at) SELECT ?1, ?2, ?3, ?4, ?5, ?7, ?8, ?8, ?9, ?10 WHERE (SELECT COUNT(*) FROM posts WHERE user_id = ?2 AND created_at > ?6) < 20`
  ).bind(id, userId, text || null, body.mediaId ?? null, now, ago(DAY), sensitive, held, ghost, ghost && new Date(Date.now() + ghost * 3600_000).toISOString()).run();
  if (!saved.meta.changes) return tooMany('That is a lot of public posts for one day. Try again tomorrow.');
  if (held) { // it waits among the reports, and whoever looks after the app is told
    await env.DB.prepare("INSERT INTO reports (id, reporter_id, reported_id, circle_id, message_id, reason, message_text, kind) VALUES (?, 'photo-check', ?, '', ?, ?, ?, 'post')")
      .bind(crypto.randomUUID(), userId, id, HELD[check.why!], text || '[photo]').run();
    const { results: admins } = await env.DB.prepare('SELECT id FROM users WHERE is_admin = 1').all<{ id: string }>();
    ctx.waitUntil(pushTo(env, admins.map((a) => a.id), 'A photo needs a look', HELD[check.why!], { path: '/reports' }));
  }
  return json((await mapPosts([(await seePost(id, userId, env))!], userId, origin, env))[0], { status: 201 });
}
// Passes a public post on to everyone, with or without words of your own.
async function repost(request: Request, id: string, userId: string, origin: string, env: Env, ctx: ExecutionContext): Promise<Response> {
  const body = await request.json().catch(() => ({})) as { text?: string };
  const text = typeof body.text === 'string' ? body.text.trim() : '';
  if (text.length > 500) return badRequest('Keep it under 500 characters');
  let post = await seePost(id, userId, env);
  if (post?.repost_of && !post.text) post = await seePost(post.repost_of, userId, env);
  if (!post || post.hidden) return notFound();
  if (post.expires_at) return badRequest('Ghost posts are meant to go, so they can’t be reposted');
  const saved = await env.DB.prepare(
    `INSERT INTO posts (id, user_id, text, created_at, repost_of) SELECT ?1, ?2, ?3, ?4, ?5 WHERE (SELECT COUNT(*) FROM posts WHERE user_id = ?2 AND created_at > ?6) < 20
       AND (?3 IS NOT NULL OR NOT EXISTS (SELECT 1 FROM posts WHERE repost_of = ?5 AND user_id = ?2 AND text IS NULL))`
  ).bind(crypto.randomUUID(), userId, text || null, new Date().toISOString(), post.id, ago(DAY)).run();
  if (!saved.meta.changes) {
    if (!text && post.reposted) return json({ ok: true });
    return tooMany('That is a lot of public posts for one day. Try again tomorrow.');
  }
  if (post.user_id !== userId) {
    const me = await env.DB.prepare('SELECT name FROM users WHERE id = ?').bind(userId).first<{ name: string }>();
    ctx.waitUntil(pushTo(env, [post.user_id], `${me!.name} reposted your post`, text || post.text || 'Your photo', { path: `/post/${post.id}` }));
  }
  return json({ ok: true }, { status: 201 });
}
async function undoRepost(id: string, userId: string, env: Env): Promise<Response> {
  await env.DB.prepare('DELETE FROM posts WHERE user_id = ?1 AND text IS NULL AND (repost_of = ?2 OR (id = ?2 AND repost_of IS NOT NULL))').bind(userId, id).run();
  return json({ ok: true });
}

// Ghost posts whose time is up. One that was reported stays, out of sight, until someone has looked.
export async function clearGhosts(env: Env): Promise<void> {
  const { results } = await env.DB.prepare(
    `SELECT id FROM posts WHERE expires_at <= ? AND held = 0 AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.status = 'open' AND (r.message_id = posts.id OR r.message_id IN (SELECT id FROM post_comments WHERE post_id = posts.id))) ORDER BY expires_at LIMIT 100`
  ).bind(new Date().toISOString()).all<{ id: string }>();
  for (const { id } of results) await removePost(id, env);
}
async function removePost(id: string, env: Env): Promise<void> {
  await env.DB.prepare('DELETE FROM posts WHERE repost_of = ? AND text IS NULL').bind(id).run();
  const gone = await env.DB.prepare('DELETE FROM posts WHERE id = ? RETURNING media_id').bind(id).first<{ media_id: string | null }>();
  if (!gone?.media_id) return;
  const file = await env.DB.prepare('DELETE FROM media WHERE id = ? AND NOT EXISTS (SELECT 1 FROM users WHERE photo_media_id = media.id) RETURNING r2_key').bind(gone.media_id).first<{ r2_key: string }>();
  if (file) await wipe(file.r2_key, env);
}

// ─── One post and its comments ────────────────────────────────────────────────

type CommentRow = FaceRow & { id: string; user_id: string; text: string; created_at: string };
async function onePost(id: string, userId: string, origin: string, env: Env): Promise<Response> {
  const open = await seePost(id, userId, env);
  if (!open) return oneCirclePost(id, userId, origin, env); // or a post inside a circle, for its members
  if (open.repost_of && !open.text) return onePost(open.repost_of, userId, origin, env);
  const { results } = await env.DB.prepare(
    `SELECT * FROM (SELECT c.id, c.user_id, c.text, c.created_at, ${FACE} FROM post_comments c JOIN users u ON u.id = c.user_id
       WHERE c.post_id = ?2 AND (c.hidden = 0 OR c.user_id = ?1) AND ${apart('c.user_id')} ORDER BY c.created_at DESC LIMIT 200) ORDER BY created_at`
  ).bind(userId, id).all<CommentRow>();
  return json({
    post: (await mapPosts([open], userId, origin, env))[0],
    comments: await Promise.all(results.map(async (c) => ({ id: c.id, at: c.created_at, text: c.text, mine: c.user_id === userId, from: await person(c, origin, env) }))),
  });
}
async function addComment(request: Request, id: string, userId: string, origin: string, env: Env, ctx: ExecutionContext): Promise<Response> {
  const post = await seePost(id, userId, env);
  if (!post || post.hidden) return notFound();
  const { text } = await request.json() as { text?: string };
  const words = typeof text === 'string' ? text.trim() : '';
  if (!words) return badRequest('Write something first');
  if (words.length > 500) return badRequest('Keep it under 500 characters');
  const comment = crypto.randomUUID(), now = new Date().toISOString();
  const saved = await env.DB.prepare(
    `INSERT INTO post_comments (id, post_id, user_id, text, created_at) SELECT ?1, ?2, ?3, ?4, ?5 WHERE (SELECT COUNT(*) FROM post_comments WHERE user_id = ?3 AND created_at > ?6) < 30`
  ).bind(comment, id, userId, words, now, ago(10 * 60_000)).run();
  if (!saved.meta.changes) return tooMany('Slow down a little. Try again in a few minutes.');
  const me = (await env.DB.prepare(`SELECT ${FACE} FROM users u WHERE u.id = ?`).bind(userId).first<FaceRow>())!;
  if (post.user_id !== userId) ctx.waitUntil(pushTo(env, [post.user_id], `${me.name} commented on your post`, words, { path: `/post/${id}` }));
  return json({ id: comment, at: now, text: words, mine: true, from: await person(me, origin, env) }, { status: 201 });
}
async function reactToPost(request: Request, id: string, userId: string, origin: string, env: Env): Promise<Response> {
  const { emoji } = await request.json() as { emoji?: string | null };
  if (emoji && !EMOJI.test(emoji)) return badRequest('That is not an emoji');
  const post = await seePost(id, userId, env);
  if (!post) return notFound();
  await (emoji ? env.DB.prepare('INSERT INTO post_reactions (post_id, user_id, emoji) VALUES (?, ?, ?) ON CONFLICT(post_id, user_id) DO UPDATE SET emoji = excluded.emoji').bind(id, userId, emoji)
    : env.DB.prepare('DELETE FROM post_reactions WHERE post_id = ? AND user_id = ?').bind(id, userId)).run();
  return json({ tally: (await mapPosts([post], userId, origin, env))[0].tally });
}

// ─── Finding people and circles ───────────────────────────────────────────────

type CircleRow = { id: string; name: string; about: string | null; type: string; cover_media_id: string | null; gradient_index: number; people: number; state: string };
// `state`: in, asked (also after a quiet no) or out.
const LISTED = `SELECT c.id, c.name, c.about, c.type, c.cover_media_id, c.gradient_index, (SELECT COUNT(*) FROM circle_members WHERE circle_id = c.id) AS people,
    CASE WHEN EXISTS (SELECT 1 FROM circle_members WHERE circle_id = c.id AND user_id = ?1) THEN 'in'
      WHEN EXISTS (SELECT 1 FROM circle_requests WHERE circle_id = c.id AND user_id = ?1) THEN 'asked' ELSE 'out' END AS state
  FROM circles c WHERE c.listed = 1 AND ${apart('c.created_by_user_id')}`;
const like = (q: string) => q.replace(/[\\%_]/g, '\\$&');

async function discover(query: string, userId: string, origin: string, env: Env): Promise<Response> {
  const q = query.trim().toLowerCase().slice(0, 40), name = q.replace(/^@/, '');
  const circles = q ? env.DB.prepare(`${LISTED} AND (lower(c.name) LIKE ?2 ESCAPE '\\' OR lower(c.about) LIKE ?2 ESCAPE '\\') ORDER BY people DESC, c.id LIMIT 20`).bind(userId, `%${like(q)}%`)
    : env.DB.prepare(`${LISTED} ORDER BY (state = 'in'), people DESC, c.id LIMIT 20`).bind(userId);
  // With nothing typed, only people who chose to post in the open are suggested. Searching finds names too, unless someone turned that off.
  const people = name.length >= 2 ? env.DB.prepare(
    `SELECT ${FACE} FROM users u WHERE u.password_hash IS NOT NULL AND u.id != ?1 AND ${apart('u.id')}
       AND (u.username = ?2 OR (u.findable = 1 AND (u.username LIKE ?3 ESCAPE '\\' OR lower(u.name) LIKE ?4 ESCAPE '\\' OR lower(u.name) LIKE ?5 ESCAPE '\\')))
     ORDER BY (u.username = ?2) DESC, length(u.username) LIMIT 20`
  ).bind(userId, `@${name}`, `@${like(name)}%`, `${like(name)}%`, `% ${like(name)}%`)
    : env.DB.prepare(
      `SELECT ${FACE} FROM users u JOIN (SELECT user_id, MAX(created_at) AS latest FROM posts p WHERE p.hidden = 0 AND ${THERE} GROUP BY user_id) x ON x.user_id = u.id
       WHERE u.id != ?1 AND u.findable = 1 AND u.password_hash IS NOT NULL AND ${apart('u.id')} ORDER BY x.latest DESC LIMIT 12`).bind(userId);
  const [found, faces] = await Promise.all([circles.all<CircleRow>(), q && name.length < 2 ? { results: [] as FaceRow[] } : people.all<FaceRow>()]);
  return json({
    circles: await Promise.all(found.results.map(async (c) => ({
      id: c.id, name: c.name, about: c.about ?? undefined, people: c.people, state: c.state, gradientIndex: c.gradient_index, coverUri: c.cover_media_id ? await mediaUrl(c.cover_media_id, origin, env) : undefined,
    }))),
    people: await Promise.all(faces.results.map((p) => person(p, origin, env))),
  });
}

async function personPage(request: Request, name: string, before: string, userId: string, origin: string, env: Env): Promise<Response> {
  const them = await byUsername(name, userId, env);
  if (!them) return notFound();
  const { results: together } = await env.DB.prepare(
    // Never a circle where either of them goes by another name.
    `SELECT c.name FROM circles c WHERE c.direct IS NULL AND EXISTS (SELECT 1 FROM circle_members WHERE circle_id = c.id AND user_id = ?1) AND EXISTS (SELECT 1 FROM circle_members WHERE circle_id = c.id AND user_id = ?2)
       AND NOT EXISTS (SELECT 1 FROM circle_identities WHERE circle_id = c.id AND user_id = ?2) ORDER BY c.name LIMIT 5`
  ).bind(userId, them.id).all<{ name: string }>();
  return json({
    person: { ...(await person(them, origin, env)), bio: them.bio ?? undefined, song: them.song ? JSON.parse(them.song) : undefined, stars: starsOf(them, clock(request)) }, mine: them.id === userId,
    together: them.id === userId ? [] : together.map((c) => c.name), posts: await listPosts(userId, before, origin, env, them.id),
  });
}

// ─── Asking to join ───────────────────────────────────────────────────────────

const ENTER = 'INSERT OR IGNORE INTO circle_members (circle_id, user_id, last_read_seq) SELECT ?, ?, COALESCE(MAX(seq), 0) FROM messages';

async function ask(circleId: string, userId: string, env: Env, ctx: ExecutionContext): Promise<Response> {
  const circle = await env.DB.prepare(`SELECT x.*, c.created_by_user_id AS owner FROM (${LISTED}) x JOIN circles c ON c.id = x.id WHERE x.id = ?2`).bind(userId, circleId).first<CircleRow & { owner: string }>();
  if (!circle) return notFound();
  if (circle.state !== 'out') return json({ state: circle.state });
  // Already invited: asking is a yes.
  if (await env.DB.prepare('DELETE FROM circle_invites WHERE circle_id = ? AND user_id = ? RETURNING 1').bind(circleId, userId).first()) {
    await env.DB.prepare(ENTER).bind(circleId, userId).run();
    return json({ state: 'in' });
  }
  const saved = await env.DB.prepare(
    `INSERT OR IGNORE INTO circle_requests (circle_id, user_id, created_at) SELECT ?1, ?2, ?3 WHERE (SELECT COUNT(*) FROM circle_requests WHERE user_id = ?2 AND created_at > ?4) < 20`
  ).bind(circleId, userId, new Date().toISOString(), ago(DAY)).run();
  if (!saved.meta.changes) return tooMany('You have asked to join a lot of circles today. Try again tomorrow.');
  const me = await env.DB.prepare('SELECT name FROM users WHERE id = ?').bind(userId).first<{ name: string }>();
  const { results: mods } = await env.DB.prepare("SELECT user_id FROM circle_members WHERE circle_id = ? AND role = 'moderator'").bind(circleId).all<{ user_id: string }>();
  ctx.waitUntil(pushTo(env, [...new Set([circle.owner, ...mods.map((m) => m.user_id)])], circle.name, `${me?.name} is asking to join`, { path: '/happening' }));
  return json({ state: 'asked' });
}
async function cancelAsk(circleId: string, userId: string, env: Env): Promise<Response> {
  // After a quiet no this changes nothing, so asking again and again gets nowhere.
  await env.DB.prepare("DELETE FROM circle_requests WHERE circle_id = ? AND user_id = ? AND status = 'waiting'").bind(circleId, userId).run();
  return json({ ok: true });
}
async function listAsks(userId: string, origin: string, env: Env): Promise<Response> {
  const { results } = await env.DB.prepare(
    `SELECT r.circle_id, c.name AS circle, r.created_at, u.bio, ${FACE} FROM circle_requests r JOIN circles c ON c.id = r.circle_id JOIN users u ON u.id = r.user_id
     WHERE ${runsCircle('c.id', '?1')} AND r.status = 'waiting' AND u.password_hash IS NOT NULL AND NOT EXISTS (SELECT 1 FROM circle_members WHERE circle_id = r.circle_id AND user_id = r.user_id) AND ${apart('r.user_id')} ORDER BY r.created_at LIMIT 100`
  ).bind(userId).all<FaceRow & { circle_id: string; circle: string; created_at: string; bio: string | null }>();
  return json(await Promise.all(results.map(async (r) => ({ circleId: r.circle_id, circleName: r.circle, at: r.created_at, from: { ...(await person(r, origin, env)), bio: r.bio ?? undefined } }))));
}
async function answerAsk(circleId: string, name: string, yes: boolean, userId: string, env: Env, ctx: ExecutionContext): Promise<Response> {
  const row = await env.DB.prepare(
    `SELECT r.user_id, c.name FROM circle_requests r JOIN circles c ON c.id = r.circle_id JOIN users u ON u.id = r.user_id WHERE r.circle_id = ?1 AND u.username = ?2 AND ${runsCircle('c.id', '?3')} AND r.status = 'waiting'`
  ).bind(circleId, `@${name.replace(/^@/, '')}`, userId).first<{ user_id: string; name: string }>();
  if (!row) return notFound();
  if (yes) {
    await env.DB.batch([env.DB.prepare(ENTER).bind(circleId, row.user_id), env.DB.prepare('DELETE FROM circle_requests WHERE circle_id = ? AND user_id = ?').bind(circleId, row.user_id)]);
    ctx.waitUntil(pushTo(env, [row.user_id], row.name, 'You’re in. Say hello!', { circleId }));
  } else await env.DB.prepare("UPDATE circle_requests SET status = 'declined' WHERE circle_id = ? AND user_id = ?").bind(circleId, row.user_id).run();
  return json({ ok: true });
}
async function listing(request: Request, circleId: string, userId: string, env: Env): Promise<Response> {
  const body = await request.json() as { listed?: boolean; about?: string };
  const about = typeof body.about === 'string' ? body.about.trim().slice(0, 140) : null;
  if (body.listed === true) {
    const now = await env.DB.prepare('SELECT cover_media_id, listed FROM circles WHERE id = ? AND created_by_user_id = ?').bind(circleId, userId).first<{ cover_media_id: string | null; listed: number }>();
    const no = now && !now.listed && now.cover_media_id ? await refuses(now.cover_media_id, userId, env, true) : null;
    if (no) return json({ message: `${no} Change the circle’s cover first.` }, { status: 422 });
  }
  const saved = await env.DB.prepare('UPDATE circles SET listed = ?, about = ? WHERE id = ? AND created_by_user_id = ?').bind(body.listed === true ? 1 : 0, about || null, circleId, userId).run();
  return saved.meta.changes ? json({ ok: true }) : notFound();
}

// ─── Blocking and reporting in the open ───────────────────────────────────────

async function blockPerson(name: string, userId: string, env: Env): Promise<Response> {
  const them = await byUsername(name, userId, env);
  if (!them || them.id === userId) return notFound();
  await env.DB.batch([
    env.DB.prepare('INSERT OR IGNORE INTO blocks (blocker_id, blocked_id) VALUES (?, ?)').bind(userId, them.id),
    env.DB.prepare('DELETE FROM circle_invites WHERE user_id = ? AND invited_by = ?').bind(userId, them.id),
    env.DB.prepare('DELETE FROM circle_requests WHERE user_id = ?1 AND circle_id IN (SELECT id FROM circles WHERE created_by_user_id = ?2)').bind(them.id, userId),
  ]);
  return json({ ok: true });
}
async function reportOpen(request: Request, userId: string, env: Env): Promise<Response> {
  const body = await request.json() as { kind?: string; id?: string; reason?: string };
  const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 300) : '';
  if (!reason) return badRequest('Choose a reason');
  if (!body.id) return notFound();
  let about: string, copy: string | null = null, what: string | null = body.id;
  if (body.kind === 'person') {
    const them = await byUsername(body.id, userId, env);
    if (!them) return notFound();
    about = them.id; what = null; copy = [them.name, them.username, them.bio].filter(Boolean).join(', ');
  } else if (body.kind === 'post' || body.kind === 'comment') {
    const row = body.kind === 'post' ? await seePost(body.id, userId, env)
      : await env.DB.prepare('SELECT user_id, text, NULL AS media_id FROM post_comments WHERE id = ?').bind(body.id).first<{ user_id: string; text: string; media_id: null }>();
    if (!row) return notFound();
    about = row.user_id; copy = row.text || '[photo]';
  } else return notFound();
  if (about === userId) return notFound();
  await env.DB.prepare(`INSERT OR IGNORE INTO reports (id, reporter_id, reported_id, circle_id, message_id, reason, message_text, kind) VALUES (?, ?, ?, '', ?, ?, ?, ?)`)
    .bind(crypto.randomUUID(), userId, about, what, reason, copy, body.kind).run();
  if (what) await env.DB.prepare(
    `UPDATE ${body.kind === 'post' ? 'posts' : 'post_comments'} SET hidden = 1 WHERE id = ?1 AND checked = 0 AND (SELECT COUNT(DISTINCT reporter_id) FROM reports WHERE message_id = ?1 AND kind = ?2 AND status = 'open') >= ${HIDE_AFTER}`
  ).bind(what, body.kind).run();
  return json({ ok: true }, { status: 201 });
}

// ─── Answering reports ────────────────────────────────────────────────────────

const isAdmin = async (userId: string, env: Env) => Boolean(await env.DB.prepare('SELECT 1 FROM users WHERE id = ? AND is_admin = 1').bind(userId).first());

async function openReports(origin: string, env: Env): Promise<Response> {
  const { results } = await env.DB.prepare(
    `SELECT r.id, r.kind, r.reason, r.message_text, r.message_id, r.created_at, u.name, u.username, p.media_id, COALESCE(p.sensitive, 0) AS sensitive, COALESCE(p.hidden, k.hidden, 0) AS hidden,
       (SELECT COUNT(*) FROM reports x WHERE x.status = 'open' AND x.reported_id = r.reported_id) AS against, (r.kind = 'post' AND p.id IS NOT NULL) OR (r.kind = 'comment' AND k.id IS NOT NULL) AS there
     FROM reports r JOIN users u ON u.id = r.reported_id LEFT JOIN posts p ON r.kind = 'post' AND p.id = r.message_id LEFT JOIN post_comments k ON r.kind = 'comment' AND k.id = r.message_id
     WHERE r.status = 'open' ORDER BY r.created_at LIMIT 100`
  ).all<{ id: string; kind: string; reason: string; message_text: string | null; message_id: string | null; created_at: string; name: string; username: string; media_id: string | null; sensitive: number; hidden: number; against: number; there: number }>();
  return json(await Promise.all(results.map(async (r) => ({
    id: r.id, kind: r.kind, reason: r.reason, text: r.message_text ?? undefined, at: isoTime(r.created_at), against: r.against, hidden: Boolean(r.hidden), canRemove: Boolean(r.there), canBlur: Boolean(r.kind === 'post' && r.media_id && !r.sensitive),
    // What happens inside a circle is reported under the name used there, so it is not matched to an account here.
    name: r.kind === 'message' ? 'someone in a private chat or circle' : `${r.name} (${r.username})`, photoUri: r.media_id ? await mediaUrl(r.media_id, origin, env) : undefined,
  }))));
}
async function closeReport(request: Request, id: string, env: Env, ctx: ExecutionContext): Promise<Response> {
  const { remove, blur } = await request.json() as { remove?: boolean; blur?: boolean };
  const report = await env.DB.prepare("SELECT kind, message_id FROM reports WHERE id = ? AND status = 'open'").bind(id).first<{ kind: string; message_id: string | null }>();
  if (!report) return notFound();
  const open = report.message_id && (report.kind === 'post' || report.kind === 'comment');
  if (open && remove) {
    if (report.kind === 'post') await removePost(report.message_id!, env);
    else await env.DB.prepare('DELETE FROM post_comments WHERE id = ?').bind(report.message_id).run();
  } else if (open) await env.DB.prepare(`UPDATE ${report.kind === 'post' ? 'posts' : 'post_comments'} SET hidden = 0, checked = 1 WHERE id = ?`).bind(report.message_id).run();
  if (open && !remove && report.kind === 'post') {
    if (blur) await env.DB.prepare('UPDATE posts SET sensitive = 1 WHERE id = ?').bind(report.message_id).run();
    // A held photo starts its life now, not when it was sent in.
    const up = await env.DB.prepare("UPDATE posts SET held = 0, created_at = ?2, expires_at = CASE WHEN ghost_hours IS NULL THEN NULL ELSE strftime('%Y-%m-%dT%H:%M:%fZ', ?2, '+' || ghost_hours || ' hours') END WHERE id = ?1 AND held = 1 RETURNING user_id").bind(report.message_id, new Date().toISOString()).first<{ user_id: string }>();
    if (up) ctx.waitUntil(pushTo(env, [up.user_id], 'Your photo is up', 'We had a look, and everyone can see it now.', { path: `/post/${report.message_id}` }));
  }
  // One answer settles every report about the same thing.
  await env.DB.prepare('UPDATE reports SET status = ?1 WHERE id = ?2 OR (?3 IS NOT NULL AND message_id = ?3 AND kind = ?4)').bind(open && remove ? 'removed' : 'kept', id, open ? report.message_id : null, report.kind).run();
  return json({ ok: true });
}

export async function publicRoutes(request: Request, path: string, url: URL, userId: string, env: Env, ctx: ExecutionContext): Promise<Response | null> {
  const { method } = request, { origin } = url, before = url.searchParams.get('before') || '~';
  if (method === 'GET') {
    if (path === '/public') return json(await listPosts(userId, before, origin, env));
    if (path === '/discover') return discover(url.searchParams.get('q') ?? '', userId, origin, env);
    if (path === '/asks') return listAsks(userId, origin, env);
    if (path === '/admin/reports') return await isAdmin(userId, env) ? openReports(origin, env) : notFound();
  }
  if (method === 'POST' && path === '/public') return addPost(request, userId, origin, env, ctx);
  if (method === 'POST' && path === '/public/report') return reportOpen(request, userId, env);
  const report = path.match(/^\/admin\/reports\/([^/]+)$/);
  if (method === 'POST' && report) return await isAdmin(userId, env) ? closeReport(request, report[1], env, ctx) : notFound();
  const post = path.match(/^\/posts\/([^/]+)(?:\/(comments|reaction|repost))?$/);
  if (post) {
    if (method === 'POST' && post[2] === 'repost') return repost(request, post[1], userId, origin, env, ctx);
    if (method === 'DELETE' && post[2] === 'repost') return undoRepost(post[1], userId, env);
    if (method === 'GET' && !post[2]) return onePost(post[1], userId, origin, env);
    if (method === 'POST' && post[2] === 'comments') return addComment(request, post[1], userId, origin, env, ctx);
    if (method === 'POST' && post[2] === 'reaction') return reactToPost(request, post[1], userId, origin, env);
    if (method === 'DELETE' && !post[2]) {
      if (!await env.DB.prepare('SELECT 1 FROM posts WHERE id = ? AND user_id = ?').bind(post[1], userId).first()) return notFound();
      await removePost(post[1], env);
      return json({ ok: true });
    }
  }
  const comment = path.match(/^\/comments\/([^/]+)$/);
  if (method === 'DELETE' && comment) { // yours, or anyone's on your post
    const gone = await env.DB.prepare('DELETE FROM post_comments WHERE id = ?1 AND (user_id = ?2 OR post_id IN (SELECT id FROM posts WHERE user_id = ?2)) RETURNING 1').bind(comment[1], userId).first();
    return gone ? json({ ok: true }) : notFound();
  }
  const who = path.match(/^\/people\/(@?[\w]+)(?:\/(block))?$/);
  if (who && method === 'GET' && !who[2]) return personPage(request, who[1], before, userId, origin, env);
  if (who && method === 'POST' && who[2]) return blockPerson(who[1], userId, env);
  const circle = path.match(/^\/circles\/([^/]+)\/(ask|listing)$/);
  if (circle && circle[2] === 'ask' && method === 'POST') return ask(circle[1], userId, env, ctx);
  if (circle && circle[2] === 'ask' && method === 'DELETE') return cancelAsk(circle[1], userId, env);
  if (circle && circle[2] === 'listing' && method === 'POST') return listing(request, circle[1], userId, env);
  const answer = path.match(/^\/asks\/([^/]+)\/(@?[\w]+)\/(accept|decline)$/);
  if (method === 'POST' && answer) return answerAsk(answer[1], answer[2], answer[3] === 'accept', userId, env, ctx);
  return null;
}
