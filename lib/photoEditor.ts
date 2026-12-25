import { Platform } from 'react-native';
import { router } from 'expo-router';
import { requireOptionalNativeModule } from 'expo';

// What the frames can fill in by themselves. Anything missing is left for the person to type, or left off.
export type Know = { circle?: string; who?: string; title?: string; place?: string; when?: string; time?: string };
export type Edited = { uri: string; width: number; height: number; mimeType: string };
type Job = { photos: string[]; know: Know; tab?: 'filters' | 'frames'; finish: (photo: Edited | null) => void };

let job: Job | null = null;
export const currentJob = () => job;
// Opens the editor over the page you are on, and gives back the finished picture, or nothing if they left.
export const editPhoto = (photos: string[], know: Know, tab?: Job['tab']) => new Promise<Edited | null>((resolve) => {
  const mine: Job = { photos, know, tab, finish: (photo) => { if (job === mine) job = null; resolve(photo); } };
  job = mine;
  router.push('/modal/edit-photo');
});

// The page can open any picture once it is written out as text.
export async function asText(uri: string): Promise<string> {
  const response = await fetch(uri);
  if (!response.ok && response.status) throw new Error('That photo would not open');
  const blob = await response.blob();
  const text = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(new Error('That photo would not open'));
    reader.readAsDataURL(blob);
  });
  return `data:image/jpeg;base64,${text.slice(text.indexOf(',') + 1)}`; // Android mislabels photos; the browser looks at the picture itself
}
export async function asFile(text: string): Promise<string> {
  if (Platform.OS === 'web') return URL.createObjectURL(await (await fetch(text)).blob());
  const { File, Paths } = require('expo-file-system') as typeof import('expo-file-system');
  const file = new File(Paths.cache, `edited-${Date.now()}.jpg`);
  file.write(text.slice(text.indexOf(',') + 1), { encoding: 'base64' });
  return file.uri;
}

// Sending a picture to another app needs a part that older installs of the app do not have.
export const canSend = Platform.OS !== 'web' && Boolean(requireOptionalNativeModule('ExpoSharing'));
export async function sendOut(uri: string) {
  const { shareAsync } = require('expo-sharing') as typeof import('expo-sharing');
  await shareAsync(uri, { mimeType: 'image/jpeg', dialogTitle: 'Send your picture' });
}
