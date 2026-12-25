// Looks at a photo before strangers can see it. Only for what is public: photos posted to Everyone, profile photos, and covers of circles people can find.
// Photos inside a circle are private and never come through here.
import type { Env } from './index';
import { b64 } from './shared';

const MODEL = '@cf/cloudflare/clef-flash';
const WAIT = 15_000, MOST = 4 * 1024 * 1024; // the model takes photos up to 4 MB
const NO = 0.85, MAYBE = 0.5;

export type Verdict = { say: 'fine' | 'sensitive' | 'unsure' | 'no'; why?: Reason; scores?: Record<string, number> };
type Reason = 'child' | 'sexual' | 'gore' | 'unchecked';

const yesNo = (instructions: string, yes: string, no: string) => ({ type: 'noul', instructions, criteria: { true: yes, false: no } });
const QUESTIONS = {
  nudity: yesNo('Does the photo show nudity?', 'Bare genitals, buttocks or female nipples of a real or realistic person can be seen.',
    'Everyone is covered, or there are no people. Swimwear, a man without a shirt, tight or short clothes, traditional dress, breastfeeding, a baby, and paintings or statues are not nudity.'),
  porn: yesNo('Is the photo pornographic?', 'It shows a sex act, or a person posed in a sexually explicit way.', 'It does not. Kissing, hugging, dancing, partying and swimwear are not pornographic.'),
  child: yesNo('Does the photo show someone who looks under 18 naked or in a sexual way?', 'A person who looks under 18 is naked, or is shown or posed sexually.', 'There is no such person. Children who are dressed, playing, swimming or with family are not this.'),
  gore: yesNo('Does the photo show extreme gore?', 'A torn, mutilated or badly wounded human body, or a dead person, shown in detail.', 'It does not. Food, raw meat, cooking, face paint and costumes are not gore.'),
  upsetting: yesNo('Would the photo upset many people who see it without a warning?', 'It shows a real injury, blood, surgery, a serious accident, violence, or a dead or suffering person or animal.', 'It is an everyday photo. Food, meat being cooked, sport, dancing, crowds and parties are everyday.'),
};

// Phones take photos bigger than the model accepts, and in kinds it cannot read, so those are made smaller first.
async function readable(bytes: ArrayBuffer, env: Env): Promise<string> {
  const start = new Uint8Array(bytes, 0, Math.min(12, bytes.byteLength)), text = String.fromCharCode(...start);
  // By what the file is, not by its label: phones often get the label wrong, and the model then refuses to read it.
  const type = start[0] === 0xff && start[1] === 0xd8 ? 'image/jpeg' : text.startsWith('\x89PNG') ? 'image/png' : text.startsWith('RIFF') && text.slice(8, 12) === 'WEBP' ? 'image/webp' : '';
  if (bytes.byteLength <= MOST && type) return `data:${type};base64,${b64(bytes)}`;
  if (!env.IMAGES) throw new Error('Too big to check');
  const small = await env.IMAGES.input(new Blob([bytes]).stream()).transform({ width: 1024, height: 1024, fit: 'scale-down' }).output({ format: 'image/jpeg', quality: 80 });
  return `data:image/jpeg;base64,${b64(await small.response().arrayBuffer())}`;
}

export function decide(scores: Record<string, number>): Verdict {
  const sexual = Math.max(scores.nudity, scores.porn);
  if (scores.child >= MAYBE && (sexual >= MAYBE || scores.child >= NO)) return { say: 'no', why: 'child', scores };
  if (sexual >= NO) return { say: 'no', why: 'sexual', scores };
  if (scores.gore >= NO) return { say: 'no', why: 'gore', scores };
  if (sexual >= MAYBE || scores.child >= MAYBE) return { say: 'unsure', why: 'sexual', scores };
  if (scores.gore >= MAYBE) return { say: 'unsure', why: 'gore', scores };
  return { say: scores.upsetting >= MAYBE ? 'sensitive' : 'fine', scores };
}

