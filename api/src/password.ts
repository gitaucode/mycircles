// Forgotten and changed passwords.
import type { Env } from './index';
import { b64url, b64urlDecode, badRequest, getSigningKey, hashPassword, json, signJwt, verifyPassword } from './shared';

const MINUTE = 60, CODE_LIFE = 15 * MINUTE, MAX_TRIES = 5, MAX_A_DAY = 5;
const seconds = () => Math.floor(Date.now() / 1000);
const BAD_CODE = 'That code is wrong or has run out. Ask for a new one.';

export const canEmail = (env: Env) => Boolean(env.EMAIL && env.MAIL_FROM);

const material = (userId: string, code: string) => new TextEncoder().encode(`reset:${userId}:${code}`);

// Every number from 000000 to 999999 is equally likely.
function newCode(): string {
  const limit = Math.floor(0x1_0000_0000 / 1_000_000) * 1_000_000;
  let n: number;
  do { n = crypto.getRandomValues(new Uint32Array(1))[0]; } while (n >= limit);
  return String(n % 1_000_000).padStart(6, '0');
}

// The answer is the same whether or not the address has an account, so nobody can use this to find out who is here.
export async function forgotPassword(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const { email } = await request.json() as { email?: string };
  const address = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (!address.includes('@') || address.length > 254) return badRequest('Type the email address you signed up with');
  if (!canEmail(env)) return json({ message: 'We cannot send emails yet. Try again later.' }, { status: 503 });
  ctx.waitUntil(sendCode(address, env).catch((e) => console.error('Reset email not sent', e?.code ?? e?.message)));
  return json({ ok: true });
}

async function sendCode(address: string, env: Env): Promise<void> {
  const user = await env.DB.prepare('SELECT id, name FROM users WHERE email = ? AND password_hash IS NOT NULL')
    .bind(address).first<{ id: string; name: string }>();
  if (!user) return;
  const code = newCode(), now = seconds(), day = new Date().toISOString().slice(0, 10);
  const hash = b64url(await crypto.subtle.sign('HMAC', await getSigningKey(env.JWT_SECRET), material(user.id, code)));
  // One a minute and five a day. Asking too often changes nothing, and the last code still works.
  const saved = await env.DB.prepare(
    `INSERT INTO password_resets (user_id, code_hash, expires_at, tries, sent_at, day, sent_today) VALUES (?1, ?2, ?3, 0, ?4, ?5, 1)
     ON CONFLICT(user_id) DO UPDATE SET code_hash = ?2, expires_at = ?3, tries = 0, sent_at = ?4,
       sent_today = CASE WHEN day = ?5 THEN sent_today + 1 ELSE 1 END, day = ?5
     WHERE sent_at <= ?4 - ${MINUTE} AND (day != ?5 OR sent_today < ${MAX_A_DAY})`
  ).bind(user.id, hash, now + CODE_LIFE, now, day).run();
  if (!saved.meta.changes) return;
  const text = `Your code is ${code}

Type it in My Circles to choose a new password. It works for 15 minutes.

If you did not ask for this, you can ignore this email. Your password has not changed. Never give this code to anyone, even if they say they are from My Circles.`;
  await env.EMAIL!.send({
    to: address, from: { email: env.MAIL_FROM!, name: 'My Circles' }, subject: 'Your My Circles code', text,
    html: `<div style="font:16px/1.5 system-ui,sans-serif;color:#15131a;max-width:460px;margin:0 auto;padding:24px"><p style="margin:0 0 6px">Your code is</p><p style="font-size:38px;font-weight:700;letter-spacing:6px;margin:0 0 20px">${code}</p><p>Type it in My Circles to choose a new password. It works for 15 minutes.</p><p style="color:#6b6675">If you did not ask for this, you can ignore this email. Your password has not changed. Never give this code to anyone, even if they say they are from My Circles.</p></div>`,
  });
}

// Returns the account to log in to, or the reply to send back.
export async function resetPassword(request: Request, env: Env): Promise<string | Response> {
  const body = await request.json() as { email?: string; code?: string; password?: string };
  const address = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const code = typeof body.code === 'string' ? body.code.replace(/\s/g, '') : '';
  if (!goodPassword(body.password)) return badRequest('Password must be at least 6 characters');
  if (!/^\d{6}$/.test(code)) return badRequest(BAD_CODE);
  // Counting the try and reading the code is one step, so guesses sent at the same moment are all counted.
  const row = await env.DB.prepare(
    `UPDATE password_resets SET tries = tries + 1 WHERE user_id = (SELECT id FROM users WHERE email = ?) AND tries < ${MAX_TRIES} AND expires_at > ?
     RETURNING user_id, code_hash`
  ).bind(address, seconds()).first<{ user_id: string; code_hash: string }>();
  const right = row && await crypto.subtle.verify('HMAC', await getSigningKey(env.JWT_SECRET), b64urlDecode(row.code_hash), material(row.user_id, code));
  if (!right) return badRequest(BAD_CODE);
  // A code works once. The row stays, spent, so the daily limit still counts.
  const used = await env.DB.prepare('UPDATE password_resets SET expires_at = 0 WHERE user_id = ? AND code_hash = ? AND expires_at > 0')
    .bind(row.user_id, row.code_hash).run();
  if (!used.meta.changes) return badRequest(BAD_CODE);
  await savePassword(row.user_id, body.password!, env);
  return row.user_id;
}

export async function changePassword(request: Request, userId: string, env: Env): Promise<Response> {
  const body = await request.json() as { current?: string; password?: string };
  if (!goodPassword(body.password)) return badRequest('Password must be at least 6 characters');
  const user = await env.DB.prepare('SELECT password_hash FROM users WHERE id = ?').bind(userId).first<{ password_hash: string }>();
  if (!user || typeof body.current !== 'string' || !await verifyPassword(body.current, user.password_hash))
    return json({ message: 'Your current password is not right' }, { status: 403 });
  await savePassword(userId, body.password!, env);
  return json({ token: await signJwt({ sub: userId }, env.JWT_SECRET) });
}

const goodPassword = (p: unknown): p is string => typeof p === 'string' && p.length >= 6 && p.length <= 200;

async function savePassword(userId: string, password: string, env: Env): Promise<void> {
  await env.DB.batch([
    // Other phones stop getting this account's notifications too, until they log in again.
    env.DB.prepare('UPDATE users SET password_hash = ?, logins_from = ?, push_token = NULL WHERE id = ?').bind(await hashPassword(password), seconds(), userId),
    env.DB.prepare('UPDATE password_resets SET expires_at = 0 WHERE user_id = ?').bind(userId),
  ]);
  const { results } = await env.DB.prepare('SELECT circle_id FROM circle_members WHERE user_id = ?').bind(userId).all<{ circle_id: string }>();
  await Promise.all(results.map(({ circle_id }) => env.ROOMS.get(env.ROOMS.idFromName(circle_id)).disconnect(userId)));
}
