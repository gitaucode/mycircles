// ─── Environment ─────────────────────────────────────────────────────────────

import { outsidePage } from './outside';
import { copy, makeCopies, SIZES, smaller, typeOf, wipe } from './files';
import { clearGhosts, publicRoutes, canShare } from './public';
import { cardFor, clock, isSign, sharedToday, starRoutes } from './stars';
import { canEmail, changePassword, forgotPassword, resetPassword } from './password';
import { directRoutes, hiddenCircle, mayWrite } from './direct';
import { refuses } from './photos';
import { CircleRoom } from './room';
import { LinkInfo, lookUp } from './links';
import { clearStories, social } from './social';
import { EMOJI, runsCircle,
  type MessageRow, type Reaction, getSigningKey, b64url, b64urlDecode, signJwt, verifyJwt, hashPassword, verifyPassword, corsHeaders, jsonHeaders, json, notFound, badRequest, unauthorized, isCircleMember, room, mediaUrl, mediaLinkIsValid, isoTime, mapMessage, PERSON, identity, NOT_BLOCKED, MESSAGE_SELECT, reactionsFor, notifyCircleMembers, postNotice,
} from './shared';
import { isSealed, loadPlan, MAX_PHOTOS_EACH, MomentPlan, phaseOf, PLAN_WITH_COUNTS, readTimes } from './moments';

export { CircleRoom };

export interface Env {
  DB: D1Database;
  ROOMS: DurableObjectNamespace<CircleRoom>;
  MEDIA: R2Bucket;
  AI?: { run(model: string, input: object): Promise<any> }; // looks at public photos, see photos.ts
  IMAGES?: ImagesBinding;
  AUTH_LIMIT?: RateLimit;
  BASE_PATH?: string; // set per request, see fetch()
  JWT_SECRET: string; // wrangler secret: JWT_SECRET
  // Both are needed before the app can email reset codes. Without them it says so and hides the link.
  EMAIL?: { send(mail: { to: string; from: { email: string; name: string }; subject: string; text: string; html: string }): Promise<unknown> };
  MAIL_FROM?: string;
}

// ─── Types ───────────────────────────────────────────────────────────────────

type CircleRow = {
  id: string;
  name: string;
  emoji: string;
  member_count: number;
  member_ids: string;
  vibe: string;
  type: 'Friends' | 'Family' | 'Campus' | 'Creators' | 'Work' | 'Custom';
  privacy: 'Invite only' | 'Approval required';
  last_message: string | null;
  last_message_time: string | null;
  talk?: string | null;
  unread_count: number | null;
  gradient_index: number;
  upcoming_event: string | null;
  memory_highlight: string | null;
  invite_token: string | null;
  invite_expires_at: string | null;
  listed?: number;
  about?: string | null;
  member_avatars: string | null;
  created_by_user_id: string;
  my_role?: string | null;
  cover_media_id: string | null;
};

type UserRow = {
  id: string;
  name: string;
  username: string;
  email: string | null;
  initials: string;
  avatar_gradient_index: number;
  bio: string | null;
  password_hash: string | null;
  avatar_id: string | null;
  photo_media_id: string | null;
  findable?: number;
  is_admin?: number; sign?: string | null; song?: string | null; outside?: number;
};

type PlanRow = {
  id: string;
  circle_id: string;
  title: string;
  date_label: string;
  time_label: string;
  location: string;
  tag: string;
  member_ids: string;
  created_at: string;
};

// ─── JWT (HS256, no external deps) ───────────────────────────────────────────

// ─── Password hashing (PBKDF2) ────────────────────────────────────────────────

// ─── HTTP helpers ─────────────────────────────────────────────────────────────

async function authenticate(request: Request, env: Env): Promise<string | null> {
  const auth = request.headers.get('Authorization') ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  if (!token) return null;
  const payload = await verifyJwt(token, env.JWT_SECRET);
  // Socket tickets are signed with the same key but must not work as logins.
  if (!payload || payload.use || !payload.sub) return null;
  // Deleted accounts stop working at once, not when their login runs out.
  // So do logins from before the password was last changed.
  const user = await env.DB.prepare('SELECT id FROM users WHERE id = ? AND password_hash IS NOT NULL AND logins_from <= ?')
    .bind(payload.sub, Number(payload.iat) || 0).first<{ id: string }>();
  return user?.id ?? null;
}

// The old secret was committed to a public repo, so it must never be accepted again.
function secretIsUsable(env: Env): boolean {
  return typeof env.JWT_SECRET === 'string' && env.JWT_SECRET.length >= 32
    && env.JWT_SECRET !== 'dev-secret-change-me-in-production';
}

// ─── Mappers ──────────────────────────────────────────────────────────────────

type FaceRow = { id: string; initials: string; gradientIndex: number; avatarId: string | null; photoId: string | null };

async function mapCircle(row: CircleRow, viewerId: string, origin: string, env: Env) {
  const faces = (JSON.parse(row.member_avatars || '[]') as FaceRow[]).filter(f => f.initials)
    .sort((a, b) => Number(a.id === viewerId) - Number(b.id === viewerId)).slice(0, 6); // you come last
  return {
    coverUri:        row.cover_media_id ? await mediaUrl(row.cover_media_id, origin, env) : undefined,
    isOwner:         row.created_by_user_id === viewerId,
    canModerate:     row.created_by_user_id === viewerId || row.my_role === 'moderator',
    faces: await Promise.all(faces.map(async ({ photoId, avatarId, ...face }) => ({
      ...face,
      avatarId: avatarId ?? undefined,
      photoUri: photoId ? await mediaUrl(photoId, origin, env) : undefined,
    }))),
    id:              row.id,
    name:            row.name,
    emoji:           row.emoji,
    memberCount:     row.member_count,
    memberIds:       JSON.parse(row.member_ids || '[]'),
    vibe:            row.vibe,
    listed:          Boolean(row.listed),
    about:           row.about ?? undefined,
    type:            row.type,
    privacy:         row.privacy,
    lastMessage:     row.last_message      ?? undefined,
    lastMessageTime: row.last_message_time ?? undefined,
    talk: await Promise.all((JSON.parse(row.talk || '[]') as (Omit<FaceRow, 'id'> & { id: string; name: string; mine: number; text: string })[]).reverse().map(async ({ id, name, mine, text, photoId, avatarId, ...face }) => ({
      id, name, mine: Boolean(mine), text, face: { ...face, avatarId: avatarId ?? undefined, photoUri: photoId ? await mediaUrl(photoId, origin, env) : undefined },
    }))),
    unreadCount:     row.unread_count      ?? 0,
    gradientIndex:   row.gradient_index,
    upcomingEvent:   row.upcoming_event    ?? undefined,
    memoryHighlight: row.memory_highlight  ?? undefined,
    inviteToken:     row.invite_token && row.invite_expires_at
      && isoTime(row.invite_expires_at) > new Date().toISOString() ? row.invite_token : undefined,
    inviteExpiresAt: row.invite_expires_at ? isoTime(row.invite_expires_at) : undefined,
  };
}

// The signed-in user's own profile (includes email).
async function mapMe(user: UserRow, origin: string, env: Env) {
  return { ...(await mapPerson(user, origin, env)), email: user.email, findable: user.findable !== 0, outside: user.outside !== 0, admin: Boolean(user.is_admin), sign: user.sign ?? undefined, song: user.song ? JSON.parse(user.song) as LinkInfo : undefined };
}

// What other people may see. Never include email here.
async function mapPerson(user: UserRow, origin: string, env: Env) {
  return {
    id: user.id, name: user.name, username: user.username, initials: user.initials,
    gradientIndex: user.avatar_gradient_index, bio: user.bio,
    avatarId: user.avatar_id ?? undefined,
    photoUri: user.photo_media_id ? await mediaUrl(user.photo_media_id, origin, env) : null,
  };
}

const USER_COLUMNS = 'id, name, username, email, initials, avatar_gradient_index, bio, avatar_id, photo_media_id, findable, is_admin, sign, song, outside';
const USERNAME_RULE = /^[a-z0-9_]{3,24}$/;
const initialsOf = (name: string) =>
  name.trim().split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();

function mapPlan(row: PlanRow) {
  return {
    id:        row.id,
    circleId:  row.circle_id,
    title:     row.title,
    date:      row.date_label,
    time:      row.time_label,
    location:  row.location,
    tag:       row.tag,
    memberIds: JSON.parse(row.member_ids || '[]'),
    createdAt: row.created_at,
  };
}

// ─── Auth handlers ────────────────────────────────────────────────────────────

