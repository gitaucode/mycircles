// Everything on Home, plus Music and Watch. All of it comes from the circles you are in, and nowhere else.
import { wipe } from './files';
import type { Env } from './index';
import { clock, starsOf } from './stars';
import { listPosts } from './public';
import { HAS_LINK, isMusic, linkIn, LinkInfo, lookUp, savedLinks } from './links';
import { phaseOf, PLAN_WITH_COUNTS, readTimes, MomentPlan } from './moments';
import {
  badRequest, identity, isCircleMember, isoTime, json, mediaUrl, notFound, notifyCircleMembers, PERSON, postNotice, Reaction, reactionsFor,
} from './shared';

const DAY = 24 * 3600_000;
const FACE = `${PERSON.name} AS name, ${PERSON.initials} AS initials, ${PERSON.gradient} AS gradient, ${PERSON.avatar} AS avatar_id, ${PERSON.photo} AS photo_id`;
type FaceRow = { user_id: string; name: string; initials: string; gradient: number; avatar_id: string | null; photo_id: string | null };

async function person(row: FaceRow, origin: string, env: Env) {
  return {
    id: row.user_id, name: row.name,
    face: { initials: row.initials, gradientIndex: row.gradient, avatarId: row.avatar_id ?? undefined, photoUri: row.photo_id ? await mediaUrl(row.photo_id, origin, env) : undefined },
  };
}
// Your circles. Private chats are kept like circles too, and must never turn up here.
const MINE = '(SELECT cm.circle_id FROM circle_members cm JOIN circles mc ON mc.id = cm.circle_id AND mc.direct IS NULL WHERE cm.user_id = ?1)';
const unblocked = (who: string) => `NOT EXISTS (SELECT 1 FROM blocks b WHERE b.blocker_id = ?1 AND b.blocked_id = ${who})`;

// ─── Stories ──────────────────────────────────────────────────────────────────

type StoryRow = FaceRow & {
  id: string; circle_id: string; circle_name: string; kind: 'photo' | 'text' | 'free'; media_id: string | null; text: string | null; tone: number;
  date_label: string | null; time_label: string | null; starts_at: string | null; opens_at: string | null; reveals_at: string | null; needed: number | null;
  created_at: string; plan_id: string | null; seen: number; song: string | null;
};
// Live stories this person may see: shared with a circle they are in, by someone still in it whom they have not blocked.
const STORIES = `SELECT s.*, sc.circle_id, sc.plan_id, c.name AS circle_name, ${FACE},
    EXISTS (SELECT 1 FROM story_views v WHERE v.story_id = s.id AND v.user_id = ?1) AS seen
  FROM stories s JOIN story_circles sc ON sc.story_id = s.id JOIN circles c ON c.id = sc.circle_id
  JOIN circle_members me ON me.circle_id = sc.circle_id AND me.user_id = ?1
  JOIN circle_members them ON them.circle_id = sc.circle_id AND them.user_id = s.user_id
  JOIN users u ON u.id = s.user_id ${identity('s.user_id', 'sc.circle_id')}
  WHERE s.expires_at > ?2 AND ${unblocked('s.user_id')}`;

const visibleStory = (id: string, circleId: string, userId: string, env: Env) =>
  env.DB.prepare(`${STORIES} AND s.id = ?3 AND sc.circle_id = ?4`).bind(userId, new Date().toISOString(), id, circleId).first<StoryRow>();

// Who is in on each "I'm free", starting with the person who said it.
async function joinersOf(rows: StoryRow[], userId: string, origin: string, env: Env) {
  const map = new Map<string, Awaited<ReturnType<typeof person>>[]>();
  if (!rows.length) return map;
  const { results } = await env.DB.prepare(
    `SELECT j.story_id, j.circle_id, j.user_id, ${FACE} FROM story_joins j JOIN users u ON u.id = j.user_id
     JOIN circle_members cm ON cm.circle_id = j.circle_id AND cm.user_id = j.user_id ${identity('j.user_id', 'j.circle_id')}
     WHERE j.story_id IN (SELECT value FROM json_each(?2)) AND ${unblocked('j.user_id')} ORDER BY j.rowid`
  ).bind(userId, JSON.stringify(rows.map((r) => r.id))).all<FaceRow & { story_id: string; circle_id: string }>();
  for (const row of rows) map.set(`${row.id}|${row.circle_id}`, [await person(row, origin, env)]);
  for (const row of results) map.get(`${row.story_id}|${row.circle_id}`)?.push(await person(row, origin, env));
  return map;
}

async function mapStory(row: StoryRow, joined: Awaited<ReturnType<typeof person>>[] | undefined, userId: string, origin: string, env: Env) {
  return {
    id: row.id, circleId: row.circle_id, circleName: row.circle_name, kind: row.kind, text: row.text ?? undefined, tone: row.tone,
    photoUri: row.media_id ? await mediaUrl(row.media_id, origin, env) : undefined,
    song: row.song ? JSON.parse(row.song) as LinkInfo : undefined,
    from: await person(row, origin, env), mine: row.user_id === userId, seen: Boolean(row.seen) || row.user_id === userId, at: row.created_at,
    free: row.kind === 'free' ? {
      startsAt: row.starts_at, needed: row.needed ?? 2,
      joined: joined ?? [], planId: row.plan_id ?? undefined, going: Boolean(joined?.some((p) => p.id === userId)),
    } : undefined,
  };
}

