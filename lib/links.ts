import { Linking } from 'react-native';

const SITE = (process.env.EXPO_PUBLIC_INVITE_URL ?? 'https://my-circles-test.stephen-gitau.workers.dev').replace(/\/+$/, '');

export function openPrivacy() { Linking.openURL(`${SITE}/welcome/privacy/`).catch(() => {}); }