async function register(request: Request, env: Env): Promise<Response> {
  const body = await request.json() as {
    name?: string; username?: string; email?: string; password?: string; bio?: string; gradientIndex?: number;
  };

  if (!body.name?.trim())     return badRequest('Name is required');
  if (!body.username?.trim()) return badRequest('Username is required');
  if (!body.email?.trim() || !body.email.includes('@')) return badRequest('Valid email is required');
  if (!body.password || body.password.length < 6)
    return badRequest('Password must be at least 6 characters');

  const username = body.username.trim().toLowerCase().replace(/^@/, '');
  if (!USERNAME_RULE.test(username))
    return badRequest('Username must be 3 to 24 letters, numbers or underscores');
  const email = body.email.trim().toLowerCase();

  // `field` tells the app which question to go back to.
  const existing = await env.DB.prepare('SELECT email = ?2 AS mail FROM users WHERE username = ?1 OR email = ?2 ORDER BY mail DESC')
    .bind(`@${username}`, email).first<{ mail: number }>();
  if (existing) return json(existing.mail ? { field: 'email', message: 'That email already has an account' }
    : { field: 'username', message: 'Someone has that username' }, { status: 409 });

  const id = crypto.randomUUID();
  const initials = initialsOf(body.name);
  const passwordHash = await hashPassword(body.password);
  const gradientIndex = Number.isInteger(body.gradientIndex) && body.gradientIndex! >= 0 && body.gradientIndex! < 8 ? body.gradientIndex! : Math.floor(Math.random() * 8);

  await env.DB.prepare(
    `INSERT INTO users (id, name, username, email, initials, avatar_gradient_index, bio, password_hash)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(id, body.name.trim(), `@${username}`, email, initials, gradientIndex, body.bio ?? null, passwordHash).run();

  const token = await signJwt({ sub: id }, env.JWT_SECRET);
  return json({
    token,
    user: { id, name: body.name.trim(), username: `@${username}`, email, initials, gradientIndex, bio: body.bio ?? null },
  }, { status: 201 });
}

async function login(request: Request, env: Env): Promise<Response> {
  const body = await request.json() as { email?: string; username?: string; password?: string };

  const identifier = (body.email ?? body.username)?.trim().toLowerCase();
  if (!identifier || !body.password) return badRequest('Email and password required');

  const user = await env.DB.prepare(
    `SELECT ${USER_COLUMNS}, password_hash FROM users WHERE email = ? OR username = ?`
  ).bind(identifier, `@${identifier.replace(/^@/, '')}`).first<UserRow>();

  if (!user || !user.password_hash) return unauthorized();
  const ok = await verifyPassword(body.password, user.password_hash);
  if (!ok) return unauthorized();
  return loggedIn(user, request, env);
}

async function loggedIn(user: UserRow, request: Request, env: Env): Promise<Response> {
  const token = await signJwt({ sub: user.id }, env.JWT_SECRET);
  return json({ token, user: await mapMe(user, new URL(request.url).origin, env) });
}

// The right code sets the new password and logs you straight in.
async function reset(request: Request, env: Env): Promise<Response> {
  const done = await resetPassword(request, env);
  if (typeof done !== 'string') return done;
  const user = await env.DB.prepare(`SELECT ${USER_COLUMNS} FROM users WHERE id = ?`).bind(done).first<UserRow>();
  return user ? loggedIn(user, request, env) : unauthorized();
}

// ─── User handlers ────────────────────────────────────────────────────────────

async function getMe(userId: string, origin: string, env: Env): Promise<Response> {
  const user = await env.DB.prepare(`SELECT ${USER_COLUMNS} FROM users WHERE id = ?`)
    .bind(userId).first<UserRow>();
  return user ? json(await mapMe(user, origin, env)) : notFound();
}

async function updateMe(request: Request, userId: string, env: Env): Promise<Response> {
  const body = await request.json() as {
    name?: string; bio?: string; username?: string; avatarId?: string; photoMediaId?: string | null; findable?: boolean; outside?: boolean; sign?: string | null; song?: string | null;
  };
  const updates: string[] = [];
  const values: unknown[] = [];
  const set = (column: string, value: unknown) => { updates.push(`${column} = ?`); values.push(value); };

  if (body.name?.trim()) { set('name', body.name.trim()); set('initials', initialsOf(body.name)); }
  if (typeof body.outside === 'boolean') set('outside', body.outside ? 1 : 0);
  if (typeof body.findable === 'boolean') set('findable', body.findable ? 1 : 0);
  if (body.sign !== undefined) {
    if (body.sign !== null && !isSign(body.sign)) return badRequest('Unknown sign');
    set('sign', body.sign);
  }
  if (body.song !== undefined) {
    const info = typeof body.song === 'string' ? await lookUp(body.song, userId, env) : null;
    if (info === 'busy') return json({ message: 'Too many songs at once. Wait a minute, then try again.' }, { status: 429 });
    if (body.song !== null && (!info || info.service !== 'apple' || !info.isSong)) return badRequest('Could not find that song. Try another one.');
    set('song', info && JSON.stringify(info));
  }
  if (body.bio !== undefined) set('bio', body.bio || null);
  if (body.avatarId !== undefined) {
    if (!/^avatar_\d+$/.test(body.avatarId)) return badRequest('Unknown avatar');
    set('avatar_id', body.avatarId);
  }
  if (body.photoMediaId !== undefined) {
    if (body.photoMediaId !== null) {
      const owned = await env.DB.prepare(
        "SELECT 1 FROM media WHERE id = ? AND owner_user_id = ? AND circle_id IS NULL AND content_type LIKE 'image/%'"
      ).bind(body.photoMediaId, userId).first();
      if (!owned) return badRequest('Upload the photo first');
      const no = await refuses(body.photoMediaId, userId, env); // anyone can see a profile photo
      if (no) return json({ message: no }, { status: 422 });
    }
    set('photo_media_id', body.photoMediaId);
  }
  if (body.username !== undefined) {
    const username = body.username.trim().toLowerCase().replace(/^@/, '');
    // Unchanged names pass, so accounts made before this rule can still edit their profile.
    const current = await env.DB.prepare('SELECT username FROM users WHERE id = ?')
      .bind(userId).first<{ username: string }>();
    if (current?.username !== `@${username}`) {
      if (!USERNAME_RULE.test(username))
        return badRequest('Username must be 3 to 24 letters, numbers or underscores');
      if (await env.DB.prepare('SELECT 1 FROM users WHERE username = ?').bind(`@${username}`).first())
        return json({ message: 'That username is already taken' }, { status: 409 });
      set('username', `@${username}`);
    }
  }

  if (updates.length > 0) {
    values.push(userId);
    try {
      await env.DB.prepare(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`).bind(...values).run();
    } catch (error) {
      if (String(error).includes('UNIQUE')) return json({ message: 'That username is already taken' }, { status: 409 });
      throw error;
    }
  }
  return getMe(userId, new URL(request.url).origin, env);
}

async function checkUsername(url: URL, userId: string, env: Env): Promise<Response> {
  const username = (url.searchParams.get('username') ?? '').trim().toLowerCase().replace(/^@/, '');
  if (!USERNAME_RULE.test(username)) return json({ available: false });
  const taken = await env.DB.prepare('SELECT 1 FROM users WHERE username = ? AND id != ?')
    .bind(`@${username}`, userId).first();
  return json({ available: !taken });
}

async function searchUsers(url: URL, userId: string, env: Env): Promise<Response> {
  const q = (url.searchParams.get('q') ?? '').trim().toLowerCase().replace(/^@/, '');
  if (q.length < 2) return json([]);
  const { results } = await env.DB.prepare(
    `SELECT ${USER_COLUMNS} FROM users
     WHERE username LIKE ?1 ESCAPE '\\' AND id != ?2 AND password_hash IS NOT NULL AND (findable = 1 OR username = ?4)
       AND NOT EXISTS (SELECT 1 FROM blocks WHERE blocker_id = users.id AND blocked_id = ?3)
     ORDER BY length(username) LIMIT 20`
  ).bind(`@${q.replace(/[\\%_]/g, '\\$&')}%`, userId, userId, `@${q}`).all<UserRow>();
  // The id would match them to whoever they are inside a circle, so the username stands in for it.
  return json(await Promise.all(results.map(async u => ({ ...(await mapPerson(u, url.origin, env)), id: u.username }))));
}

async function updatePushToken(request: Request, userId: string, env: Env): Promise<Response> {
  const body = await request.json() as { pushToken?: string };
  const pushToken = body.pushToken?.trim() || null;
  
  // A phone belongs to whoever logged in last, so nobody gets another account's alerts.
  if (pushToken) {
    await env.DB.prepare('UPDATE users SET push_token = NULL WHERE push_token = ? AND id != ?')
      .bind(pushToken, userId).run();
  }
  await env.DB.prepare('UPDATE users SET push_token = ? WHERE id = ?').bind(pushToken, userId).run();
  return json({ success: true });
}

// ─── Circle handlers ──────────────────────────────────────────────────────────

async function listCircles(userId: string, origin: string, env: Env): Promise<Response> {
  const { results } = await env.DB.prepare(
    `SELECT
      c.id, c.name, c.emoji,
      COUNT(cm.user_id) AS member_count,
      json_group_array(cm.user_id) AS member_ids,
      json_group_array(json_object('id', u.id, 'initials', ${PERSON.initials}, 'gradientIndex', ${PERSON.gradient},
        'avatarId', ${PERSON.avatar}, 'photoId', ${PERSON.photo})) AS member_avatars,
      c.vibe, c.type, c.privacy,
      (
        SELECT CASE WHEN m.sender_id = my_mem.user_id THEN 'You' ELSE substr(COALESCE(li.name, lu.name), 1, instr(COALESCE(li.name, lu.name) || ' ', ' ') - 1) END
          || ': ' || CASE WHEN m.deleted_at IS NOT NULL THEN 'Message deleted'
          WHEN m.type = 'moment' THEN m.text WHEN m.type = 'memory' THEN 'Photo' WHEN m.type = 'voice' THEN 'Voice note'
          ELSE COALESCE(m.text, m.type) END
        FROM messages m JOIN users lu ON lu.id = m.sender_id
        LEFT JOIN circle_identities li ON li.user_id = m.sender_id AND li.circle_id = m.circle_id
        WHERE m.circle_id = c.id AND NOT EXISTS (SELECT 1 FROM blocks b WHERE b.blocker_id = my_mem.user_id AND b.blocked_id = m.sender_id)
        ORDER BY m.seq DESC LIMIT 1
      ) AS last_message,
      (
        SELECT strftime('%Y-%m-%dT%H:%M:%SZ', m.created_at)
        FROM messages m WHERE m.circle_id = c.id
          AND NOT EXISTS (SELECT 1 FROM blocks b WHERE b.blocker_id = my_mem.user_id AND b.blocked_id = m.sender_id)
        ORDER BY m.seq DESC LIMIT 1
      ) AS last_message_time,
      ( -- the last two things people said, for the card
        SELECT json_group_array(json(line)) FROM (
          SELECT json_object('id', m.id, 'name', ${PERSON.name}, 'mine', m.sender_id = my_mem.user_id, 'initials', ${PERSON.initials}, 'gradientIndex', ${PERSON.gradient}, 'avatarId', ${PERSON.avatar}, 'photoId', ${PERSON.photo},
            'text', CASE m.type WHEN 'memory' THEN 'Photo' WHEN 'voice' THEN 'Voice note' ELSE substr(COALESCE(m.text, ''), 1, 200) END) AS line
          FROM messages m JOIN users u ON u.id = m.sender_id ${identity('m.sender_id', 'm.circle_id')}
          WHERE m.circle_id = c.id AND m.deleted_at IS NULL AND m.type IN ('text', 'memory', 'voice')
            AND NOT EXISTS (SELECT 1 FROM blocks b WHERE b.blocker_id = my_mem.user_id AND b.blocked_id = m.sender_id)
          ORDER BY m.seq DESC LIMIT 2)
      ) AS talk,
      (
        SELECT COUNT(*) FROM messages m WHERE m.circle_id = c.id AND m.seq > my_mem.last_read_seq
          AND m.sender_id != my_mem.user_id AND m.deleted_at IS NULL
          AND NOT EXISTS (SELECT 1 FROM blocks b WHERE b.blocker_id = my_mem.user_id AND b.blocked_id = m.sender_id)
      ) AS unread_count,
      my_mem.role AS my_role, c.created_by_user_id, c.cover_media_id, c.gradient_index, c.upcoming_event, c.memory_highlight, c.invite_token, c.invite_expires_at
    FROM circles c
    JOIN circle_members my_mem ON my_mem.circle_id = c.id AND my_mem.user_id = ?
    LEFT JOIN circle_members cm ON cm.circle_id = c.id
    LEFT JOIN users u ON u.id = cm.user_id
    ${identity('cm.user_id', 'c.id')}
    WHERE c.direct IS NULL
    GROUP BY c.id
    ORDER BY c.created_at ASC`
  ).bind(userId).all<CircleRow>();
  return json(await Promise.all(results.map(row => mapCircle(row, userId, origin, env))));
}

const newInviteToken = () => b64url(crypto.getRandomValues(new Uint8Array(12)));