async function addStory(request: Request, userId: string, env: Env, ctx: ExecutionContext): Promise<Response> {
  const body = await request.json() as {
    kind?: string; mediaId?: string; text?: string; song?: string; tone?: number; circleIds?: string[]; needed?: number;
    date?: string; time?: string; startsAt?: string; opensAt?: string; revealsAt?: string;
  };
  const circles = Array.isArray(body.circleIds) ? [...new Set(body.circleIds.filter((id) => typeof id === 'string'))] : [];
  if (!circles.length) return badRequest('Choose a circle to share it with');
  if (circles.length > 50) return badRequest('That is too many circles at once');
  const mine = await env.DB.prepare(`SELECT COUNT(*) AS n FROM json_each(?2) WHERE value IN ${MINE}`)
    .bind(userId, JSON.stringify(circles)).first<{ n: number }>();
  if (mine?.n !== circles.length) return notFound();
  const live = await env.DB.prepare('SELECT COUNT(*) AS n FROM stories WHERE user_id = ? AND expires_at > ?').bind(userId, new Date().toISOString()).first<{ n: number }>();
  if ((live?.n ?? 0) >= 60) return json({ message: 'That is a lot for one day. Delete one first.' }, { status: 409 });

  const text = typeof body.text === 'string' ? body.text.trim() : '';
  if (text.length > 240) return badRequest('Keep it under 240 characters');
  const now = Date.now();
  let expires = now + DAY;
  let times: ReturnType<typeof readTimes> = null;
  if (body.kind === 'photo') {
    // Its own upload, used nowhere else, because the photo is deleted with the story.
    const owned = await env.DB.prepare(
      `SELECT 1 FROM media WHERE id = ?1 AND owner_user_id = ?2 AND circle_id IS NULL AND content_type LIKE 'image/%'
         AND NOT EXISTS (SELECT 1 FROM stories WHERE media_id = ?1) AND NOT EXISTS (SELECT 1 FROM users WHERE photo_media_id = ?1)
         AND NOT EXISTS (SELECT 1 FROM circle_identities WHERE photo_media_id = ?1)`
    ).bind(body.mediaId ?? '', userId).first();
    if (!owned) return badRequest('Upload the photo first');
  } else if (body.kind === 'text') {
    if (!text && !body.song) return badRequest('Write something first');
  } else if (body.kind === 'free') {
    times = readTimes(body);
    if (!times || Date.parse(times.starts) > now + 8 * DAY) return badRequest('Choose a time in the next few days');
    expires = Date.parse(times.reveals);
  } else return badRequest('Unknown kind of story');

  let song: LinkInfo | null = null;
  if (typeof body.song === 'string' && body.kind !== 'free') {
    const info = await lookUp(body.song, userId, env);
    if (info === 'busy') return json({ message: 'Too many songs at once. Wait a minute, then try again.' }, { status: 429 });
    if (!info || info.service !== 'apple' || !info.isSong) return badRequest('Could not find that song. Try another one.');
    song = info;
  }
  const id = crypto.randomUUID();
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO stories (id, user_id, kind, media_id, text, tone, date_label, time_label, starts_at, opens_at, reveals_at, needed, created_at, expires_at, song)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(id, userId, body.kind, body.kind === 'photo' ? body.mediaId! : null, text || null, Math.abs(Math.floor(Number(body.tone) || 0)) % 8,
      times ? String(body.date ?? '').trim().slice(0, 40) : null, times ? String(body.time ?? '').trim().slice(0, 20) : null,
      times?.starts ?? null, times?.opens ?? null, times?.reveals ?? null, times ? Math.max(2, Math.min(20, Math.floor(Number(body.needed) || 2))) : null,
      new Date(now).toISOString(), new Date(expires).toISOString(), song ? JSON.stringify(song) : null),
    ...circles.map((circle) => env.DB.prepare('INSERT INTO story_circles (story_id, circle_id) VALUES (?, ?)').bind(id, circle)),
  ]);
  if (times) {
    ctx.waitUntil(Promise.all(circles.map(async (circle) => {
      const who = await env.DB.prepare(`SELECT ${PERSON.name} AS name, c.name AS circle FROM circles c JOIN users u ON u.id = ?1 ${identity('u.id', 'c.id')} WHERE c.id = ?2`)
        .bind(userId, circle).first<{ name: string; circle: string }>();
      await notifyCircleMembers(env, circle, userId, who?.circle ?? 'Palday', `${who?.name} is free${text ? `: ${text}` : ''}. Are you?`);
    })).then(() => {}));
  }
  return json({ id }, { status: 201 });
}

async function circleStories(circleId: string, userId: string, origin: string, env: Env): Promise<Response> {
  if (!await isCircleMember(circleId, userId, env)) return notFound();
  const { results } = await env.DB.prepare(`${STORIES} AND sc.circle_id = ?3 ORDER BY s.created_at`).bind(userId, new Date().toISOString(), circleId).all<StoryRow>();
  const joined = await joinersOf(results.filter((r) => r.kind === 'free'), userId, origin, env);
  // Only you find out who saw yours.
  const { results: views } = await env.DB.prepare(
    `SELECT v.story_id, ${PERSON.name} AS name FROM story_views v JOIN stories s ON s.id = v.story_id AND s.user_id = ?1
     JOIN users u ON u.id = v.user_id ${identity('v.user_id', '?2')} WHERE v.circle_id = ?2 AND v.user_id != ?1`
  ).bind(userId, circleId).all<{ story_id: string; name: string }>();
  return json(await Promise.all(results.map(async (row) => ({
    ...await mapStory(row, joined.get(`${row.id}|${row.circle_id}`), userId, origin, env),
    seenBy: row.user_id === userId ? views.filter((v) => v.story_id === row.id).map((v) => v.name) : undefined,
  }))));
}

