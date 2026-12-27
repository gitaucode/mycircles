// The page a shared link opens, for people without Choomi. Only a public post that is up, will stay up, and whose author allows it.
import type { Env } from './index';
import { linkIn, savedLinks } from './links';
import { mediaUrl } from './shared';

type Row = { id: string; text: string | null; media_id: string | null; sensitive: number; created_at: string; repost_of: string | null; name: string; username: string; initials: string; photo_id: string | null; comments: number; likes: number };
const find = (id: string, env: Env) => env.DB.prepare(
  `SELECT p.id, p.text, p.media_id, p.sensitive, p.created_at, p.repost_of, u.name, u.username, u.initials, u.photo_media_id AS photo_id,
     (SELECT COUNT(*) FROM post_comments c WHERE c.post_id = p.id AND c.hidden = 0) AS comments, (SELECT COUNT(*) FROM post_reactions r WHERE r.post_id = p.id) AS likes
   FROM posts p JOIN users u ON u.id = p.user_id WHERE p.id = ? AND p.hidden = 0 AND p.held = 0 AND p.expires_at IS NULL AND u.outside = 1 AND u.password_hash IS NOT NULL`
).bind(id).first<Row>();

const safe = (words: string) => words.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const MARK = '<svg viewBox="0 0 172 104" width="46" height="28" aria-hidden="true"><circle cx="52" cy="52" r="50" fill="#FF86B0"/><circle cx="120" cy="52" r="50" fill="#FFC24B"/><g fill="#15131A"><ellipse cx="58" cy="42" rx="7" ry="9.5"/><ellipse cx="114" cy="42" rx="7" ry="9.5"/></g><path d="M60 64q26 24 52 0" fill="none" stroke="#15131A" stroke-width="8" stroke-linecap="round"/></svg>';
const CSS = `:root{color-scheme:light dark;--back:#F6F3FB;--card:#fff;--text:#15131A;--soft:#6A6672;--line:#E7E2EE}@media(prefers-color-scheme:dark){:root{--back:#0F0E12;--card:#1D1B21;--text:#fff;--soft:#A9A5B2;--line:#2C2932}}
*{box-sizing:border-box;margin:0}body{background:var(--back);color:var(--text);font:17px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;padding:18px 16px 40px}main{max-width:520px;margin:auto;display:grid;gap:18px}
header{display:flex;align-items:center;gap:9px;font-weight:650;font-size:20px;letter-spacing:-.4px}article,.in{background:var(--card);border-radius:26px;overflow:hidden}.in{border:1px solid var(--line);border-radius:20px;margin:0 14px 14px}
.who{display:flex;align-items:center;gap:11px;padding:15px 16px}.who b{display:block;line-height:1.25}.who span{color:var(--soft);font-size:14px}.face{width:44px;height:44px;border-radius:50%;object-fit:cover;background:#FFD9E5;color:#7A2847;display:grid;place-items:center;font-weight:600;font-size:16px;flex:none}
p.say{padding:0 16px 15px;font-size:19px;white-space:pre-wrap;overflow-wrap:anywhere}img.pic{display:block;width:100%;max-height:78vh;object-fit:cover}.veil{padding:44px 20px;text-align:center;background:#1D1B21;color:#fff}.link{display:block;margin:0 16px 16px;padding:13px 15px;border-radius:16px;border:1px solid var(--line);color:inherit;text-decoration:none;overflow-wrap:anywhere}
.count{padding:12px 16px 15px;color:var(--soft);font-size:15px}.go{display:block;text-align:center;padding:16px;border-radius:30px;background:var(--text);color:var(--back);font-weight:600;text-decoration:none}.say2{text-align:center;color:var(--soft);font-size:15px}.end{text-align:center;padding:60px 10px 20px;display:grid;gap:10px}h1{font-size:26px;letter-spacing:-.7px;line-height:1.2}`;

function page(title: string, about: string, body: string, status: number, head = ''): Response {
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safe(title)}</title><meta name="robots" content="noindex"><meta name="description" content="${safe(about)}">
<meta property="og:site_name" content="Choomi"><meta property="og:type" content="article"><meta property="og:title" content="${safe(title)}"><meta property="og:description" content="${safe(about)}">${head}<link rel="icon" href="/favicon.ico"><style>${CSS}</style></head>
<body><main><header>${MARK}Choomi</header>${body}</main></body></html>`, { status, headers: {
    'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  } });
}
const many = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

async function inside(post: Row, origin: string, api: string, env: Env): Promise<{ html: string; words: string; picture?: string }> {
  const raw = linkIn(post.text), link = raw ? (await savedLinks([raw], env)).get(raw) : undefined;
  const words = (raw ? post.text!.replace(raw, '').replace(/\s{2,}/g, ' ').trim() : post.text) ?? '';
  const sized = async (id: string, size: string) => `${await mediaUrl(id, api, env)}&size=${size}`;
  const picture = post.media_id && !post.sensitive ? await sized(post.media_id, 'm') : undefined;
  const face = post.photo_id ? `<img class="face" alt="" src="${safe(await sized(post.photo_id, 's'))}">` : `<div class="face">${safe(post.initials)}</div>`;
  return { words: words || link?.title || (post.media_id ? 'A photo' : ''), picture, html:
    `<div class="who">${face}<div><b>${safe(post.name)}</b><span>${safe(post.username)}, ${new Date(post.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</span></div></div>
${words ? `<p class="say">${safe(words)}</p>` : ''}${picture ? `<img class="pic" alt="Photo from ${safe(post.name)}" src="${safe(picture)}">` : post.media_id ? '<div class="veil">Sensitive photo. Open Choomi to see it.</div>' : ''}
${raw ? `<a class="link" rel="noopener nofollow" href="${safe(link?.url ?? raw)}">${safe(link ? `${link.title}${link.by ? `, ${link.by}` : ''}` : raw)}</a>` : ''}` };
}

export async function outsidePage(id: string, origin: string, env: Env): Promise<Response> {
  const api = `${origin}`;
  let post = /^[\w-]{1,60}$/.test(id) ? await find(id, env) : null;
  if (post?.repost_of && !post.text) post = await find(post.repost_of, env); // a bare repost is just its original
  if (!post) {
    return page('Choomi', 'Share your life. Keep your people close.', `<div class="end"><h1>This post isn’t here</h1><p class="say2">It was deleted, or it can only be seen inside Choomi.</p></div><a class="go" href="/">Open Choomi</a>`, 404);
  }
  const top = await inside(post, origin, `${api}`, env), quoted = post.repost_of ? await find(post.repost_of, env) : null, low = quoted && await inside(quoted, origin, api, env);
  const picture = top.picture ?? low?.picture ?? `${origin}/welcome/img/share.jpg`;
  const counts = [post.likes ? many(post.likes, 'reaction') : '', post.comments ? many(post.comments, 'comment') : ''].filter(Boolean).join(', ');
  return page(`${post.name} on Choomi`, top.words.slice(0, 200) || 'See this post on Choomi',
    `<article>${top.html}${post.repost_of ? `<div class="in">${low ? low.html : '<div class="who"><span>This post isn’t here any more</span></div>'}</div>` : ''}${counts ? `<div class="count">${counts}</div>` : ''}</article>
<a class="go" href="/post/${post.id}">Open in Choomi</a><p class="say2">Choomi is where you share your life and keep your people close.</p>`, 200,
    `<meta property="og:image" content="${safe(picture)}"><meta name="twitter:card" content="summary_large_image">`);
}