async function getCircle(circleId: string, userId: string, origin: string, env: Env): Promise<Response> {
  const isMember = await env.DB.prepare(
    'SELECT 1 FROM circle_members WHERE circle_id = ? AND user_id = ?'
  ).bind(circleId, userId).first();
  if (!isMember) return notFound();

  // Opening the circle renews a link that has run out.
  await env.DB.prepare(
    `UPDATE circles SET invite_token = ?, invite_expires_at = datetime('now', '+7 days')
     WHERE id = ? AND (invite_token IS NULL OR invite_expires_at IS NULL OR invite_expires_at <= datetime('now'))`
  ).bind(newInviteToken(), circleId).run();

  const { results } = await env.DB.prepare(
    `SELECT c.id, c.name, c.emoji,
      COUNT(cm.user_id) AS member_count,
      json_group_array(cm.user_id) AS member_ids,
      c.vibe, c.type, c.privacy,
      NULL AS last_message, NULL AS last_message_time, 0 AS unread_count, c.created_by_user_id, c.cover_media_id,
      c.gradient_index, c.upcoming_event, c.memory_highlight, c.invite_token, c.invite_expires_at, c.listed, c.about
    FROM circles c
    LEFT JOIN circle_members cm ON cm.circle_id = c.id
    WHERE c.id = ? GROUP BY c.id`
  ).bind(circleId).all<CircleRow>();

  if (results.length === 0) return notFound();

  const members = await env.DB.prepare(
    `SELECT u.id, ${PERSON.name} AS name, u.username, ${PERSON.initials} AS initials,
       ${PERSON.gradient} AS avatar_gradient_index, u.bio, ${PERSON.avatar} AS avatar_id,
       ${PERSON.photo} AS photo_media_id, ci.user_id IS NOT NULL AS hidden, cm.role
     FROM circle_members cm
     JOIN users u ON u.id = cm.user_id
     ${identity('cm.user_id', 'cm.circle_id')}
     WHERE cm.circle_id = ?
     ORDER BY cm.joined_at ASC`
  ).bind(circleId).all<UserRow & { hidden: number; role: string }>();

  return json({
    ...(await mapCircle({ ...results[0], my_role: members.results.find(m => m.id === userId)?.role }, userId, origin, env)),
    members: await Promise.all(members.results.map(async ({ hidden, role, ...user }) => ({
      ...(await mapPerson(hidden ? { ...user, bio: null, username: '' } : user, origin, env)),
      hasCircleProfile: Boolean(hidden),
      isOwner: user.id === results[0].created_by_user_id,
      isModerator: role === 'moderator' && user.id !== results[0].created_by_user_id,
    }))),
  });
}

async function createCircle(request: Request, userId: string, env: Env): Promise<Response> {
  const body = await request.json() as {
    name?: string; emoji?: string; vibe?: string;
    type?: CircleRow['type']; privacy?: CircleRow['privacy']; memberIds?: string[]; gradientIndex?: number; listed?: boolean; about?: string;
  };
  if (!body.name?.trim()) return badRequest('Circle name is required');

  const id = crypto.randomUUID();
  const inviteToken = newInviteToken();
  // Other people are invited, never added without agreeing.
  const invitees = Array.from(new Set(body.memberIds ?? [])).filter(uid => uid !== userId).slice(0, 50);

  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO circles (id, name, emoji, vibe, type, privacy, gradient_index, created_by_user_id, invite_token, listed, about, invite_expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', '+7 days'))`
    ).bind(
      id, body.name.trim(), body.emoji ?? '✨', body.vibe ?? 'new circle',
      body.type ?? 'Custom', body.privacy ?? 'Invite only',
      Number.isInteger(body.gradientIndex) && body.gradientIndex! >= 0 && body.gradientIndex! < 8
        ? body.gradientIndex : Math.floor(Math.random() * 8), userId, inviteToken,
      body.listed === true ? 1 : 0, (typeof body.about === 'string' && body.about.trim().slice(0, 140)) || null,
    ),
    env.DB.prepare('INSERT INTO circle_members (circle_id, user_id, last_read_seq) SELECT ?, ?, COALESCE(MAX(seq), 0) FROM messages').bind(id, userId),
    ...invitees.map(uid => env.DB.prepare(
      `INSERT OR IGNORE INTO circle_invites (circle_id, user_id, invited_by)
       SELECT ?, id, ? FROM users WHERE id = ?
         AND NOT EXISTS (SELECT 1 FROM blocks WHERE blocker_id = users.id AND blocked_id = ?)`
    ).bind(id, userId, uid, userId)),
  ]);

  return json({ id, inviteToken }, { status: 201 });
}

async function deleteCircle(circleId: string, userId: string, env: Env): Promise<Response> {
  // Only the creator can delete; others can leave
  const circle = await env.DB.prepare(
    'SELECT created_by_user_id FROM circles WHERE id = ?'
  ).bind(circleId).first<{ created_by_user_id: string }>();

  if (!circle) return notFound();

  if (circle.created_by_user_id === userId) {
    const { results: media } = await env.DB.prepare('SELECT id, r2_key FROM media WHERE circle_id = ?')
      .bind(circleId).all<{ id: string; r2_key: string }>();
    await env.DB.prepare('DELETE FROM circles WHERE id = ?').bind(circleId).run();
    for (let i = 0; i < media.length; i += 50) {
      const chunk = media.slice(i, i + 50);
      await env.DB.batch(chunk.map(m => env.DB.prepare('DELETE FROM media WHERE id = ?').bind(m.id)));
      await wipe(chunk.map(m => m.r2_key), env);
    }
    await room(circleId, env).disconnect();
  } else {
    // Leave the circle
    await env.DB.prepare(
      'DELETE FROM circle_members WHERE circle_id = ? AND user_id = ?'
    ).bind(circleId, userId).run();
    await room(circleId, env).disconnect(userId);
  }
  return json({ ok: true });
}

async function addMember(request: Request, circleId: string, userId: string, env: Env): Promise<Response> {
  const body = await request.json() as { username?: string };
  if (!body.username?.trim()) return badRequest('Username is required');

  const username = body.username.trim().toLowerCase().replace(/^@/, '');
  const target = await env.DB.prepare('SELECT id FROM users WHERE username = ?')
    .bind(`@${username}`).first<{ id: string }>();
  if (!target) return json({ message: 'User not found' }, { status: 404 });

  // Ensure requester is a member
  const isMember = await env.DB.prepare(
    'SELECT 1 FROM circle_members WHERE circle_id = ? AND user_id = ?'
  ).bind(circleId, userId).first();
  if (!isMember) return unauthorized();

  // Same answer either way, so nobody can tell they were blocked.
  const blocked = await env.DB.prepare('SELECT 1 FROM blocks WHERE blocker_id = ? AND blocked_id = ?')
    .bind(target.id, userId).first();
  if (blocked) return json({ ok: true, status: 'invited' });
  if (await isCircleMember(circleId, target.id, env)) {
    // Someone here under another name: saying so would give them away.
    const hidden = await env.DB.prepare('SELECT 1 FROM circle_identities WHERE circle_id = ? AND user_id = ?').bind(circleId, target.id).first();
    return json({ ok: true, status: hidden ? 'invited' : 'member' });
  }

  await env.DB.prepare(
    'INSERT OR IGNORE INTO circle_invites (circle_id, user_id, invited_by) VALUES (?, ?, ?)'
  ).bind(circleId, target.id, userId).run();
  return json({ ok: true, status: 'invited' });
}

async function listInvites(userId: string, env: Env): Promise<Response> {
  const { results } = await env.DB.prepare(
    `SELECT c.id AS circleId, c.name, c.emoji, ${PERSON.name} AS invitedBy,
       (SELECT COUNT(*) FROM circle_members WHERE circle_id = c.id) AS memberCount
     FROM circle_invites i JOIN circles c ON c.id = i.circle_id JOIN users u ON u.id = i.invited_by
     ${identity('i.invited_by', 'i.circle_id')}
     WHERE i.user_id = ? ORDER BY i.created_at DESC`
  ).bind(userId).all();
  return json(results);
}

async function answerInvite(circleId: string, answer: string, userId: string, env: Env): Promise<Response> {
  const invite = await env.DB.prepare('SELECT 1 FROM circle_invites WHERE circle_id = ? AND user_id = ?')
    .bind(circleId, userId).first();
  if (!invite) return notFound();
  const remove = env.DB.prepare('DELETE FROM circle_invites WHERE circle_id = ? AND user_id = ?')
    .bind(circleId, userId);
  await env.DB.batch(answer === 'accept'
    ? [env.DB.prepare('INSERT OR IGNORE INTO circle_members (circle_id, user_id, last_read_seq) SELECT ?, ?, COALESCE(MAX(seq), 0) FROM messages').bind(circleId, userId), remove]
    : [remove]);
  return json({ ok: true, circleId });
}

// Before there is an account: is this username free, and if not, what is close to it?
async function usernameIsFree(url: URL, env: Env): Promise<Response> {
  const wanted = (url.searchParams.get('u') ?? '').trim().toLowerCase().replace(/^@/, '');
  if (!USERNAME_RULE.test(wanted)) return json({ available: false, ideas: [] });
  const base = wanted.slice(0, 20);
  const options = [wanted, `${base}_ke`, `${base}254`, `${base}${10 + Math.floor(Math.random() * 90)}`, `${base}${100 + Math.floor(Math.random() * 900)}`];
  const { results } = await env.DB.prepare(`SELECT username FROM users WHERE username IN (${options.map(() => '?').join(',')})`)
    .bind(...options.map(o => `@${o}`)).all<{ username: string }>();
  const taken = new Set(results.map(r => r.username));
  const available = !taken.has(`@${wanted}`);
  return json({ available, ideas: available ? [] : options.slice(1).filter(o => !taken.has(`@${o}`)).slice(0, 3) });
}

// What someone holding a working invite link sees before joining: the circle, never who is in it or what they say.
async function previewInvite(token: string, userId: string | null, origin: string, env: Env): Promise<Response> {
  const circle = await env.DB.prepare(
    `SELECT c.id, c.name, c.cover_media_id, c.gradient_index, ${PERSON.name} AS host,
       (SELECT COUNT(*) FROM circle_members WHERE circle_id = c.id) AS people,
       EXISTS(SELECT 1 FROM circle_members WHERE circle_id = c.id AND user_id = ?) AS member
     FROM circles c JOIN users u ON u.id = c.created_by_user_id ${identity('c.created_by_user_id', 'c.id')}
     WHERE c.invite_token = ? AND c.invite_expires_at > datetime('now')`
  ).bind(userId ?? '', token).first<{ id: string; name: string; cover_media_id: string | null; gradient_index: number; host: string; people: number; member: number }>();
  if (!circle) return json({ message: 'This invite has run out or was cancelled. Ask for a new link.' }, { status: 404 });
  return json({
    name: circle.name, host: circle.host.split(' ')[0], people: circle.people, gradientIndex: circle.gradient_index,
    coverUri: circle.cover_media_id ? await mediaUrl(circle.cover_media_id, origin, env) : undefined,
    circleId: circle.member ? circle.id : undefined,
  });
}

async function joinByInvite(token: string, userId: string, env: Env): Promise<Response> {
  const circle = await env.DB.prepare(
    "SELECT id FROM circles WHERE invite_token = ? AND invite_expires_at > datetime('now')"
  ).bind(token).first<{ id: string }>();
  if (!circle) return json({ message: 'This invite has run out or was cancelled. Ask for a new link.' }, { status: 404 });

  await env.DB.prepare(
    'INSERT OR IGNORE INTO circle_members (circle_id, user_id, last_read_seq) SELECT ?, ?, COALESCE(MAX(seq), 0) FROM messages'
  ).bind(circle.id, userId).run();
  return json({ circleId: circle.id });
}

// ─── Message handlers ─────────────────────────────────────────────────────────


async function react(request: Request, messageId: string, userId: string, env: Env): Promise<Response> {
  const { emoji } = await request.json() as { emoji?: string | null };
  if (emoji && !EMOJI.test(emoji)) return badRequest('That is not an emoji');
  const message = await env.DB.prepare('SELECT circle_id FROM messages WHERE id = ? AND deleted_at IS NULL')
    .bind(messageId).first<{ circle_id: string }>();
  if (!message || !await isCircleMember(message.circle_id, userId, env)) return notFound();
  await (emoji
    ? env.DB.prepare(`INSERT INTO message_reactions (message_id, user_id, emoji) VALUES (?, ?, ?)
        ON CONFLICT(message_id, user_id) DO UPDATE SET emoji = excluded.emoji`).bind(messageId, userId, emoji)
    : env.DB.prepare('DELETE FROM message_reactions WHERE message_id = ? AND user_id = ?').bind(messageId, userId)).run();
  const reactions = (await reactionsFor([messageId], env)).get(messageId) ?? [];
  await room(message.circle_id, env).broadcast(JSON.stringify({ event: 'reactions', id: messageId, reactions })).catch(() => {});
  return json({ reactions });
}