async function deleteStory(id: string, userId: string, env: Env): Promise<Response> {
  const story = await env.DB.prepare('SELECT media_id FROM stories WHERE id = ? AND user_id = ?').bind(id, userId).first<{ media_id: string | null }>();
  if (!story) return notFound();
  await env.DB.prepare('DELETE FROM stories WHERE id = ?').bind(id).run();
  if (story.media_id) {
    const file = await env.DB.prepare('DELETE FROM media WHERE id = ? RETURNING r2_key').bind(story.media_id).first<{ r2_key: string }>();
    if (file) await wipe(file.r2_key, env);
  }
  return json({ ok: true });
}

// Runs with the cron. A story that is over is really gone, photo and all.
export async function clearStories(env: Env): Promise<void> {
  const { results } = await env.DB.prepare('SELECT s.id, m.id AS media, m.r2_key FROM stories s LEFT JOIN media m ON m.id = s.media_id WHERE s.expires_at <= ? LIMIT 200')
    .bind(new Date().toISOString()).all<{ id: string; media: string | null; r2_key: string | null }>();
  if (!results.length) return;
  const files = results.filter((r) => r.media && r.r2_key);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM stories WHERE id IN (SELECT value FROM json_each(?))').bind(JSON.stringify(results.map((r) => r.id))),
    env.DB.prepare('DELETE FROM media WHERE id IN (SELECT value FROM json_each(?))').bind(JSON.stringify(files.map((r) => r.media))),
  ]);
  if (files.length) await wipe(files.map((r) => r.r2_key!), env);
}

// "Me too". Once enough people are in, it becomes a real plan with its own camera and soundtrack.
async function joinFree(request: Request, id: string, userId: string, env: Env, ctx: ExecutionContext): Promise<Response> {
  const { circleId, going } = await request.json() as { circleId?: string; going?: boolean };
  const story = circleId ? await visibleStory(id, circleId, userId, env) : null;
  if (!story || !circleId || story.kind !== 'free') return notFound();
  if (story.user_id === userId) return badRequest('You are already in, this one is yours');

  if (!going) {
    await env.DB.batch([
      env.DB.prepare('DELETE FROM story_joins WHERE story_id = ? AND circle_id = ? AND user_id = ?').bind(id, circleId, userId),
      env.DB.prepare('DELETE FROM plan_members WHERE plan_id = ? AND user_id = ?').bind(story.plan_id ?? '', userId),
      env.DB.prepare("UPDATE plan_rsvps SET status = 'out' WHERE plan_id = ? AND user_id = ?").bind(story.plan_id ?? '', userId),
    ]);
    return json({ ok: true, planId: story.plan_id ?? undefined });
  }
  await env.DB.prepare('INSERT OR IGNORE INTO story_joins (story_id, circle_id, user_id) VALUES (?, ?, ?)').bind(id, circleId, userId).run();
  const title = story.text?.slice(0, 80) || 'Hanging out';
  let planId = story.plan_id;
  if (!planId) {
    const joined = await env.DB.prepare(
      'SELECT COUNT(*) AS n FROM story_joins j JOIN circle_members cm ON cm.circle_id = j.circle_id AND cm.user_id = j.user_id WHERE j.story_id = ? AND j.circle_id = ?'
    ).bind(id, circleId).first<{ n: number }>();
    if ((joined?.n ?? 0) + 1 < (story.needed ?? 2)) return json({ ok: true });
    const fresh = crypto.randomUUID();
    await env.DB.prepare(
      `INSERT INTO plans (id, circle_id, title, date_label, time_label, location, tag, created_by, starts_at, opens_at, reveals_at, needed)
       VALUES (?, ?, ?, ?, ?, '', '', ?, ?, ?, ?, ?)`
    ).bind(fresh, circleId, title, story.date_label ?? '', story.time_label ?? '', story.user_id, story.starts_at, story.opens_at, story.reveals_at, story.needed ?? 2).run();
    // Two people can tap at the same moment. Only the first one's plan is kept.
    const claimed = await env.DB.prepare('UPDATE story_circles SET plan_id = ? WHERE story_id = ? AND circle_id = ? AND plan_id IS NULL').bind(fresh, id, circleId).run();
    if (claimed.meta.changes) {
      planId = fresh;
      ctx.waitUntil(Promise.all([
        postNotice(env, circleId, story.user_id, `It's on: ${title}`, fresh),
        notifyCircleMembers(env, circleId, userId, story.circle_name, `It's on: ${title}`),
      ]).then(() => {}));
    } else {
      await env.DB.prepare('DELETE FROM plans WHERE id = ?').bind(fresh).run();
      planId = (await env.DB.prepare('SELECT plan_id FROM story_circles WHERE story_id = ? AND circle_id = ?').bind(id, circleId).first<{ plan_id: string | null }>())?.plan_id ?? null;
    }
  }
  if (planId) {
    const who = `SELECT ?1, user_id FROM story_joins WHERE story_id = ?2 AND circle_id = ?3 UNION SELECT ?1, ?4`;
    await env.DB.batch([
      env.DB.prepare(`INSERT OR IGNORE INTO plan_members (plan_id, user_id) ${who}`).bind(planId, id, circleId, story.user_id),
      env.DB.prepare(`INSERT OR IGNORE INTO plan_rsvps (plan_id, user_id) ${who}`).bind(planId, id, circleId, story.user_id),
      env.DB.prepare("UPDATE plan_rsvps SET status = 'in' WHERE plan_id = ? AND user_id = ?").bind(planId, userId),
    ]);
  }
  return json({ ok: true, planId: planId ?? undefined });
}

