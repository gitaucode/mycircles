import type { ImagePickerAsset } from 'expo-image-picker';

// A photo picked on the feed, on its way to the new post page. Taken once, so the next post starts empty.
let waiting: ImagePickerAsset | null = null;
export const sendPhoto = (photo: ImagePickerAsset) => { waiting = photo; };
export const takePhoto = () => { const photo = waiting; waiting = null; return photo; };