async function listMessages(circleId: string, userId: string, url: URL, env: Env): Promise<Response> {
  if (!await isCircleMember(circleId, userId, env)) return unauthorized();

  const afterSeq = url.searchParams.get('afterSeq');
  const after = url.searchParams.get('after'); // timestamp polling, for app builds made before afterSeq
  const limit = Math.max(1, Math.min(Number(url.searchParams.get('limit')) || 50, 100));

  let rows: MessageRow[];
  if (afterSeq !== null) {
    rows = (await env.DB.prepare(`${MESSAGE_SELECT} WHERE m.circle_id = ? AND m.seq > ? AND ${NOT_BLOCKED} ORDER BY m.seq ASC LIMIT ?`)
      .bind(circleId, Number(afterSeq) || 0, userId, limit).all<MessageRow>()).results;
  } else if (after) {
    rows = (await env.DB.prepare(`${MESSAGE_SELECT} WHERE m.circle_id = ? AND m.created_at > ? AND ${NOT_BLOCKED} ORDER BY m.seq ASC LIMIT ?`)
      .bind(circleId, after.replace('T', ' ').slice(0, 19), userId, limit).all<MessageRow>()).results;
  } else {
    rows = (await env.DB.prepare(`${MESSAGE_SELECT} WHERE m.circle_id = ? AND ${NOT_BLOCKED} ORDER BY m.seq DESC LIMIT ?`)
      .bind(circleId, userId, limit).all<MessageRow>()).results.reverse();
  }
  const reactions = await reactionsFor(rows.map(row => row.id), env);
  return json(await Promise.all(rows.map(row => mapMessage(row, url.origin, env, reactions.get(row.id)))));
}

async function setCircleProfile(request: Request, circleId: string, userId: string, origin: string, env: Env): Promise<Response> {
  if (!await isCircleMember(circleId, userId, env)) return unauthorized();
  const body = await request.json() as { name?: string; avatarId?: string | null; photoMediaId?: string | null };
  const name = body.name?.trim().slice(0, 40);
  if (!name) return badRequest('Add the name you want to use here');
  if (body.avatarId && !/^avatar_\d+$/.test(body.avatarId)) return badRequest('Unknown avatar');
  if (body.photoMediaId) {
    const owned = await env.DB.prepare(
      "SELECT 1 FROM media WHERE id = ? AND owner_user_id = ? AND circle_id = ? AND content_type LIKE 'image/%'"
    ).bind(body.photoMediaId, userId, circleId).first();
    if (!owned) return badRequest('Upload the photo to this circle first');
  }
  // A photo that is not mentioned stays as it was.
  await env.DB.prepare(
    `INSERT INTO circle_identities (circle_id, user_id, name, initials, gradient_index, avatar_id, photo_media_id)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
     ON CONFLICT(circle_id, user_id) DO UPDATE SET name = ?3, initials = ?4, avatar_id = ?6,
       photo_media_id = CASE WHEN ?8 THEN ?7 ELSE photo_media_id END`
  ).bind(circleId, userId, name, initialsOf(name), Math.floor(Math.random() * 8), body.avatarId ?? null,
    body.photoMediaId ?? null, body.photoMediaId !== undefined ? 1 : 0).run();
  return getCircle(circleId, userId, origin, env);
}

async function clearCircleProfile(circleId: string, userId: string, origin: string, env: Env): Promise<Response> {
  if (!await isCircleMember(circleId, userId, env)) return unauthorized();
  await env.DB.prepare('DELETE FROM circle_identities WHERE circle_id = ? AND user_id = ?').bind(circleId, userId).run();
  return getCircle(circleId, userId, origin, env);
}

async function removeMember(circleId: string, targetId: string, userId: string, env: Env): Promise<Response> {
  const circle = await env.DB.prepare(
    `SELECT c.created_by_user_id AS owner, ${runsCircle('c.id', '?2')} AS allowed, (SELECT role FROM circle_members WHERE circle_id = c.id AND user_id = ?3) AS role FROM circles c WHERE c.id = ?1`
  ).bind(circleId, userId, targetId).first<{ owner: string; allowed: number; role: string | null }>();
  if (!circle?.allowed || targetId === userId) return notFound();
  // Moderators look after members, not each other and not the owner.
  if (circle.owner !== userId && (targetId === circle.owner || circle.role === 'moderator'))
    return json({ message: 'Only the person who started this circle can do that' }, { status: 403 });
  await env.DB.batch([
    env.DB.prepare('DELETE FROM circle_members WHERE circle_id = ? AND user_id = ?').bind(circleId, targetId),
    env.DB.prepare('DELETE FROM circle_invites WHERE circle_id = ? AND user_id = ?').bind(circleId, targetId),
    // They may still have the link, so it stops working.
    env.DB.prepare("UPDATE circles SET invite_token = ?, invite_expires_at = datetime('now', '+7 days') WHERE id = ?")
      .bind(newInviteToken(), circleId),
  ]);
  await room(circleId, env).disconnect(targetId);
  return json({ ok: true });
}

// Only the owner chooses who helps run the circle.
async function setModerator(request: Request, circleId: string, targetId: string, userId: string, env: Env): Promise<Response> {
  const { moderator } = await request.json() as { moderator?: boolean };
  if (targetId === userId) return notFound();
  const saved = await env.DB.prepare(
    'UPDATE circle_members SET role = ? WHERE circle_id = ? AND user_id = ? AND EXISTS (SELECT 1 FROM circles WHERE id = circle_id AND created_by_user_id = ?)'
  ).bind(moderator === true ? 'moderator' : 'member', circleId, targetId, userId).run();
  return saved.meta.changes ? json({ ok: true }) : notFound();
}

// You can only block or report someone you share a circle with, or whose message you can see.
async function sharesCircle(circleId: string, userId: string, otherId: string, env: Env): Promise<boolean> {
  return userId !== otherId && await isCircleMember(circleId, userId, env) && Boolean(await env.DB.prepare(
    `SELECT 1 WHERE EXISTS (SELECT 1 FROM circle_members WHERE circle_id = ?1 AND user_id = ?2)
       OR EXISTS (SELECT 1 FROM messages WHERE circle_id = ?1 AND sender_id = ?2)`
  ).bind(circleId, otherId).first());
}

async function blockUser(request: Request, userId: string, env: Env): Promise<Response> {
  const { userId: otherId, circleId } = await request.json() as { userId?: string; circleId?: string };
  if (!otherId || !circleId || !await sharesCircle(circleId, userId, otherId, env)) return notFound();
  await env.DB.batch([
    env.DB.prepare('INSERT OR IGNORE INTO blocks (blocker_id, blocked_id, circle_id) VALUES (?, ?, ?)').bind(userId, otherId, circleId),
    env.DB.prepare('DELETE FROM circle_invites WHERE user_id = ? AND invited_by = ?').bind(userId, otherId),
  ]);
  return json({ ok: true });
}

async function listBlocks(userId: string, env: Env): Promise<Response> {
  const { results } = await env.DB.prepare(
    `SELECT u.id, ${PERSON.name} AS name, ${PERSON.initials} AS initials, ${PERSON.gradient} AS gradientIndex
     FROM blocks b JOIN users u ON u.id = b.blocked_id ${identity('b.blocked_id', 'b.circle_id')}
     WHERE b.blocker_id = ? ORDER BY b.created_at DESC`
  ).bind(userId).all();
  return json(results);
}