// ─── Home ─────────────────────────────────────────────────────────────────────

const PAGE = 15;
const STAMP = (column: string) => `substr(replace(${column}, ' ', 'T'), 1, 19)`; // the two date styles, made to sort together

type FeedMessage = FaceRow & { id: string; circle_id: string; circle_name: string; type: string; text: string | null; media_id: string | null; memory_caption: string | null; post_id: string | null; shared_post: string | null; created_at: string; sort: string };

// `own` narrows it to what this person posted, for their own page.
async function feed(userId: string, before: string, origin: string, env: Env, own = false, only = '') {
  const now = new Date().toISOString();
  const [{ results: posts }, { results: moments }] = await Promise.all([
    env.DB.prepare(
      `SELECT * FROM (SELECT m.id, m.circle_id, c.name AS circle_name, m.type, m.text, m.media_id, m.memory_caption, m.post_id, m.shared_post, m.created_at, m.sender_id AS user_id, ${FACE},
         ${STAMP('m.created_at')} || '|' || m.id AS sort
       FROM messages m JOIN circles c ON c.id = m.circle_id JOIN users u ON u.id = m.sender_id ${identity('m.sender_id', 'm.circle_id')}
       WHERE m.circle_id IN ${MINE} AND m.deleted_at IS NULL AND ${own ? 'm.sender_id = ?1' : unblocked('m.sender_id')}
         ${only ? 'AND m.id = ?3' : ''} AND (m.post_id IS NULL ${only ? 'OR 1' : ''} OR NOT EXISTS (SELECT 1 FROM messages e WHERE e.post_id = m.post_id AND e.sender_id = m.sender_id AND e.seq < m.seq AND e.deleted_at IS NULL AND e.circle_id IN ${MINE}))
         AND (m.type = 'memory' OR (m.type = 'text' AND (m.post_id IS NOT NULL OR ${HAS_LINK}))))
       WHERE sort < ?2 ORDER BY sort DESC LIMIT ${PAGE + 1}`
    ).bind(...[userId, before, ...(only ? [only] : [])]).all<FeedMessage>(),
    env.DB.prepare(
      `SELECT * FROM (SELECT q.*, c.name AS circle_name, ${STAMP('q.reveals_at')} || '|' || q.id AS sort,
         (SELECT COUNT(*) FROM moment_photos mp WHERE mp.plan_id = q.id AND ${unblocked('mp.user_id')}) AS photos
       FROM (${PLAN_WITH_COUNTS} WHERE p.reveals_at <= ?3 AND p.circle_id IN ${MINE}) q JOIN circles c ON c.id = q.circle_id WHERE q.going >= q.needed)
       WHERE photos > 0 AND sort < ?2 ORDER BY sort DESC LIMIT ${PAGE + 1}`
    ).bind(userId, before, now).all<MomentPlan & { circle_name: string; photos: number; sort: string }>(),
  ]);
  if (own || only) moments.length = 0;
  const all = [...posts.map((row) => ({ sort: row.sort, post: row, moment: null })), ...moments.map((row) => ({ sort: row.sort, post: null, moment: row }))]
    .sort((a, b) => (a.sort < b.sort ? 1 : -1));
  const page = all.slice(0, PAGE);
  const links = await savedLinks(page.flatMap((x) => (x.post?.type === 'text' ? linkIn(x.post.text) ?? [] : [])), env);
  const ids = page.flatMap((x) => (x.post ? [x.post.id] : []));
  const reactions = await reactionsFor(ids, env);
  const { results: answers } = await env.DB.prepare(
    `SELECT m.reply_to AS id, COUNT(*) AS n FROM messages m WHERE m.circle_id IN ${MINE} AND m.reply_to IN (SELECT value FROM json_each(?2)) AND m.deleted_at IS NULL AND ${unblocked('m.sender_id')} GROUP BY m.reply_to`
  ).bind(userId, JSON.stringify(ids)).all<{ id: string; n: number }>();
  const items = (await Promise.all(page.map(async ({ post, moment }) => {
    if (moment) {
      const { results: best } = await env.DB.prepare(
        `SELECT mp.media_id FROM moment_photos mp LEFT JOIN moment_likes l ON l.photo_id = mp.id WHERE mp.plan_id = ?2 AND ${unblocked('mp.user_id')}
         GROUP BY mp.id ORDER BY COUNT(l.user_id) DESC, mp.created_at LIMIT 3`
      ).bind(userId, moment.id).all<{ media_id: string }>();
      return {
        kind: 'moment' as const, id: moment.id, circleId: moment.circle_id, circleName: moment.circle_name, at: moment.reveals_at!, title: moment.title,
        photoCount: moment.photos, covers: await Promise.all(best.map((b) => mediaUrl(b.media_id, origin, env))),
      };
    }
    const raw = post!.type === 'text' ? linkIn(post!.text) : null;
    if (post!.type === 'text' && !raw && !post!.post_id) return null; // looked like a link, was not one we play
    return {
      kind: raw ? 'link' as const : post!.type === 'text' ? 'text' as const : 'photo' as const, id: post!.id, circleId: post!.circle_id, circleName: post!.circle_name, at: isoTime(post!.created_at),
      from: await person(post!, origin, env), photoUri: post!.media_id ? await mediaUrl(post!.media_id, origin, env) : undefined,
      url: raw ?? undefined, link: raw ? links.get(raw) : undefined, sharedPost: post!.shared_post ?? undefined, text: (raw ? post!.text!.replace(raw, '').replace(/\s{2,}/g, ' ').trim() : post!.text ?? post!.memory_caption) || undefined,
      reactions: reactions.get(post!.id) ?? [] as Reaction[], replies: answers.find((x) => x.id === post!.id)?.n ?? 0,
    };
  }))).filter((item) => item !== null);
  return { items, next: all.length > PAGE ? page[page.length - 1].sort : null };
}

