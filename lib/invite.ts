import { Linking, Platform, Share } from 'react-native';

export const inviteText = (circle: string, link: string) => `Join ${circle} on My Circles, our private group: ${link}`;

export function sendOnWhatsApp(circle: string, link: string) {
  return Linking.openURL(`https://wa.me/?text=${encodeURIComponent(inviteText(circle, link))}`);
}

// Opens the phone's own share menu. Computers often have none, so the link is copied instead.
export async function shareInvite(circle: string, link: string): Promise<'shared' | 'copied'> {
  const nav: any = Platform.OS === 'web' ? navigator : null;
  if (nav && !nav.share) { await nav.clipboard.writeText(link); return 'copied'; }
  await Share.share({ message: inviteText(circle, link) });
  return 'shared';
}
