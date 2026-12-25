import { router } from 'expo-router';
import type { ImagePickerAsset } from 'expo-image-picker';
import type { Side } from './feedSide';

// A photo on its way to the new post page. Taken once, so the next post starts empty.
let waiting: ImagePickerAsset | null = null;
export const takePhoto = () => { const photo = waiting; waiting = null; return photo; };

// Opens the new post page from anywhere. It is for everyone unless it starts in a circle or on the circles side of the feed.
export function startPost({ side, circle, photo }: { side?: Side; circle?: string; photo?: ImagePickerAsset } = {}) {
  waiting = photo ?? null;
  router.push({ pathname: '/modal/new-post', params: { side: circle ? 'circles' : side ?? 'everyone', ...(circle ? { circle } : {}) } });
}