// A post in a circle, for its members. Its comments are the replies in the chat, under the names used there.
export async function oneCirclePost(id: string, userId: string, origin: string, env: Env): Promise<Response> {
  const [post] = (await feed(userId, '~', origin, env, false, id)).items;
  if (!post) return notFound();
  const { results } = await env.DB.prepare(
    `SELECT * FROM (SELECT m.id, m.type, m.text, m.memory_caption, m.created_at, m.seq, m.sender_id AS user_id, ${FACE} FROM messages m JOIN users u ON u.id = m.sender_id ${identity('m.sender_id', 'm.circle_id')}
       WHERE m.reply_to = ?2 AND m.circle_id = ?3 AND m.deleted_at IS NULL AND ${unblocked('m.sender_id')} ORDER BY m.seq DESC LIMIT 200) ORDER BY seq`
  ).bind(userId, id, post.circleId).all<FaceRow & { id: string; type: string; text: string | null; memory_caption: string | null; created_at: string }>();
  return json({
    post,
    comments: await Promise.all(results.map(async (m) => ({ id: m.id, at: isoTime(m.created_at), mine: m.user_id === userId, from: await person(m, origin, env),
      text: m.text ?? (m.type === 'voice' ? 'Sent a voice note in the chat' : m.memory_caption ?? 'Sent a photo in the chat') }))),
  });
}

async function home(userId: string, origin: string, env: Env): Promise<Response> {
  const now = new Date().toISOString();
  const [{ results: stories }, { results: plans }, first] = await Promise.all([
    env.DB.prepare(`${STORIES} ORDER BY s.created_at`).bind(userId, now).all<StoryRow>(),
    env.DB.prepare(
      `SELECT p.id, p.circle_id, c.name AS circle_name, p.title, p.date_label, p.time_label, p.location, (SELECT COUNT(*) FROM plan_members pm WHERE pm.plan_id = p.id) AS going
       FROM plans p JOIN circles c ON c.id = p.circle_id WHERE p.circle_id IN ${MINE} AND p.starts_at > ?2
         AND NOT EXISTS (SELECT 1 FROM plan_rsvps r WHERE r.plan_id = p.id AND r.user_id = ?1) AND (p.created_by IS NULL OR ${unblocked('p.created_by')})
         AND NOT EXISTS (SELECT 1 FROM story_circles sc JOIN stories s ON s.id = sc.story_id WHERE sc.plan_id = p.id AND s.expires_at > ?2)
       ORDER BY p.starts_at LIMIT 4`
    ).bind(userId, now).all<{ id: string; circle_id: string; circle_name: string; title: string; date_label: string; time_label: string; location: string; going: number }>(),
    feed(userId, '~', origin, env),
  ]);
  const rings = new Map<string, { circleId: string; count: number; unseen: number; latest: string; row: StoryRow }>();
  for (const row of stories) {
    const ring = rings.get(row.circle_id) ?? { circleId: row.circle_id, count: 0, unseen: 0, latest: '', row };
    ring.count++; ring.latest = row.created_at; ring.row = row;
    if (!row.seen && row.user_id !== userId) ring.unseen++;
    rings.set(row.circle_id, ring);
  }
  // Shared with two of your circles? You see it once.
  const free = stories.filter((row, i) => row.kind === 'free' && stories.findIndex((other) => other.id === row.id) === i);
  const joined = await joinersOf(free, userId, origin, env);
  return json({
    stories: await Promise.all([...rings.values()].sort((a, b) => Number(b.unseen > 0) - Number(a.unseen > 0) || (a.latest < b.latest ? 1 : -1))
      .map(async ({ row, ...ring }) => ({ ...ring, last: await person(row, origin, env) }))),
    free: await Promise.all(free.reverse().map((row) => mapStory(row, joined.get(`${row.id}|${row.circle_id}`), userId, origin, env))),
    plans: plans.map((p) => ({ id: p.id, circleId: p.circle_id, circleName: p.circle_name, title: p.title, when: [p.date_label, p.time_label].filter(Boolean).join(', '), location: p.location, going: p.going })),
    ...first,
  });
}