async function reportUser(request: Request, userId: string, env: Env): Promise<Response> {
  const body = await request.json() as { userId?: string; circleId?: string; messageId?: string; reason?: string };
  if (!body.userId || !body.circleId || !await sharesCircle(body.circleId, userId, body.userId, env)) return notFound();
  if (!body.reason?.trim()) return badRequest('Choose a reason');
  const message = body.messageId ? await env.DB.prepare(
    'SELECT id, type, text FROM messages WHERE id = ? AND circle_id = ? AND sender_id = ?'
  ).bind(body.messageId, body.circleId, body.userId).first<{ id: string; type: string; text: string | null }>() : null;
  await env.DB.prepare(
    `INSERT INTO reports (id, reporter_id, reported_id, circle_id, message_id, reason, message_text)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).bind(crypto.randomUUID(), userId, body.userId, body.circleId, message?.id ?? null,
    body.reason.trim().slice(0, 300), message ? message.text || `[${message.type}]` : null).run();
  return json({ ok: true }, { status: 201 });
}

async function deleteAccount(request: Request, userId: string, env: Env): Promise<Response> {
  const { password } = await request.json() as { password?: string };
  const user = await env.DB.prepare('SELECT password_hash FROM users WHERE id = ?').bind(userId).first<{ password_hash: string }>();
  if (!user || !password || !await verifyPassword(password, user.password_hash))
    return json({ message: 'That password is not right' }, { status: 403 });

  // Circles you started pass to a moderator, or whoever has been there longest. Empty ones go.
  const { results: mine } = await env.DB.prepare(
    `SELECT c.id, (SELECT user_id FROM circle_members WHERE circle_id = c.id AND user_id != ?1 ORDER BY (role = 'moderator') DESC, joined_at LIMIT 1) AS heir
     FROM circles c WHERE c.created_by_user_id = ?1`
  ).bind(userId).all<{ id: string; heir: string | null }>();
  for (const circle of mine) {
    if (circle.heir) await env.DB.prepare('UPDATE circles SET created_by_user_id = ? WHERE id = ?').bind(circle.heir, circle.id).run();
    else await deleteCircle(circle.id, userId, env);
  }
  const { results: joined } = await env.DB.prepare('SELECT circle_id FROM circle_members WHERE user_id = ?')
    .bind(userId).all<{ circle_id: string }>();

  // Erase what they sent, then the files, then who they were.
  const { results: files } = await env.DB.prepare('SELECT id, r2_key FROM media WHERE owner_user_id = ?')
    .bind(userId).all<{ id: string; r2_key: string }>();
  await env.DB.batch([
    env.DB.prepare(
      `UPDATE messages SET deleted_at = COALESCE(deleted_at, CURRENT_TIMESTAMP), text = NULL, memory_caption = NULL,
         voice_duration = NULL, media_id = NULL WHERE sender_id = ?`).bind(userId),
    env.DB.prepare('UPDATE circles SET cover_media_id = NULL WHERE cover_media_id IN (SELECT id FROM media WHERE owner_user_id = ?)').bind(userId),
    ...['circle_members', 'circle_identities', 'circle_invites', 'plan_members', 'plan_rsvps', 'plan_songs', 'stories', 'story_views', 'story_joins', 'song_votes', 'posts', 'post_comments', 'post_reactions', 'circle_requests']
      .map(table => env.DB.prepare(`DELETE FROM ${table} WHERE user_id = ?`).bind(userId)),
    env.DB.prepare('DELETE FROM circle_invites WHERE invited_by = ?').bind(userId),
    env.DB.prepare('DELETE FROM blocks WHERE blocker_id = ?1 OR blocked_id = ?1').bind(userId),
    env.DB.prepare(
      `UPDATE users SET name = 'Deleted account', username = ?, initials = '–', email = NULL, bio = NULL, song = NULL, password_hash = NULL,
         push_token = NULL, avatar_id = NULL, photo_media_id = NULL WHERE id = ?`).bind(`@deleted_${crypto.randomUUID()}`, userId),
    ...['moment_likes', 'message_reactions'].map(table => env.DB.prepare(`DELETE FROM ${table} WHERE user_id = ?`).bind(userId)),
    env.DB.prepare('DELETE FROM media WHERE owner_user_id = ?').bind(userId),
  ]);
  for (let i = 0; i < files.length; i += 500) await wipe(files.slice(i, i + 500).map(f => f.r2_key), env);
  await Promise.all(joined.map(c => room(c.circle_id, env).disconnect(userId)));
  return json({ ok: true });
}

async function setCover(request: Request, circleId: string, userId: string, origin: string, env: Env): Promise<Response> {
  if (!await isCircleMember(circleId, userId, env)) return unauthorized();
  const { coverMediaId } = await request.json() as { coverMediaId?: string };
  const photo = await env.DB.prepare(
    "SELECT 1 FROM media WHERE id = ? AND owner_user_id = ? AND circle_id = ? AND content_type LIKE 'image/%'"
  ).bind(coverMediaId ?? '', userId, circleId).first();
  if (!photo) return badRequest('Upload the photo to this circle first');

  const old = await env.DB.prepare('SELECT cover_media_id, listed FROM circles WHERE id = ?')
    .bind(circleId).first<{ cover_media_id: string | null; listed: number }>();
  // Only strangers finding the circle makes its cover public. It may also be a photo in the chat, so it is never deleted here.
  const no = old?.listed ? await refuses(coverMediaId!, userId, env, true) : null;
  if (no) return json({ message: no }, { status: 422 });
  await env.DB.prepare('UPDATE circles SET cover_media_id = ? WHERE id = ?').bind(coverMediaId, circleId).run();
  if (old?.cover_media_id && old.cover_media_id !== coverMediaId) {
    // Clear away the old cover, unless it is also a photo someone sent in the chat.
    const gone = await env.DB.prepare(
      'DELETE FROM media WHERE id = ? AND NOT EXISTS (SELECT 1 FROM messages WHERE media_id = media.id) RETURNING r2_key'
    ).bind(old.cover_media_id).first<{ r2_key: string }>();
    if (gone) await wipe(gone.r2_key, env);
  }
  return getCircle(circleId, userId, origin, env);
}

async function markRead(request: Request, circleId: string, userId: string, env: Env): Promise<Response> {
  const { seq } = await request.json() as { seq?: number };
  if (!Number.isInteger(seq) || seq! < 0) return badRequest('seq is required');
  // Never past the newest message, or later ones would count as read.
  await env.DB.prepare(
    `UPDATE circle_members SET last_read_seq = MAX(last_read_seq,
       MIN(?, (SELECT COALESCE(MAX(seq), 0) FROM messages WHERE circle_id = ?)))
     WHERE circle_id = ? AND user_id = ?`
  ).bind(seq, circleId, circleId, userId).run();
  return json({ ok: true });
}

async function deleteMessage(id: string, userId: string, env: Env): Promise<Response> {
  const message = await env.DB.prepare(
    `SELECT m.circle_id, m.sender_id, m.media_id, ${runsCircle('c.id', '?2')} AS allowed
     FROM messages m JOIN circles c ON c.id = m.circle_id WHERE m.id = ?1`
  ).bind(id, userId).first<{ circle_id: string; sender_id: string; media_id: string | null; allowed: number }>();
  if (!message || !await isCircleMember(message.circle_id, userId, env)) return notFound();
  if (message.sender_id !== userId && !message.allowed)
    return json({ message: 'You can only delete your own messages' }, { status: 403 });

  await env.DB.prepare(
    `UPDATE messages SET deleted_at = CURRENT_TIMESTAMP, text = NULL, memory_caption = NULL,
       voice_duration = NULL, media_id = NULL, reply_to = NULL WHERE id = ?`
  ).bind(id).run();
  await env.DB.prepare('DELETE FROM message_reactions WHERE message_id = ?').bind(id).run();
  if (message.media_id) {
    await env.DB.prepare('UPDATE circles SET cover_media_id = NULL WHERE cover_media_id = ?').bind(message.media_id).run();
    const media = await env.DB.prepare('DELETE FROM media WHERE id = ? RETURNING r2_key')
      .bind(message.media_id).first<{ r2_key: string }>();
    if (media) await wipe(media.r2_key, env);
  }
  await room(message.circle_id, env).broadcast(JSON.stringify({ event: 'deleted', id }));
  return json({ ok: true });
}

// Browsers cannot send a login header when opening a socket, so the app first swaps
// its login for a ticket that lasts a minute and only opens this one circle.
async function openSocket(request: Request, circleId: string, url: URL, env: Env): Promise<Response> {
  const ticket = await verifyJwt(url.searchParams.get('ticket') ?? '', env.JWT_SECRET);
  if (!ticket || ticket.use !== 'socket' || ticket.circle !== circleId) return unauthorized();
  const userId = String(ticket.sub);
  if (!await isCircleMember(circleId, userId, env)) return unauthorized();
  const headers = new Headers(request.headers);
  headers.set('X-User-Id', userId);
  return room(circleId, env).fetch(new Request(request.url, { method: 'GET', headers }));
}

async function sendMessage(request: Request, circleId: string, userId: string, env: Env, ctx: ExecutionContext): Promise<Response> {
  const isMember = await env.DB.prepare(
    'SELECT 1 FROM circle_members WHERE circle_id = ? AND user_id = ?'
  ).bind(circleId, userId).first();
  if (!isMember) return unauthorized();

  const body = await request.json() as {
    type?: string; text?: string; voiceDuration?: string; memoryCaption?: string; mediaId?: string; replyTo?: string; storyId?: string; postId?: string; sharedPost?: string; stars?: boolean;
  };
  let stars: string | null = null;
  if (body.stars) { // today's card: the words are ours, never whatever the app sends
    const card = await cardFor(circleId, userId, clock(request), env);
    if (!card) return json({ message: 'There is no card for this circle today' }, { status: 409 });
    if (await sharedToday(circleId, clock(request), env)) return json({ message: 'Today’s card is already in the chat' }, { status: 409 });
    stars = card.sign;
    body.type = 'text'; body.text = card.line; body.sharedPost = body.storyId = body.postId = body.mediaId = body.replyTo = undefined;
  }
  if (!body.type) return badRequest('Message type is required');
  if (!['text', 'voice', 'memory'].includes(body.type)) return badRequest('Unknown message type');
  if (body.type === 'text' && !body.text?.trim()) return badRequest('Text is required');
  if ((body.memoryCaption?.length ?? 0) > 500) return badRequest('Keep the caption under 500 characters');
  if ((body.text?.length ?? 0) > 4000) return badRequest('That message is too long');
  const may = await mayWrite(circleId, userId, body.type, env);
  if (may.stop) return may.stop;
  if (body.replyTo && !await env.DB.prepare('SELECT 1 FROM messages WHERE id = ? AND circle_id = ?').bind(body.replyTo, circleId).first())
    return badRequest('That message is not in this circle');
  if (body.sharedPost && (body.type !== 'text' || !await canShare(String(body.sharedPost), userId, env))) return json({ message: 'That post is not here any more' }, { status: 409 });
  const story = body.storyId ? await env.DB.prepare(
    'SELECT s.user_id, s.text FROM stories s JOIN story_circles sc ON sc.story_id = s.id WHERE s.id = ? AND sc.circle_id = ? AND s.expires_at > ?'
  ).bind(body.storyId, circleId, new Date().toISOString()).first<{ user_id: string; text: string | null }>() : null;
  if (body.storyId && !story) return json({ message: 'That story has ended' }, { status: 409 });
  if (body.mediaId) {
    const owned = await env.DB.prepare('SELECT 1 FROM media WHERE id = ? AND owner_user_id = ? AND circle_id = ?')
      .bind(body.mediaId, userId, circleId).first();
    if (!owned) return badRequest('Upload the file to this circle first');
  }

  const id = crypto.randomUUID();
  await env.DB.prepare(
    `INSERT INTO messages (id, circle_id, sender_id, type, text, voice_duration, memory_caption, media_id, reply_to, story_by, story_text, post_id, shared_post, stars, seq)
     SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(MAX(seq), 0) + 1 FROM messages`
  ).bind(
    id, circleId, userId, body.type,
    body.text?.trim() ?? null,
    body.voiceDuration ?? null,
    body.memoryCaption ?? null,
    body.mediaId ?? null,
    body.replyTo ?? null,
    story?.user_id ?? null,
    story?.text?.slice(0, 140) ?? null,
    typeof body.postId === 'string' && /^[\w-]{8,64}$/.test(body.postId) ? body.postId : null,
    body.sharedPost ?? null,
    stars,
  ).run();

  const row = await env.DB.prepare(`${MESSAGE_SELECT} WHERE m.id = ?`).bind(id).first<MessageRow>();
  if (!row) return notFound();
  const message = await mapMessage(row, new URL(request.url).origin, env);
  await room(circleId, env).broadcast(JSON.stringify({ event: 'message', message }))
    .catch((e) => console.warn('Live update failed', e)); // saved already; clients catch up

  // Send Push Notification
  try {
    const circle = await env.DB.prepare('SELECT name FROM circles WHERE id = ?').bind(circleId).first<{name: string}>();
    const senderName = row?.sender_name ?? 'Someone';
    const circleName = circle?.name ?? 'your circle';
    
    let pushBody = 'Sent a message';
    if (body.type === 'text') pushBody = body.text ?? '';
    else if (body.type === 'memory') pushBody = 'Shared a photo';
    else if (body.type === 'voice') pushBody = 'Sent a voice note';
    
    if (may.request) pushBody = `Wants to message you: ${pushBody}`;
    ctx.waitUntil(notifyCircleMembers(env, circleId, userId, may.direct ? senderName : `${senderName} in ${circleName}`, pushBody));
  } catch (e) {
    console.warn(e);
  }

  return json(message, { status: 201 });
}

// ─── Plan handlers ────────────────────────────────────────────────────────────

async function listPlans(circleId: string, userId: string, origin: string, env: Env): Promise<Response> {
  if (!await isCircleMember(circleId, userId, env)) return unauthorized();
  const { results } = await env.DB.prepare(
    `SELECT p.id, p.circle_id, p.title, p.date_label, p.time_label, p.location, p.tag, p.created_at, p.created_by,
       p.starts_at, p.opens_at, p.reveals_at, p.needed,
       (SELECT COUNT(*) FROM plan_members WHERE plan_id = p.id) AS going,
       (SELECT COALESCE(json_group_array(user_id), '[]') FROM plan_members WHERE plan_id = p.id) AS member_ids,
       (SELECT COUNT(*) FROM moment_photos WHERE plan_id = p.id) AS photos,
       (SELECT COUNT(*) FROM moment_photos WHERE plan_id = p.id AND user_id = ?2) AS my_photos,
       (SELECT mp.media_id FROM moment_photos mp LEFT JOIN moment_likes l ON l.photo_id = mp.id
        WHERE mp.plan_id = p.id GROUP BY mp.id ORDER BY COUNT(l.user_id) DESC, mp.created_at LIMIT 1) AS best
     FROM plans p WHERE p.circle_id = ?1 ORDER BY COALESCE(p.starts_at, p.created_at) ASC`
  ).bind(circleId, userId).all<PlanRow & MomentPlan & { photos: number; my_photos: number; best: string | null }>();
  const songs = await songsFor('p.circle_id = ?1', circleId, userId, env);
  return json(await Promise.all(results.map(async (row) => {
    const phase = phaseOf(row);
    return {
      ...mapPlan(row), startsAt: row.starts_at ?? undefined, opensAt: row.opens_at ?? undefined, revealsAt: row.reveals_at ?? undefined,
      needed: row.needed, phase, photoCount: row.photos, myPhotoCount: row.my_photos, songs: songs.get(row.id) ?? [], createdBy: row.created_by ?? undefined,
      coverUri: phase === 'revealed' && row.best ? await mediaUrl(row.best, origin, env) : undefined,
    };
  })));
}

async function createPlan(request: Request, circleId: string, userId: string, env: Env, ctx: ExecutionContext): Promise<Response> {
  if (!await isCircleMember(circleId, userId, env)) return unauthorized();
  const body = await request.json() as {
    title?: string; date?: string; time?: string; location?: string; tag?: string;
    startsAt?: string; opensAt?: string; revealsAt?: string; needed?: number;
  };
  if (!body.title?.trim()) return badRequest('Plan title is required');
  if (!body.date?.trim())  return badRequest('Date is required');
  const times = body.startsAt ? readTimes(body) : undefined;
  if (times === null) return badRequest('Choose a day and time that has not passed');
  const needed = Math.max(1, Math.min(50, Math.floor(Number(body.needed) || 2)));

  const id = crypto.randomUUID();
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO plans (id, circle_id, title, date_label, time_label, location, tag, created_by, starts_at, opens_at, reveals_at, needed)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(id, circleId, body.title.trim().slice(0, 80), body.date.trim().slice(0, 40), body.time?.trim().slice(0, 20) ?? '',
      body.location?.trim().slice(0, 80) ?? '', body.tag?.trim().slice(0, 40) ?? '', userId,
      times?.starts ?? null, times?.opens ?? null, times?.reveals ?? null, needed),
    env.DB.prepare('INSERT OR IGNORE INTO plan_members (plan_id, user_id) VALUES (?, ?)').bind(id, userId),
    env.DB.prepare("INSERT OR IGNORE INTO plan_rsvps (plan_id, user_id, status) VALUES (?, ?, 'in')").bind(id, userId),
  ]);
  const names = await env.DB.prepare(
    `SELECT c.name AS circle, ${PERSON.name} AS sender FROM circles c JOIN users u ON u.id = ?1 ${identity('u.id', 'c.id')} WHERE c.id = ?2`
  ).bind(userId, circleId).first<{ circle: string; sender: string }>();
  ctx.waitUntil(notifyCircleMembers(env, circleId, userId, names?.circle ?? 'Choomi', `${names?.sender}: ${body.title.trim()}, ${body.date.trim()}. Are you in?`));
  return json({ id }, { status: 201 });
}

async function deletePlan(planId: string, userId: string, env: Env): Promise<Response> {
  const plan = await env.DB.prepare('SELECT p.circle_id, p.created_by, c.created_by_user_id AS owner FROM plans p JOIN circles c ON c.id = p.circle_id WHERE p.id = ?')
    .bind(planId).first<{ circle_id: string; created_by: string | null; owner: string }>();
  if (!plan || !await isCircleMember(plan.circle_id, userId, env)) return notFound();
  if (plan.created_by !== userId && plan.owner !== userId) return json({ message: 'Only the person who made this plan can delete it' }, { status: 403 });
  const { results } = await env.DB.prepare('SELECT m.id, m.r2_key FROM media m JOIN moment_photos mp ON mp.media_id = m.id WHERE mp.plan_id = ?')
    .bind(planId).all<{ id: string; r2_key: string }>();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM media WHERE id IN (SELECT media_id FROM moment_photos WHERE plan_id = ?)').bind(planId),
    env.DB.prepare("DELETE FROM messages WHERE plan_id = ? AND type = 'moment'").bind(planId),
    env.DB.prepare('DELETE FROM plans WHERE id = ?').bind(planId),
  ]);
  for (let i = 0; i < results.length; i += 500) await wipe(results.slice(i, i + 500).map(m => m.r2_key), env);
  return json({ ok: true });
}

// ─── Soundtracks ─────────────────────────────────────────────────────────────

type Song = LinkInfo & { userId: string; from: string };

// Songs count while the person who picked them is still going and still in the circle.
async function songsFor(where: 'p.id = ?1' | 'p.circle_id = ?1', id: string, userId: string, env: Env): Promise<Map<string, Song[]>> {
  const { results } = await env.DB.prepare(
    `SELECT ps.plan_id, ps.user_id, ps.data, ${PERSON.name} AS name
     FROM plan_songs ps JOIN plans p ON p.id = ps.plan_id JOIN users u ON u.id = ps.user_id
     JOIN plan_members pm ON pm.plan_id = ps.plan_id AND pm.user_id = ps.user_id
     JOIN circle_members cm ON cm.circle_id = p.circle_id AND cm.user_id = ps.user_id
     ${identity('ps.user_id', 'p.circle_id')}
     WHERE ${where} AND NOT EXISTS (SELECT 1 FROM blocks b WHERE b.blocker_id = ?2 AND b.blocked_id = ps.user_id)
     ORDER BY ps.created_at, ps.rowid`
  ).bind(id, userId).all<{ plan_id: string; user_id: string; data: string; name: string }>();
  const map = new Map<string, Song[]>();
  for (const row of results) map.set(row.plan_id, [...(map.get(row.plan_id) ?? []), { ...JSON.parse(row.data) as LinkInfo, userId: row.user_id, from: row.name }]);
  return map;
}

async function planSong(request: Request, planId: string, userId: string, env: Env): Promise<Response> {
  const plan = await loadPlan(planId, env);
  if (!plan || !await isCircleMember(plan.circle_id, userId, env)) return notFound();
  if (request.method === 'DELETE') {
    await env.DB.prepare('DELETE FROM plan_songs WHERE plan_id = ? AND user_id = ?').bind(planId, userId).run();
    return json({ ok: true });
  }
  if (['revealed', 'missed'].includes(phaseOf(plan))) return json({ message: 'This plan is over, so its soundtrack is final' }, { status: 409 });
  if (!await env.DB.prepare('SELECT 1 FROM plan_members WHERE plan_id = ? AND user_id = ?').bind(planId, userId).first())
    return json({ message: 'Tap Going first, then add your song' }, { status: 409 });
  const { url } = await request.json() as { url?: string };
  const info = typeof url === 'string' ? await lookUp(url, userId, env) : null;
  if (info === 'busy') return json({ message: 'Too many links at once. Wait a minute, then try again.' }, { status: 429 });
  if (!info) return badRequest('Could not find that song. Copy its link from Spotify, Apple Music or YouTube.');
  if (!info.isSong) return badRequest('That is not one song. Open the song itself and copy its link.');
  await env.DB.prepare(
    `INSERT INTO plan_songs (plan_id, user_id, data) VALUES (?, ?, ?) ON CONFLICT(plan_id, user_id) DO UPDATE SET data = excluded.data`
  ).bind(planId, userId, JSON.stringify(info)).run();
  return json({ ok: true }, { status: 201 });
}

async function linkInfo(url: URL, userId: string, env: Env): Promise<Response> {
  const info = await lookUp(url.searchParams.get('url') ?? '', userId, env);
  if (info === 'busy') return json({ message: 'Wait a minute, then try again.' }, { status: 429 });
  return info ? json(info) : notFound();
}

// ─── Moments ──────────────────────────────────────────────────────────────────

type PhotoRow = { id: string; media_id: string; user_id: string; created_at: string; name: string; initials: string;
  gradient: number; avatar_id: string | null; photo_id: string | null; likes: number; liked: number };

async function getMoment(planId: string, userId: string, origin: string, env: Env): Promise<Response> {
  const plan = await loadPlan(planId, env);
  if (!plan || !await isCircleMember(plan.circle_id, userId, env)) return notFound();
  const phase = phaseOf(plan);
  const { results } = await env.DB.prepare(
    `SELECT mp.id, mp.media_id, mp.user_id, mp.created_at, ${PERSON.name} AS name, ${PERSON.initials} AS initials,
       ${PERSON.gradient} AS gradient, ${PERSON.avatar} AS avatar_id, ${PERSON.photo} AS photo_id,
       (SELECT COUNT(*) FROM moment_likes WHERE photo_id = mp.id) AS likes,
       EXISTS (SELECT 1 FROM moment_likes WHERE photo_id = mp.id AND user_id = ?2) AS liked
     FROM moment_photos mp JOIN users u ON u.id = mp.user_id ${identity('mp.user_id', '?3')}
     WHERE mp.plan_id = ?1 AND NOT EXISTS (SELECT 1 FROM blocks b WHERE b.blocker_id = ?2 AND b.blocked_id = mp.user_id)
     ORDER BY mp.created_at, mp.rowid`
  ).bind(planId, userId, plan.circle_id).all<PhotoRow>();
  // Before the reveal you get your own photos and a count. Nothing else leaves the server.
  const visible = phase === 'revealed' ? results : results.filter(p => p.user_id === userId);
  const circle = await env.DB.prepare('SELECT name, invite_token, invite_expires_at, (SELECT location FROM plans WHERE id = ?2) AS location FROM circles WHERE id = ?1')
    .bind(plan.circle_id, plan.id).first<{ name: string; location: string | null; invite_token: string | null; invite_expires_at: string | null }>();
  return json({
    id: plan.id, circleId: plan.circle_id, circleName: circle?.name, title: plan.title, location: circle?.location || undefined, phase,
    startsAt: plan.starts_at, opensAt: plan.opens_at, revealsAt: plan.reveals_at, needed: plan.needed, going: plan.going,
    photoCount: results.length, peopleCount: new Set(results.map(p => p.user_id)).size, maxEach: MAX_PHOTOS_EACH,
    songs: (await songsFor('p.id = ?1', planId, userId, env)).get(planId) ?? [],
    photos: await Promise.all(visible.map(async (p) => ({
      id: p.id, url: await mediaUrl(p.media_id, origin, env), mine: p.user_id === userId, userId: p.user_id, name: p.name,
      likes: p.likes, liked: Boolean(p.liked), at: isoTime(p.created_at),
      face: { initials: p.initials, gradientIndex: p.gradient, avatarId: p.avatar_id ?? undefined, photoUri: p.photo_id ? await mediaUrl(p.photo_id, origin, env) : undefined },
    }))),
  });
}

async function addMomentPhoto(request: Request, planId: string, userId: string, env: Env): Promise<Response> {
  const { mediaId } = await request.json() as { mediaId?: string };
  const plan = await loadPlan(planId, env);
  if (!plan || !await isCircleMember(plan.circle_id, userId, env)) return notFound();
  if (phaseOf(plan) !== 'open') return json({ message: 'The camera is not open for this plan' }, { status: 409 });
  const owned = await env.DB.prepare(
    `SELECT 1 FROM media WHERE id = ? AND owner_user_id = ? AND circle_id = ? AND content_type LIKE 'image/%'
       AND NOT EXISTS (SELECT 1 FROM messages WHERE media_id = media.id)`
  ).bind(mediaId ?? '', userId, plan.circle_id).first();
  if (!owned) return badRequest('Upload the photo to this circle first');
  const added = await env.DB.prepare(
    `INSERT OR IGNORE INTO moment_photos (id, plan_id, user_id, media_id)
     SELECT ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM moment_photos WHERE plan_id = ?2 AND user_id = ?3) < ?5`
      .replace('SELECT ?, ?, ?, ?', 'SELECT ?1, ?2, ?3, ?4')
  ).bind(crypto.randomUUID(), planId, userId, mediaId, MAX_PHOTOS_EACH).run();
  if (!added.meta.changes) return json({ message: `You have used all ${MAX_PHOTOS_EACH} of your photos` }, { status: 409 });
  return json({ ok: true }, { status: 201 });
}

async function momentPhotoAction(request: Request, photoId: string, userId: string, env: Env): Promise<Response> {
  const photo = await env.DB.prepare('SELECT plan_id, user_id, media_id FROM moment_photos WHERE id = ?')
    .bind(photoId).first<{ plan_id: string; user_id: string; media_id: string }>();
  const plan = photo && await loadPlan(photo.plan_id, env);
  if (!photo || !plan || !await isCircleMember(plan.circle_id, userId, env)) return notFound();
  if (request.method === 'DELETE') {
    if (photo.user_id !== userId) return json({ message: 'You can only remove your own photos' }, { status: 403 });
    const media = await env.DB.prepare('DELETE FROM media WHERE id = ? RETURNING r2_key').bind(photo.media_id).first<{ r2_key: string }>();
    if (media) await wipe(media.r2_key, env);
    return json({ ok: true });
  }
  if (phaseOf(plan) !== 'revealed') return notFound();
  const { liked } = await request.json() as { liked?: boolean };
  await env.DB.prepare(liked ? 'INSERT OR IGNORE INTO moment_likes (photo_id, user_id) VALUES (?, ?)' : 'DELETE FROM moment_likes WHERE photo_id = ? AND user_id = ?')
    .bind(photoId, userId).run();
  return json({ ok: true });
}

// What is worth showing on the main screen: cameras open now, and photos that just came out.
async function activeMoments(userId: string, origin: string, env: Env): Promise<Response> {
  const now = new Date().toISOString(), recent = new Date(Date.now() - 48 * 3600_000).toISOString();
  const { results } = await env.DB.prepare(
    `SELECT q.*, c.name AS circle_name,
       (SELECT COUNT(*) FROM moment_photos WHERE plan_id = q.id) AS photos,
       (SELECT media_id FROM moment_photos WHERE plan_id = q.id ORDER BY created_at LIMIT 1) AS first
     FROM (${PLAN_WITH_COUNTS} WHERE p.opens_at <= ?2 AND p.reveals_at > ?3
       AND p.circle_id IN (SELECT circle_id FROM circle_members WHERE user_id = ?1)) q
     JOIN circles c ON c.id = q.circle_id ORDER BY q.reveals_at DESC LIMIT 10`
  ).bind(userId, now, recent).all<MomentPlan & { circle_name: string; photos: number; first: string | null }>();
  const live = results.map(row => ({ row, phase: phaseOf(row) }))
    .filter(({ row, phase }) => phase === 'open' || (phase === 'revealed' && row.photos > 0));
  return json(await Promise.all(live.map(async ({ row, phase }) => ({
    id: row.id, title: row.title, circleId: row.circle_id, circleName: row.circle_name, phase, photoCount: row.photos, revealsAt: row.reveals_at,
    coverUri: phase === 'revealed' && row.first ? await mediaUrl(row.first, origin, env) : undefined,
  }))));
}

// Runs every few minutes: tells each circle when its camera opens and when its photos come out.
async function announceMoments(env: Env): Promise<void> {
  const now = new Date().toISOString();
  const { results } = await env.DB.prepare(
    `${PLAN_WITH_COUNTS} WHERE (p.announced = 0 AND p.opens_at <= ?1) OR (p.announced = 1 AND p.reveals_at <= ?1) LIMIT 100`
  ).bind(now).all<MomentPlan>();
  for (const plan of results) {
    const phase = phaseOf(plan);
    if (phase === 'waiting') continue; // not enough people yet, and it is still the day
    const photos = await env.DB.prepare('SELECT COUNT(*) AS n FROM moment_photos WHERE plan_id = ?').bind(plan.id).first<{ n: number }>();
    // Claim it first, so two overlapping runs can never announce twice.
    const claimed = await env.DB.prepare('UPDATE plans SET announced = ?1 WHERE id = ?2 AND announced < ?1')
      .bind(phase === 'open' ? 1 : 2, plan.id).run();
    if (!claimed.meta.changes || phase === 'missed' || (phase === 'revealed' && !photos?.n)) continue;
    const sender = plan.created_by && await isCircleMember(plan.circle_id, plan.created_by, env) ? plan.created_by
      : (await env.DB.prepare('SELECT user_id FROM circle_members WHERE circle_id = ? ORDER BY joined_at LIMIT 1').bind(plan.circle_id).first<{ user_id: string }>())?.user_id;
    if (!sender) continue;
    const text = phase === 'open' ? `The camera is open for ${plan.title}` : `The photos from ${plan.title} are out`;
    await postNotice(env, plan.circle_id, sender, text, plan.id);
    const circle = await env.DB.prepare('SELECT name FROM circles WHERE id = ?').bind(plan.circle_id).first<{ name: string }>();
    await notifyCircleMembers(env, plan.circle_id, '', circle?.name ?? 'Choomi', text);
  }
}

async function rsvpPlan(request: Request, planId: string, userId: string, env: Env): Promise<Response> {
  const body = await request.json() as { status?: 'in' | 'out' | 'maybe' };
  const status = body.status;
  if (!['in', 'out', 'maybe'].includes(status ?? '')) return badRequest('status must be in, out, or maybe');

  // Verify user is member of the circle this plan belongs to
  const plan = await env.DB.prepare('SELECT circle_id FROM plans WHERE id = ?')
    .bind(planId).first<{ circle_id: string }>();
  if (!plan) return notFound();

  const isMember = await env.DB.prepare(
    'SELECT 1 FROM circle_members WHERE circle_id = ? AND user_id = ?'
  ).bind(plan.circle_id, userId).first();
  if (!isMember) return unauthorized();

  if (status === 'in') {
    await env.DB.prepare(
      'INSERT OR IGNORE INTO plan_members (plan_id, user_id) VALUES (?, ?)'
    ).bind(planId, userId).run();
  } else {
    await env.DB.prepare('DELETE FROM plan_members WHERE plan_id = ? AND user_id = ?')
      .bind(planId, userId).run();
  }

  await env.DB.prepare(
    `INSERT INTO plan_rsvps (plan_id, user_id, status, updated_at)
     VALUES (?, ?, ?, CURRENT_TIMESTAMP)
     ON CONFLICT(plan_id, user_id) DO UPDATE SET status = excluded.status, updated_at = excluded.updated_at`
  ).bind(planId, userId, status).run();

  return json({ ok: true, status });
}

async function getPlanRsvps(planId: string, userId: string, origin: string, env: Env): Promise<Response> {
  const plan = await env.DB.prepare('SELECT circle_id FROM plans WHERE id = ?')
    .bind(planId).first<{ circle_id: string }>();
  if (!plan) return notFound();

  const isMember = await env.DB.prepare(
    'SELECT 1 FROM circle_members WHERE circle_id = ? AND user_id = ?'
  ).bind(plan.circle_id, userId).first();
  if (!isMember) return unauthorized();

  const { results } = await env.DB.prepare(
    `SELECT pr.user_id, pr.status, ${PERSON.name} AS name, ${PERSON.initials} AS initials,
       ${PERSON.gradient} AS gradient_index, ${PERSON.avatar} AS avatar_id, ${PERSON.photo} AS photo_media_id
     FROM plan_rsvps pr JOIN users u ON u.id = pr.user_id JOIN plans p ON p.id = pr.plan_id
     ${identity('pr.user_id', 'p.circle_id')}
     WHERE pr.plan_id = ?`
  ).bind(planId).all<{ photo_media_id: string | null }>();
  return json(await Promise.all(results.map(async ({ photo_media_id, ...rsvp }) => ({
    ...rsvp, photoUri: photo_media_id ? await mediaUrl(photo_media_id, origin, env) : null,
  }))));
}

// ─── Media handlers ───────────────────────────────────────────────────────────

// What a file really is, from its first bytes. Phones often send photos and recordings labelled as an unknown file.
function sniff(b: Uint8Array): string | null {
  const text = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (text(0, 8) === '\x89PNG\r\n\x1a\n') return 'image/png';
  if (text(0, 4) === 'GIF8') return 'image/gif';
  if (text(0, 4) === 'RIFF') return text(8, 12) === 'WEBP' ? 'image/webp' : text(8, 12) === 'WAVE' ? 'audio/wav' : null;
  if (text(4, 8) === 'ftyp') return /^(hei|hev|mif1|msf1)/.test(text(8, 12)) ? 'image/heic' : /^(M4A|mp4|isom|iso|3gp|dash)/.test(text(8, 12)) ? 'audio/mp4' : null;
  if (text(0, 4) === 'OggS') return 'audio/ogg';
  if (b[0] === 0xff && (b[1] & 0xf6) === 0xf0) return 'audio/aac';
  if (text(0, 3) === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)) return 'audio/mpeg';
  return null;
}
const UPLOADABLE = /^(image\/(jpeg|jpg|png|webp|gif|heic|heif)|audio\/[\w.+-]+)$/;

async function uploadMedia(request: Request, userId: string, env: Env, ctx: ExecutionContext): Promise<Response> {
  let contentType = (request.headers.get('Content-Type') ?? '').split(';')[0].trim().toLowerCase();
  const circleId    = request.headers.get('X-Circle-Id');
  if (circleId && !await isCircleMember(circleId, userId, env)) return unauthorized();
  const size = Number(request.headers.get('Content-Length'));
  if (!size) return json({ message: 'File size is required' }, { status: 411 });
  if (size > 15 * 1024 * 1024) return json({ message: 'Files can be up to 15 MB' }, { status: 413 });
  let file: ReadableStream | ArrayBuffer | null = request.body;
  if (!UPLOADABLE.test(contentType)) {
    file = await request.arrayBuffer();
    contentType = sniff(new Uint8Array(file, 0, Math.min(16, file.byteLength))) ?? '';
    if (!contentType) return badRequest('Only photos and voice notes can be uploaded');
  }
  const extension   = contentType.split('/')[1].replace(/[^a-z0-9]/g, '');
  const id          = crypto.randomUUID();
  const key         = `${circleId ? `circles/${circleId}` : `users/${userId}`}/${id}.${extension}`;

  await env.MEDIA.put(key, file, { httpMetadata: { contentType } });
  await env.DB.prepare(
    `INSERT INTO media (id, owner_user_id, circle_id, r2_key, content_type, size_bytes) VALUES (?, ?, ?, ?, ?, ?)`
  ).bind(id, userId, circleId, key, contentType, Number(request.headers.get('Content-Length')) || null).run();

  if (contentType.startsWith('image/')) ctx.waitUntil(makeCopies(id, key, env));
  return json({ id, key }, { status: 201 });
}

async function getMedia(id: string, userId: string | null, url: URL, env: Env): Promise<Response> {
  const send = (body: ReadableStream | ArrayBuffer, type: string) => new Response(body, {
    headers: {
      'Content-Type': type,
      'Cache-Control': 'private, max-age=86400',
      'X-Content-Type-Options': 'nosniff',
      'Access-Control-Allow-Origin': '*',
    },
  });
  const signed = await mediaLinkIsValid(id, url, env);
  const asked = url.searchParams.get('size') ?? '', size = Object.hasOwn(SIZES, asked) ? asked : null;
  if (signed && size) {
    const made = await copy(id, size, env);
    if (made) return send(made.body, typeOf(size));
  }
  const media = await env.DB.prepare('SELECT r2_key, content_type, circle_id, owner_user_id FROM media WHERE id = ?')
    .bind(id).first<{ r2_key: string; content_type: string; circle_id: string | null; owner_user_id: string }>();
  if (!media) return notFound();

  const allowed = signed
    || (userId !== null && (media.owner_user_id === userId
      || (media.circle_id !== null && await isCircleMember(media.circle_id, userId, env) && !await isSealed(id, env))));
  if (!allowed) return notFound();

  if (size && media.content_type.startsWith('image/')) {
    const made = await smaller(id, media.r2_key, size, env);
    if (made) return send(made, typeOf(size));
  }
  const file = await env.MEDIA.get(media.r2_key);
  return file ? send(file.body, media.content_type) : notFound();
}

// ─── Router ───────────────────────────────────────────────────────────────────

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    // When the web app shares this address, the API lives under /api so the two never clash.
    const full = new URL(request.url);
    if (full.pathname.startsWith('/api/')) {
      full.pathname = full.pathname.slice(4);
      return handle(new Request(full, request), { ...env, BASE_PATH: '/api' }, ctx);
    }
    const shared = full.pathname.match(/^\/p\/([^/]+)\/?$/);
    if (shared) return request.method === 'GET' || request.method === 'HEAD' ? outsidePage(shared[1], full.origin, { ...env, BASE_PATH: '/api' }) : notFound();
    return handle(request, env, ctx);
  },

  async scheduled(_event: ScheduledController, env: Env): Promise<void> {
    await announceMoments(env);
    await clearStories(env);
    await clearGhosts(env);
  },
};

async function handle(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const url    = new URL(request.url);
  const path   = url.pathname.replace(/\/+$/, '') || '/';
  const method = request.method;

  if (method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  try {
    // ── Public ──────────────────────────────────────────────────────────────
    if (method === 'GET'  && path === '/health')          return json({ ok: true, email: canEmail(env) });
    if (!secretIsUsable(env)) {
      console.error('JWT_SECRET is missing, too short, or the old public value');
      return json({ message: 'Server is not set up yet' }, { status: 503 });
    }
    if (method === 'POST' && (path.startsWith('/auth/') || path === '/users/me/password' || path === '/users/me/delete') && env.AUTH_LIMIT) {
      // Slows down anyone guessing passwords or making accounts in bulk.
      const { success } = await env.AUTH_LIMIT.limit({ key: request.headers.get('CF-Connecting-IP') ?? 'local' });
      if (!success) return json({ message: 'Too many tries. Wait a minute, then try again.' }, { status: 429 });
    }
    if (method === 'POST' && path === '/auth/register')   return await register(request, env);
    if (method === 'POST' && path === '/auth/login')      return await login(request, env);
    if (method === 'POST' && path === '/auth/forgot')     return await forgotPassword(request, env, ctx);
    if (method === 'POST' && path === '/auth/reset')      return await reset(request, env);

    // ── Public invite join (still needs auth to actually join) ──────────────
    const inviteMatch = path.match(/^\/invite\/([^/]+)$/);
    if (method === 'GET' && (path === '/auth/username' || inviteMatch)) {
      if (env.AUTH_LIMIT && !(await env.AUTH_LIMIT.limit({ key: `look:${request.headers.get('CF-Connecting-IP') ?? 'local'}` })).success)
        return json({ message: 'Too many tries. Wait a minute, then try again.' }, { status: 429 });
      return inviteMatch ? await previewInvite(inviteMatch[1], await authenticate(request, env), url.origin, env) : await usernameIsFree(url, env);
    }

    // ── Auth-required routes ─────────────────────────────────────────────────
    const userId = await authenticate(request, env);

    // These two carry their own proof (a ticket or a signed link).
    const socketMatch = path.match(/^\/circles\/([^/]+)\/socket$/);
    if (method === 'GET' && socketMatch) return await openSocket(request, socketMatch[1], url, env);
    const mediaMatch = path.match(/^\/media\/([^/]+)$/);
    if (method === 'GET' && mediaMatch) return await getMedia(mediaMatch[1], userId, url, env);

    if (method === 'GET'   && path === '/users/me')       return userId ? await getMe(userId, url.origin, env) : unauthorized();
    if (method === 'PATCH' && path === '/users/me')       return userId ? await updateMe(request, userId, env) : unauthorized();
    if (method === 'PATCH' && path === '/users/me/push-token') return userId ? await updatePushToken(request, userId, env) : unauthorized();
    if (method === 'GET'   && path === '/users/search')   return userId ? await searchUsers(url, userId, env) : unauthorized();
    if (method === 'GET'   && path === '/users/check-username') return userId ? await checkUsername(url, userId, env) : unauthorized();

    if (!userId) return unauthorized();

    if (await hiddenCircle(path, env)) return notFound();
    const direct = await directRoutes(request, path, userId, url.origin, env, ctx);
    if (direct) return direct;

    // Invite join
    if (method === 'POST' && inviteMatch)                 return await joinByInvite(inviteMatch[1], userId, env);

    if (method === 'POST' && path === '/users/me/password') return await changePassword(request, userId, env);
    if (method === 'POST' && path === '/users/me/delete') return await deleteAccount(request, userId, env);
    if (method === 'GET'  && path === '/blocks')          return await listBlocks(userId, env);
    if (method === 'POST' && path === '/blocks')          return await blockUser(request, userId, env);
    if (method === 'POST' && path === '/reports')         return await reportUser(request, userId, env);
    const unblockMatch = path.match(/^\/blocks\/([^/]+)$/);
    if (method === 'DELETE' && unblockMatch) {
      await env.DB.prepare('DELETE FROM blocks WHERE blocker_id = ? AND blocked_id = ?').bind(userId, unblockMatch[1]).run();
      return json({ ok: true });
    }
    const profileMatch = path.match(/^\/circles\/([^/]+)\/me$/);
    if (profileMatch && method === 'POST')   return await setCircleProfile(request, profileMatch[1], userId, url.origin, env);
    if (profileMatch && method === 'DELETE') return await clearCircleProfile(profileMatch[1], userId, url.origin, env);
    const removeMatch = path.match(/^\/circles\/([^/]+)\/members\/([^/]+)$/);
    if (removeMatch && method === 'DELETE')  return await removeMember(removeMatch[1], removeMatch[2], userId, env);
    if (removeMatch && method === 'PATCH')   return await setModerator(request, removeMatch[1], removeMatch[2], userId, env);
    if (method === 'GET' && path === '/invites')          return await listInvites(userId, env);
    const answerMatch = path.match(/^\/invites\/([^/]+)\/(accept|decline)$/);
    if (method === 'POST' && answerMatch)                 return await answerInvite(answerMatch[1], answerMatch[2], userId, env);

    const shared = await publicRoutes(request, path, url, userId, env, ctx) ?? await social(request, path, url, userId, env, ctx);
    if (shared) return shared;

    const card = await starRoutes(request, path, userId, url.origin, env);
    if (card) return card;

    // Messages
    const reactMatch = path.match(/^\/messages\/([^/]+)\/reaction$/);
    if (method === 'POST' && reactMatch)                  return await react(request, reactMatch[1], userId, env);
    const momentMatch = path.match(/^\/plans\/([^/]+)\/(moment|photos)$/);
    if (momentMatch && method === 'GET' && momentMatch[2] === 'moment')   return await getMoment(momentMatch[1], userId, url.origin, env);
    if (momentMatch && method === 'POST' && momentMatch[2] === 'photos')  return await addMomentPhoto(request, momentMatch[1], userId, env);
    const photoMatch = path.match(/^\/moment-photos\/([^/]+)(\/like)?$/);
    if (photoMatch && (photoMatch[2] ? method === 'POST' : method === 'DELETE')) return await momentPhotoAction(request, photoMatch[1], userId, env);
    const songMatch = path.match(/^\/plans\/([^/]+)\/song$/);
    if (songMatch && (method === 'PUT' || method === 'DELETE')) return await planSong(request, songMatch[1], userId, env);
    if (method === 'GET' && path === '/links')            return await linkInfo(url, userId, env);
    if (method === 'GET' && path === '/moments/active')   return await activeMoments(userId, url.origin, env);
    const planMatch = path.match(/^\/plans\/([^/]+)$/);
    if (planMatch && method === 'DELETE')                 return await deletePlan(planMatch[1], userId, env);
    const messageMatch = path.match(/^\/messages\/([^/]+)$/);
    if (method === 'DELETE' && messageMatch)              return await deleteMessage(messageMatch[1], userId, env);

    const readMatch = path.match(/^\/circles\/([^/]+)\/read$/);
    if (method === 'POST' && readMatch)                   return await markRead(request, readMatch[1], userId, env);

    const ticketMatch = path.match(/^\/circles\/([^/]+)\/socket-ticket$/);
    if (method === 'POST' && ticketMatch) {
      if (!await isCircleMember(ticketMatch[1], userId, env)) return unauthorized();
      return json({ ticket: await signJwt({ sub: userId, use: 'socket', circle: ticketMatch[1] }, env.JWT_SECRET, 60) });
    }

    // Circles
    if (method === 'GET'  && path === '/circles')         return await listCircles(userId, url.origin, env);
    if (method === 'POST' && path === '/circles')         return await createCircle(request, userId, env);

    const circleMatch = path.match(/^\/circles\/([^/]+)$/);
    const circMsgMatch = path.match(/^\/circles\/([^/]+)\/messages$/);
    const circPlanMatch = path.match(/^\/circles\/([^/]+)\/plans$/);
    const circMemberMatch = path.match(/^\/circles\/([^/]+)\/members$/);

    if (circleMatch) {
      const cid = circleMatch[1];
      if (method === 'GET')    return await getCircle(cid, userId, url.origin, env);
      if (method === 'PATCH')  return await setCover(request, cid, userId, url.origin, env);
      if (method === 'DELETE') return await deleteCircle(cid, userId, env);
    }
    if (circMsgMatch) {
      const cid = circMsgMatch[1];
      if (method === 'GET')  return await listMessages(cid, userId, url, env);
      if (method === 'POST') return await sendMessage(request, cid, userId, env, ctx);
    }
    if (circPlanMatch) {
      const cid = circPlanMatch[1];
      if (method === 'GET')  return await listPlans(cid, userId, url.origin, env);
      if (method === 'POST') return await createPlan(request, cid, userId, env, ctx);
    }
    if (circMemberMatch) {
      const cid = circMemberMatch[1];
      if (method === 'POST') return await addMember(request, cid, userId, env);
    }

    // Plans
    const planRsvpMatch = path.match(/^\/plans\/([^/]+)\/rsvp$/);
    const planRsvpGetMatch = path.match(/^\/plans\/([^/]+)\/rsvps$/);
    if (planRsvpMatch) {
      if (method === 'POST') return await rsvpPlan(request, planRsvpMatch[1], userId, env);
    }
    if (planRsvpGetMatch) {
      if (method === 'GET') return await getPlanRsvps(planRsvpGetMatch[1], userId, url.origin, env);
    }

    // Media
    if (method === 'POST' && path === '/media')           return await uploadMedia(request, userId, env, ctx);

    return notFound();
  } catch (err) {
    console.error(err);
    return json({ message: 'Internal server error' }, { status: 500 });
  }
}
