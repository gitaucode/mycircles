// Today's stars: a playful line a day for people who picked a sign, and one for each circle.
import type { Env } from './index';
import { ANYONE, ELEMENT, GROUP, LINES, PAIR, SAME } from './starlines';
import { badRequest, identity, isCircleMember, json, mediaUrl, notFound, runsCircle, unauthorized } from './shared';

export type Sign = keyof typeof LINES;
export const isSign = (x: unknown): x is Sign => typeof x === 'string' && Object.hasOwn(LINES, x);
const ELEMENTS: Record<keyof typeof ELEMENT, Sign[]> = { fire: ['aries', 'leo', 'sagittarius'], earth: ['taurus', 'virgo', 'capricorn'], air: ['gemini', 'libra', 'aquarius'], water: ['cancer', 'scorpio', 'pisces'] };
const COUNT = ['', '', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];

// Everyone's day changes at their own midnight. The app says how many minutes its clock is ahead of UTC.
export function clock(request: Request) {
  const ahead = Number(request.headers.get('X-Clock'));
  const zone = Number.isInteger(ahead) && Math.abs(ahead) <= 840 ? ahead * 60_000 : 0, now = Date.now() + zone, day = Math.floor(now / 86400_000);
  return { day, name: new Date(now).toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' }), start: new Date(day * 86400_000 - zone).toISOString() };
}
type Clock = ReturnType<typeof clock>;
const hash = (text: string) => { let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h; };
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
// Walks through the whole list before repeating anything, from a different place for each person.
function turn<X>(list: readonly X[], who: string, day: number): X {
  const start = hash(who);
  let step = 1 + (start >>> 8) % list.length;
  while (gcd(step, list.length) !== 1) step++;
  return list[(start + day * step) % list.length];
}
// Two days about your sign, then one that is good for anyone. A sign's line comes back after three weeks at the earliest.
export function lineFor(sign: Sign, userId: string, day: number) {
  const who = userId + sign, at = day + hash(userId) % 3, round = Math.floor(at / 3);
  return at % 3 === 2 ? turn(ANYONE, who, round) : turn(LINES[sign], who, round * 2 + at % 3);
}
export const starsOf = (row: { id: string; sign: string | null }, now: Clock) => (isSign(row.sign) ? { sign: row.sign, line: lineFor(row.sign, row.id, now.day), day: now.name } : undefined);

type Member = { user_id: string; name: string; sign: Sign; initials: string; gradient: number; avatar_id: string | null; photo_id: string | null };
// Never someone who uses another name here: a sign could tell people who they are. Nor anyone blocked, either way.
async function signed(circleId: string, userId: string | null, env: Env): Promise<Member[]> {
  const { results } = await env.DB.prepare(
    `SELECT u.id AS user_id, u.name, u.sign, u.initials, u.avatar_gradient_index AS gradient, u.avatar_id, u.photo_media_id AS photo_id FROM circle_members cm JOIN users u ON u.id = cm.user_id ${identity('cm.user_id', 'cm.circle_id')}
     WHERE cm.circle_id = ?1 AND u.sign IS NOT NULL AND ci.user_id IS NULL
       AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = ?2 AND b.blocked_id = u.id) OR (b.blocker_id = u.id AND b.blocked_id = ?2))
     ORDER BY cm.joined_at, u.id LIMIT 50`
  ).bind(circleId, userId).all<Member>();
  return results.filter((m) => isSign(m.sign));
}

// One line for the whole circle. It takes turns: people who share a sign, two people by name, then the mood of everyone.
function lineAbout(circleId: string, people: Member[], day: number) {
  const kind = (hash(circleId) + day) % 3;
  const by = new Map<Sign, number>();
  for (const p of people) by.set(p.sign, (by.get(p.sign) ?? 0) + 1);
  const [top, many] = [...by].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  if (many > 1 && kind === 0) return { sign: top, line: turn(SAME[top], circleId, day).replace('{n}', COUNT[many] ?? String(many)) };
  if (kind === 1) {
    const at = (hash(circleId) + day) % people.length, gap = 1 + (hash(circleId + 'b') + day) % (people.length - 1);
    const a = people[at], b = people[(at + gap) % people.length], first = (p: Member) => p.name.split(' ')[0];
    if (first(a) !== first(b)) return { sign: a.sign, line: turn(PAIR, circleId, day).replaceAll('{a}', () => first(a)).replaceAll('{b}', () => first(b)) };
  }
  const element = (Object.keys(ELEMENTS) as (keyof typeof ELEMENT)[]).find((e) => people.filter((p) => ELEMENTS[e].includes(p.sign)).length > people.length / 2);
  if (element && (kind === 0 || day % 2)) return { sign: top, line: turn(ELEMENT[element], circleId, day) };
  return { sign: top, line: turn(GROUP, circleId, day) };
}

// Only for someone who picked a sign, so nobody who would rather not is shown any of it.
export async function cardFor(circleId: string, userId: string, now: Clock, env: Env) {
  const open = await env.DB.prepare('SELECT 1 FROM circles c JOIN users u ON u.id = ?2 WHERE c.id = ?1 AND c.direct IS NULL AND c.stars_off = 0 AND u.sign IS NOT NULL').bind(circleId, userId).first();
  if (!open) return null;
  const people = await signed(circleId, userId, env);
  return people.length < 2 ? null : { ...lineAbout(circleId, people, now.day), people };
}

const SHARED_TODAY = 'SELECT 1 FROM messages WHERE circle_id = ? AND stars IS NOT NULL AND deleted_at IS NULL AND created_at >= ?';
export async function sharedToday(circleId: string, now: Clock, env: Env) {
  const start = now.start.slice(0, 19).replace('T', ' '); // as the database writes dates
  return Boolean(await env.DB.prepare(SHARED_TODAY).bind(circleId, start).first());
}

export async function starRoutes(request: Request, path: string, userId: string, origin: string, env: Env): Promise<Response | null> {
  const at = path.match(/^\/circles\/([^/]+)\/stars$/);
  if (!at) return null;
  const id = at[1], now = clock(request);
  if (!await isCircleMember(id, userId, env)) return unauthorized();
  if (request.method === 'GET') {
    const [card, circle, shared] = await Promise.all([cardFor(id, userId, now, env), env.DB.prepare('SELECT stars_off FROM circles WHERE id = ?').bind(id).first<{ stars_off: number }>(), sharedToday(id, now, env)]);
    return json({
      off: Boolean(circle?.stars_off), day: now.name, shared,
      card: card && { sign: card.sign, line: card.line, people: await Promise.all(card.people.map(async (p) => ({ id: p.user_id, name: p.name, sign: p.sign, line: lineFor(p.sign, p.user_id, now.day), face: { initials: p.initials, gradientIndex: p.gradient, avatarId: p.avatar_id ?? undefined, photoUri: p.photo_id ? await mediaUrl(p.photo_id, origin, env) : undefined } }))) },
    });
  }
  if (request.method === 'PUT') {
        const { off } = await request.json() as { off?: boolean };
    if (typeof off !== 'boolean') return badRequest('Say on or off');
    const done = await env.DB.prepare(`UPDATE circles SET stars_off = ?1 WHERE id = ?2 AND ${runsCircle('?2', '?3')}`).bind(off ? 1 : 0, id, userId).run();
    if (!done.meta.changes) return json({ message: 'Only the owner or a moderator can change this' }, { status: 403 });
    return json({ off });
  }
  return notFound();
}
