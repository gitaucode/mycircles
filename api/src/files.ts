// Photos are kept as they were uploaded, plus smaller copies made the first time someone needs one.
// Phones show dozens at once, and full-size ones fill their memory until some come up blank.
import type { Env } from './index';

export const SIZES: Record<string, { width: number; height?: number }> = { s: { width: 360, height: 360 }, m: { width: 1080 } };
const copyOf = (key: string, size: string) => `${key}@${size}`;

export async function smaller(id: string, key: string, size: string, env: Env): Promise<ReadableStream | ArrayBuffer | null> {
  const made = await env.MEDIA.get(copyOf(key, size));
  if (made) return made.body;
  if (!env.IMAGES) return null;
  const file = await env.MEDIA.get(key);
  if (!file) return null;
  try {
    // The small one is for faces and thumbnails, so its short side is what must stay sharp.
    const copy = await env.IMAGES.input(file.body).transform({ ...SIZES[size], fit: size === 's' ? 'cover' : 'scale-down' }).output({ format: 'image/jpeg', quality: 82 });
    const bytes = await copy.response().arrayBuffer();
    await env.MEDIA.put(copyOf(key, size), bytes, { httpMetadata: { contentType: 'image/jpeg' } });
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
  const all = [keys].flat().flatMap((key) => [key, ...Object.keys(SIZES).map((size) => copyOf(key, size))]);
  for (let i = 0; i < all.length; i += 1000) await env.MEDIA.delete(all.slice(i, i + 1000));
}