// ─── Music ────────────────────────────────────────────────────────────────────

type Track = LinkInfo & { pickedBy: string[]; at: string; votes: number; myVote: boolean };
const weekOf = (at: number) => { const d = new Date(at); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };

// A circle's playlist writes itself: every song shared in the chat, and every plan's soundtrack.
async function playlists(circleIds: string[], userId: string, env: Env): Promise<Map<string, Track[]>> {
  const ids = JSON.stringify(circleIds);
  const [{ results: said }, { results: picked }, { results: votes }] = await Promise.all([
    env.DB.prepare(
      `SELECT * FROM (SELECT m.circle_id, m.text, m.created_at, ${PERSON.name} AS name, ROW_NUMBER() OVER (PARTITION BY m.circle_id ORDER BY m.seq DESC) AS n
       FROM messages m JOIN users u ON u.id = m.sender_id ${identity('m.sender_id', 'm.circle_id')}
       WHERE m.circle_id IN (SELECT value FROM json_each(?2)) AND m.type = 'text' AND m.deleted_at IS NULL AND ${HAS_LINK} AND ${unblocked('m.sender_id')}) WHERE n <= 200`
    ).bind(userId, ids).all<{ circle_id: string; text: string; created_at: string; name: string }>(),
    env.DB.prepare(
      `SELECT p.circle_id, ps.data, ps.created_at, ${PERSON.name} AS name FROM plan_songs ps JOIN plans p ON p.id = ps.plan_id
       JOIN plan_members pm ON pm.plan_id = ps.plan_id AND pm.user_id = ps.user_id JOIN users u ON u.id = ps.user_id ${identity('ps.user_id', 'p.circle_id')}
       WHERE p.circle_id IN (SELECT value FROM json_each(?2)) AND ${unblocked('ps.user_id')}`
    ).bind(userId, ids).all<{ circle_id: string; data: string; created_at: string; name: string }>(),
    env.DB.prepare('SELECT v.circle_id, v.url, v.user_id FROM song_votes v JOIN circle_members cm ON cm.circle_id = v.circle_id AND cm.user_id = v.user_id WHERE v.week = ?1 AND v.circle_id IN (SELECT value FROM json_each(?2))')
      .bind(weekOf(Date.now()), ids).all<{ circle_id: string; url: string; user_id: string }>(),
  ]);
  const known = await savedLinks(said.flatMap((row) => linkIn(row.text) ?? []), env);
  const found = [
    ...said.flatMap((row) => { const info = known.get(linkIn(row.text) ?? ''); return info && isMusic(info) ? [{ circle: row.circle_id, info, by: row.name, at: isoTime(row.created_at) }] : []; }),
    ...picked.map((row) => ({ circle: row.circle_id, info: JSON.parse(row.data) as LinkInfo, by: row.name, at: isoTime(row.created_at) })),
  ].sort((a, b) => (a.at < b.at ? 1 : -1));
  const lists = new Map<string, Track[]>(circleIds.map((id) => [id, []]));
  for (const { circle, info, by, at } of found) {
    const list = lists.get(circle)!;
    const same = list.find((track) => track.url === info.url);
    if (same) { if (!same.pickedBy.includes(by)) same.pickedBy.push(by); continue; }
    const cast = votes.filter((v) => v.circle_id === circle && v.url === info.url);
    list.push({ ...info, pickedBy: [by], at, votes: cast.length, myVote: cast.some((v) => v.user_id === userId) });
  }
  return lists;
}
const leading = (list: Track[]) => list.reduce<Track | null>((best, track) => (track.votes > (best?.votes ?? 0) ? track : best), null) ?? undefined;

async function music(userId: string, env: Env): Promise<Response> {
  const { results } = await env.DB.prepare(`SELECT id FROM circles WHERE id IN ${MINE} LIMIT 100`).bind(userId).all<{ id: string }>();
  const lists = await playlists(results.map((r) => r.id), userId, env);
  return json([...lists].filter(([, list]) => list.length).sort((a, b) => (a[1][0].at < b[1][0].at ? 1 : -1))
    .map(([circleId, list]) => ({ circleId, count: list.length, thumbs: list.flatMap((t) => t.thumb ?? []).slice(0, 4), latest: list[0], top: leading(list) })));
}

async function circleMusic(circleId: string, userId: string, env: Env): Promise<Response> {
  if (!await isCircleMember(circleId, userId, env)) return notFound();
  const songs = (await playlists([circleId], userId, env)).get(circleId)!;
  const last = await env.DB.prepare('SELECT url, COUNT(*) AS n FROM song_votes WHERE circle_id = ? AND week = ? GROUP BY url ORDER BY n DESC, MIN(rowid) LIMIT 1')
    .bind(circleId, weekOf(Date.now() - 7 * DAY)).first<{ url: string }>();
  return json({ songs, top: leading(songs), lastWeek: songs.find((song) => song.url === last?.url) });
}

