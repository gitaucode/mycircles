import { router } from 'expo-router';
import type { ImagePickerAsset } from 'expo-image-picker';
import { setFeedSide, Side } from './feedSide';

// A photo on its way to the post box in the feed. Taken once, so the next post starts empty.
let waiting: ImagePickerAsset | null = null;
export const takePhoto = () => { const photo = waiting; waiting = null; return photo; };

// Goes to the feed with the post box open, from anywhere in the app. With a circle, the post starts out for that circle alone.
export function startPost({ circle, photo }: { circle?: string; photo?: ImagePickerAsset } = {}) {
  const side: Side = circle ? 'circles' : 'everyone';
  waiting = photo ?? null;
  setFeedSide(side);
  if (router.canDismiss()) router.dismissAll(); // back out of whatever is open on top of the tabs
  router.navigate({ pathname: '/(tabs)/home', params: { side, circle: circle ?? '', at: String(Date.now()), write: 'yes' } });
}
