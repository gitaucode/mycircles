// Photos are kept as they were uploaded, plus smaller copies made the first time someone needs one.
// Phones show dozens at once, and full-size ones fill their memory until some come up blank.
import type { Env } from './index';

export const SIZES: Record<string, { width: number; height?: number }> = { s: { width: 360, height: 360 }, m: { width: 1080 }, o: { width: 1080 } };
// `o` is for link previews outside the app. Some of those only read JPEG.
export const typeOf = (size: string) => (size === 'o' ? 'image/jpeg' as const : 'image/webp' as const);
// Named by the photo alone, so a signed link finds its copy without asking the database first.
const copyOf = (id: string, size: string) => `small/${id}@${size}.webp`;
const idIn = (key: string) => key.split('/').pop()!.split('.')[0];
export const copy = (id: string, size: string, env: Env) => env.MEDIA.get(copyOf(id, size));

export async function smaller(id: string, key: string, size: string, env: Env): Promise<ArrayBuffer | null> {
  if (!env.IMAGES) return null;
  const file = await env.MEDIA.get(key);
  if (!file) return null;
  try {
    // The small one is for faces and thumbnails, so its short side is what must stay sharp.
    const made = await env.IMAGES.input(file.body).transform({ ...SIZES[size], fit: size === 's' ? 'cover' : 'scale-down' }).output({ format: typeOf(size), quality: 80 });
    const bytes = await made.response().arrayBuffer();
    await env.MEDIA.put(copyOf(id, size), bytes, { httpMetadata: { contentType: typeOf(size) } });
    // Deleted while the copy was being made: it must not outlive the photo.
    if (!await env.DB.prepare('SELECT 1 FROM media WHERE id = ?').bind(id).first()) await wipe(key, env);
    return bytes;
  } catch (error) {
    console.error('Could not make a smaller copy', error);
    return null;
  }
}

// The only way a file is deleted, so its copies always go with it.
export async function wipe(keys: string | string[], env: Env) {
  const all = [keys].flat().flatMap((key) => [key, ...Object.keys(SIZES).map((size) => copyOf(idIn(key), size))]);
  for (let i = 0; i < all.length; i += 1000) await env.MEDIA.delete(all.slice(i, i + 1000));
}

// Made as soon as a photo arrives, so the first person to see it does not wait.
export const makeCopies = (id: string, key: string, env: Env) => Promise.all(['s', 'm'].map((size) => smaller(id, key, size, env)));