async function vote(request: Request, circleId: string, userId: string, env: Env): Promise<Response> {
  if (!await isCircleMember(circleId, userId, env)) return notFound();
  const { url } = await request.json() as { url?: string | null };
  const week = weekOf(Date.now());
  if (!url) await env.DB.prepare('DELETE FROM song_votes WHERE circle_id = ? AND week = ? AND user_id = ?').bind(circleId, week, userId).run();
  else {
    if (!(await playlists([circleId], userId, env)).get(circleId)!.some((song) => song.url === url)) return badRequest('That song is not in this playlist');
    await env.DB.prepare('INSERT INTO song_votes (circle_id, week, user_id, url) VALUES (?, ?, ?, ?) ON CONFLICT(circle_id, week, user_id) DO UPDATE SET url = excluded.url')
      .bind(circleId, week, userId, url).run();
  }
  return json({ ok: true });
}

// ─── Watch and your Moments ───────────────────────────────────────────────────

async function watch(userId: string, origin: string, env: Env): Promise<Response> {
  const { results } = await env.DB.prepare(
    `SELECT m.id, m.circle_id, c.name AS circle_name, m.type, m.text, m.media_id, m.created_at, m.sender_id AS user_id, ${FACE}, '' AS sort
     FROM messages m JOIN circles c ON c.id = m.circle_id JOIN users u ON u.id = m.sender_id ${identity('m.sender_id', 'm.circle_id')}
     WHERE m.circle_id IN ${MINE} AND m.type = 'text' AND m.deleted_at IS NULL AND ${unblocked('m.sender_id')} AND ${HAS_LINK} ORDER BY m.seq DESC LIMIT 200`
  ).bind(userId).all<FeedMessage>();
  const links = await savedLinks(results.flatMap((row) => linkIn(row.text) ?? []), env);
  const seen = new Set<string>();
  const videos = results.flatMap((row) => {
    const raw = linkIn(row.text), link = raw ? links.get(raw) : undefined;
    if (!raw || !link || !(link.shape === 'tall' || (link.shape === 'wide' && !isMusic(link))) || seen.has(link.url)) return [];
    seen.add(link.url);
    return [{ row, raw, link }];
  }).slice(0, 60);
  const reactions = await reactionsFor(videos.map((v) => v.row.id), env);
  return json(await Promise.all(videos.map(async ({ row, raw, link }) => ({
    id: row.id, circleId: row.circle_id, circleName: row.circle_name, at: isoTime(row.created_at), from: await person(row, origin, env), link,
    text: row.text!.replace(raw, '').replace(/\s{2,}/g, ' ').trim() || undefined, reactions: reactions.get(row.id) ?? [],
  }))));
}

async function myMoments(userId: string, origin: string, env: Env): Promise<Response> {
  const { results } = await env.DB.prepare(
    `SELECT q.*, c.name AS circle_name, (SELECT COUNT(*) FROM moment_photos WHERE plan_id = q.id) AS photos,
       (SELECT mp.media_id FROM moment_photos mp LEFT JOIN moment_likes l ON l.photo_id = mp.id WHERE mp.plan_id = q.id AND ${unblocked('mp.user_id')}
        GROUP BY mp.id ORDER BY COUNT(l.user_id) DESC, mp.created_at LIMIT 1) AS best
     FROM (${PLAN_WITH_COUNTS} WHERE p.reveals_at <= ?2 AND p.circle_id IN ${MINE} AND EXISTS (SELECT 1 FROM plan_members x WHERE x.plan_id = p.id AND x.user_id = ?1)) q
     JOIN circles c ON c.id = q.circle_id ORDER BY q.starts_at DESC LIMIT 60`
  ).bind(userId, new Date().toISOString()).all<MomentPlan & { circle_name: string; photos: number; best: string | null }>();
  return json(await Promise.all(results.filter((row) => phaseOf(row) === 'revealed' && row.best).map(async (row) => ({
    id: row.id, title: row.title, circleName: row.circle_name, photoCount: row.photos, startsAt: row.starts_at, coverUri: await mediaUrl(row.best!, origin, env),
  }))));
}

// ─── You ──────────────────────────────────────────────────────────────────────

// Only ever about the person asking. Nobody else can open this for them.
// What you shared, public and in circles, newest first. Where one list stops early, the page stops there too, so nothing is skipped.
async function yourPosts(userId: string, before: string, origin: string, env: Env) {
  const lists = await Promise.all([feed(userId, before, origin, env, true), listPosts(userId, before, origin, env, userId)]);
  const key = (time: string, id: string) => `${time.slice(0, 19)}|${id}`, sort = (item: { at: string; id: string }) => key(item.at, item.id);
  const stop = lists.flatMap((l) => (l.next ? [key(...(l.next.split('|') as [string, string]))] : [])).sort().pop() ?? null;
  const all = lists.flatMap((l): { at: string; id: string }[] => l.items).filter((i) => sort(i) < before && (!stop || sort(i) >= stop)).sort((a, b) => (sort(a) < sort(b) ? 1 : -1));
  return { items: all.slice(0, PAGE), next: all.length > PAGE ? sort(all[PAGE - 1]) : stop };
}

