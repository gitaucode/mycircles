// Where the app finds its server and website. A build or command can point it somewhere else,
// but it always has an address, so an over-the-air update can never leave the app without one.
const HOME = 'https://my-circles-test.stephen-gitau.workers.dev';
export const SITE = (process.env.EXPO_PUBLIC_INVITE_URL || HOME).replace(/\/+$/, '');
export const API_URL = (process.env.EXPO_PUBLIC_API_URL || `${HOME}/api`).replace(/\/+$/, '');
