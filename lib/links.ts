import { Linking } from 'react-native';

import { SITE } from '../constants/server';

export function openPrivacy() { Linking.openURL(`${SITE}/welcome/privacy/`).catch(() => {}); }
export function openRules() { Linking.openURL(`${SITE}/welcome/rules/`).catch(() => {}); }