async function you(request: Request, userId: string, origin: string, env: Env): Promise<Response> {
  const now = new Date().toISOString();
  const [{ results: plans }, counts, posts, { results: said }, { results: picked }] = await Promise.all([
    env.DB.prepare(
      `SELECT q.*, c.name AS circle_name, p2.location, (SELECT COUNT(*) FROM plan_songs WHERE plan_id = q.id AND user_id = ?1) AS song
       FROM (${PLAN_WITH_COUNTS} WHERE p.reveals_at > ?2 AND p.circle_id IN ${MINE} AND EXISTS (SELECT 1 FROM plan_members x WHERE x.plan_id = p.id AND x.user_id = ?1)) q
       JOIN plans p2 ON p2.id = q.id JOIN circles c ON c.id = q.circle_id ORDER BY q.starts_at LIMIT 6`
    ).bind(userId, now).all<MomentPlan & { circle_name: string; location: string; song: number }>(),
    env.DB.prepare(
      `SELECT (SELECT COUNT(*) FROM circles WHERE id IN ${MINE}) AS circles,
         (SELECT COUNT(*) FROM (${PLAN_WITH_COUNTS} WHERE p.starts_at <= ?2 AND EXISTS (SELECT 1 FROM plan_members x WHERE x.plan_id = p.id AND x.user_id = ?1)) WHERE going >= needed) AS plans,
         (SELECT COUNT(*) FROM moment_photos WHERE user_id = ?1) + (SELECT COUNT(*) FROM messages WHERE sender_id = ?1 AND type = 'memory' AND deleted_at IS NULL AND circle_id IN ${MINE})
           + (SELECT COUNT(*) FROM posts WHERE user_id = ?1 AND media_id IS NOT NULL) AS photos`
    ).bind(userId, now).first<{ circles: number; plans: number; photos: number }>(),
    yourPosts(userId, '~', origin, env),
    env.DB.prepare(`SELECT m.text, m.created_at FROM messages m WHERE m.sender_id = ?1 AND m.type = 'text' AND m.deleted_at IS NULL AND m.circle_id IN ${MINE} AND ${HAS_LINK} ORDER BY m.seq DESC LIMIT 100`)
      .bind(userId).all<{ text: string; created_at: string }>(),
    env.DB.prepare(`SELECT ps.data, ps.created_at, p.title FROM plan_songs ps JOIN plans p ON p.id = ps.plan_id WHERE ps.user_id = ?1 AND p.circle_id IN ${MINE} ORDER BY ps.created_at DESC LIMIT 100`)
      .bind(userId).all<{ data: string; created_at: string; title: string }>(),
  ]);
  const known = await savedLinks(said.flatMap((row) => linkIn(row.text) ?? []), env);
  const songs = [
    ...picked.map((row) => ({ ...JSON.parse(row.data) as LinkInfo, at: isoTime(row.created_at), plan: row.title as string | undefined })),
    ...said.flatMap((row) => { const info = known.get(linkIn(row.text) ?? ''); return info && isMusic(info) ? [{ ...info, at: isoTime(row.created_at), plan: undefined }] : []; }),
  ].sort((a, b) => (a.at < b.at ? 1 : -1)).filter((song, i, all) => all.findIndex((other) => other.url === song.url) === i).slice(0, 50);
  return json({
    counts, songs, posts, stars: starsOf((await env.DB.prepare('SELECT id, sign FROM users WHERE id = ?').bind(userId).first<{ id: string; sign: string | null }>())!, clock(request)),
    upcoming: plans.map((p) => ({ id: p.id, circleId: p.circle_id, circleName: p.circle_name, title: p.title, location: p.location, startsAt: p.starts_at, phase: phaseOf(p), going: p.going, needed: p.needed, hasSong: Boolean(p.song) })),
  });
}

// ─── Routes ───────────────────────────────────────────────────────────────────

export async function social(request: Request, path: string, url: URL, userId: string, env: Env, ctx: ExecutionContext): Promise<Response | null> {
  const method = request.method, origin = url.origin;
  if (method === 'GET') {
    if (path === '/home') return home(userId, origin, env);
    if (path === '/you') return you(request, userId, origin, env);
    if (path === '/you/posts') return json(await yourPosts(userId, url.searchParams.get('before') || '~', origin, env));
    if (path === '/feed') return json(await feed(userId, url.searchParams.get('before') || '~', origin, env));
    if (path === '/music') return music(userId, env);
    if (path === '/watch') return watch(userId, origin, env);
    if (path === '/moments/mine') return myMoments(userId, origin, env);
  }
  if (method === 'POST' && path === '/stories') return addStory(request, userId, env, ctx);
  const story = path.match(/^\/stories\/([^/]+)(?:\/(seen|join))?$/);
  if (story && method === 'DELETE' && !story[2]) return deleteStory(story[1], userId, env);
  if (story && method === 'POST' && story[2] === 'join') return joinFree(request, story[1], userId, env, ctx);
  if (story && method === 'POST' && story[2] === 'seen') {
    const { circleId } = await request.json() as { circleId?: string };
    const row = circleId ? await visibleStory(story[1], circleId, userId, env) : null;
    if (!row) return notFound();
    if (row.user_id !== userId) await env.DB.prepare('INSERT OR IGNORE INTO story_views (story_id, circle_id, user_id) VALUES (?, ?, ?)').bind(row.id, circleId!, userId).run();
    return json({ ok: true });
  }
  const circle = path.match(/^\/circles\/([^/]+)\/(stories|music|vote)$/);
  if (circle && method === 'GET' && circle[2] === 'stories') return circleStories(circle[1], userId, origin, env);
  if (circle && method === 'GET' && circle[2] === 'music') return circleMusic(circle[1], userId, env);
  if (circle && method === 'POST' && circle[2] === 'vote') return vote(request, circle[1], userId, env);
  return null;
}
