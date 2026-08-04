import app from './index';

interface Env {
  DB: D1Database;
  MEDIA: R2Bucket;
  JWT_SECRET: string;
}

type UserRow = {
  id: string;
  name: string;
  username: string;
  email: string | null;
  initials: string;
  avatar_gradient_index: number;
  avatar_id: string | null;
  photo_uri: string | null;
  bio: string | null;
};

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,PATCH,DELETE,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type,Authorization,X-Circle-Id',
};

function json(data: unknown, init: ResponseInit = {}) {
  return new Response(JSON.stringify(data), {
    ...init,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...corsHeaders,
      ...(init.headers as Record<string, string> | undefined),
    },
  });
}

function b64urlDecode(value: string): Uint8Array {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(padded.padEnd(padded.length + (4 - padded.length % 4) % 4, '='));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

async function authenticate(request: Request, env: Env): Promise<string | null> {
  const authorization = request.headers.get('Authorization') ?? '';
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
  const [header, payload, signature] = token.split('.');
  if (!header || !payload || !signature) return null;

  try {
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(env.JWT_SECRET),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify'],
    );
    const valid = await crypto.subtle.verify(
      'HMAC',
      key,
      b64urlDecode(signature),
      new TextEncoder().encode(`${header}.${payload}`),
    );
    if (!valid) return null;

    const parsed = JSON.parse(new TextDecoder().decode(b64urlDecode(payload))) as { sub?: string; exp?: number };
    if (!parsed.sub || (parsed.exp && parsed.exp < Math.floor(Date.now() / 1000))) return null;
    return parsed.sub;
  } catch {
    return null;
  }
}

function mapUser(user: UserRow) {
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    email: user.email,
    initials: user.initials,
    gradientIndex: user.avatar_gradient_index,
    avatarId: user.avatar_id,
    photoUri: user.photo_uri,
    bio: user.bio,
  };
}

async function getUser(userId: string, env: Env): Promise<Response> {
  const user = await env.DB.prepare(
    `SELECT id, name, username, email, initials, avatar_gradient_index,
            avatar_id, photo_uri, bio
     FROM users WHERE id = ?`,
  ).bind(userId).first<UserRow>();

  return user ? json(mapUser(user)) : json({ message: 'Not found' }, { status: 404 });
}

async function checkUsername(url: URL, userId: string, env: Env): Promise<Response> {
  const username = (url.searchParams.get('username') ?? '').trim().toLowerCase().replace(/^@/, '');
  if (!/^[a-z0-9_]{3,20}$/.test(username)) return json({ available: false });

  const existing = await env.DB.prepare(
    'SELECT id FROM users WHERE username = ? AND id != ?',
  ).bind(`@${username}`, userId).first<{ id: string }>();

  return json({ available: !existing });
}

async function updateUser(request: Request, userId: string, env: Env): Promise<Response> {
  const body = await request.json() as {
    name?: string;
    username?: string;
    bio?: string;
    avatarId?: string | null;
    photoUri?: string | null;
  };

  const updates: string[] = [];
  const values: unknown[] = [];

  if (body.name !== undefined) {
    const name = body.name.trim();
    if (!name) return json({ message: 'Name is required' }, { status: 400 });
    updates.push('name = ?', 'initials = ?');
    values.push(name, name.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase());
  }

  if (body.username !== undefined) {
    const username = body.username.trim().toLowerCase().replace(/^@/, '');
    if (!/^[a-z0-9_]{3,20}$/.test(username)) {
      return json({ message: 'Username must be 3-20 letters, numbers, or underscores' }, { status: 400 });
    }
    const existing = await env.DB.prepare(
      'SELECT id FROM users WHERE username = ? AND id != ?',
    ).bind(`@${username}`, userId).first<{ id: string }>();
    if (existing) return json({ message: 'Username already taken' }, { status: 409 });
    updates.push('username = ?');
    values.push(`@${username}`);
  }

  if (body.bio !== undefined) {
    const bio = body.bio.trim();
    if (bio.length > 160) return json({ message: 'Bio must be 160 characters or fewer' }, { status: 400 });
    updates.push('bio = ?');
    values.push(bio || null);
  }

  if (body.avatarId !== undefined) {
    updates.push('avatar_id = ?');
    values.push(body.avatarId || null);
  }

  if (body.photoUri !== undefined) {
    updates.push('photo_uri = ?');
    values.push(body.photoUri || null);
  }

  if (updates.length === 0) return json({ message: 'Nothing to update' }, { status: 400 });

  values.push(userId);
  await env.DB.prepare(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`).bind(...values).run();
  return getUser(userId, env);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    if (request.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

    if (
      path !== '/users/me' &&
      path !== '/users/check-username'
    ) {
      return app.fetch(request, env);
    }

    const userId = await authenticate(request, env);
    if (!userId) return json({ message: 'Unauthorized' }, { status: 401 });

    try {
      if (request.method === 'GET' && path === '/users/me') return getUser(userId, env);
      if (request.method === 'PATCH' && path === '/users/me') return updateUser(request, userId, env);
      if (request.method === 'GET' && path === '/users/check-username') return checkUsername(url, userId, env);
      return json({ message: 'Not found' }, { status: 404 });
    } catch (error) {
      console.error(error);
      return json({ message: 'Internal server error' }, { status: 500 });
    }
  },
};