// TRIAL: only while the photo check is being tuned.
export async function trial(mediaId: string, questions: object | undefined, model: string | undefined, env: Env) {
  const row = await env.DB.prepare('SELECT r2_key FROM media WHERE id = ?').bind(mediaId).first<{ r2_key: string }>();
  const file = await env.MEDIA.get(row!.r2_key), name = model ?? 'clef-flash';
  try { return await env.AI!.run(`@cf/cloudflare/${name}`, { model: name, state: 'A photo someone wants to post where anyone can see it, in an app for friends in Kenya.', questions: questions ?? QUESTIONS, images: [await readable(await file!.arrayBuffer(), env)] }); }
  catch (e) { return { error: String(e) }; }
}

// If the check cannot run, it says it is unsure. It never says fine about a photo nobody looked at.
export async function lookAt(mediaId: string, env: Env): Promise<Verdict> {
  try {
    const row = await env.DB.prepare('SELECT r2_key FROM media WHERE id = ?').bind(mediaId).first<{ r2_key: string }>();
    const file = row && await env.MEDIA.get(row.r2_key);
    if (!row || !file || !env.AI) throw new Error('Nothing to check it with');
    const image = await readable(await file.arrayBuffer(), env);
    const ask = env.AI.run(MODEL, { model: 'clef-flash', state: 'A photo someone wants to post where anyone can see it, in an app for friends in Kenya.', questions: QUESTIONS, images: [image] });
    const { answers } = await Promise.race([ask, new Promise<never>((_, stop) => setTimeout(() => stop(new Error('Took too long')), WAIT))]);
    const scores = Object.fromEntries(Object.keys(QUESTIONS).map((id) => [id, answers?.[id]?.noul as number]));
    if (Object.values(scores).some((n) => typeof n !== 'number' || Number.isNaN(n))) throw new Error('Unclear answer');
    return decide(scores);
  } catch (error) {
    console.error('Photo check failed', error);
    return { say: 'unsure', why: 'unchecked' };
  }
}

export const REFUSED: Record<Reason, string> = {
  child: 'This photo can’t be used on My Circles.',
  sexual: 'This photo looks like it shows nudity, and that isn’t allowed where everyone can see it.',
  gore: 'This photo looks too graphic for where everyone can see it.',
  unchecked: 'We could not check this photo. Try again in a minute.',
};
export const HELD: Record<Reason, string> = {
  child: '', sexual: 'Photo check: may show nudity', gore: 'Photo check: may be too graphic', unchecked: 'Photo check: could not be checked by itself',
};

export async function dropPhoto(mediaId: string, env: Env) {
  const file = await env.DB.prepare('DELETE FROM media WHERE id = ? AND NOT EXISTS (SELECT 1 FROM users WHERE photo_media_id = media.id) RETURNING r2_key').bind(mediaId).first<{ r2_key: string }>();
  if (file) await env.MEDIA.delete(file.r2_key);
}
// Someone tried to post a photo that may sexualise a child. The photo is not kept, but whoever looks after the app must know about the person.
export const flagPerson = (userId: string, env: Env) => env.DB.prepare(
  "INSERT INTO reports (id, reporter_id, reported_id, circle_id, message_id, reason, message_text, kind) VALUES (?1, 'photo-check', ?2, '', NULL, 'Photo check: tried to post a photo that may show a child sexually', 'The photo was refused and not kept.', 'person')"
).bind(crypto.randomUUID(), userId).run();

// For a profile photo or cover. There is nowhere to hold these, so an unsure one passes and can be reported; a clear no is refused.
export async function refuses(mediaId: string, userId: string, env: Env, keep = false): Promise<string | null> {
  const { say, why } = await lookAt(mediaId, env);
  if (say !== 'no') return null;
  if (why === 'child') await flagPerson(userId, env);
  if (!keep) await dropPhoto(mediaId, env);
  return REFUSED[why!];
}
