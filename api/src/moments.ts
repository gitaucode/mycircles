// A Moment is what a plan leaves behind. On the day, everyone going shares one camera.
// Nobody sees anyone else's photos until the next morning, when they all come out together.
import type { Env } from './index';

export type MomentPlan = {
  id: string; circle_id: string; title: string; created_by: string | null;
  starts_at: string | null; opens_at: string | null; reveals_at: string | null; needed: number; going: number;
};
export type Phase = 'none' | 'waiting' | 'open' | 'revealed' | 'missed';

export const MAX_PHOTOS_EACH = 24;
const HOUR = 3600_000;

export function phaseOf(plan: MomentPlan, now = Date.now()): Phase {
  if (!plan.opens_at || !plan.reveals_at) return 'none';
  const locked = plan.going >= plan.needed;
  if (now >= Date.parse(plan.reveals_at)) return locked ? 'revealed' : 'missed';
  return locked && now >= Date.parse(plan.opens_at) ? 'open' : 'waiting';
}

// The phone knows the time zone, so it sends all three times. This only checks they make sense.
export function readTimes(body: { startsAt?: string; opensAt?: string; revealsAt?: string }, now = Date.now()) {
  const [starts, opens, reveals] = [body.startsAt, body.opensAt, body.revealsAt].map(t => Date.parse(t ?? ''));
  if ([starts, opens, reveals].some(Number.isNaN)) return null;
  if (opens > starts || starts >= reveals || starts - opens > 24 * HOUR || reveals - starts > 48 * HOUR) return null;
  if (reveals <= now || starts > now + 730 * 24 * HOUR) return null;
  return { starts: new Date(starts).toISOString(), opens: new Date(opens).toISOString(), reveals: new Date(reveals).toISOString() };
}

export const PLAN_WITH_COUNTS = `SELECT p.id, p.circle_id, p.title, p.created_by, p.starts_at, p.opens_at, p.reveals_at, p.needed,
  (SELECT COUNT(*) FROM plan_members pm WHERE pm.plan_id = p.id) AS going FROM plans p`;

export async function loadPlan(planId: string, env: Env): Promise<MomentPlan | null> {
  return env.DB.prepare(`${PLAN_WITH_COUNTS} WHERE p.id = ?`).bind(planId).first<MomentPlan>();
}

// True while a photo is sealed: it belongs to a Moment that has not come out yet.
export async function isSealed(mediaId: string, env: Env): Promise<boolean> {
  const row = await env.DB.prepare(
    'SELECT p.reveals_at FROM moment_photos mp JOIN plans p ON p.id = mp.plan_id WHERE mp.media_id = ?'
  ).bind(mediaId).first<{ reveals_at: string | null }>();
  return Boolean(row?.reveals_at && Date.parse(row.reveals_at) > Date.now());
}
