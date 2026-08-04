# My Circles

My Circles is an Expo Router mobile app for private groups to chat, share memories, make plans and keep lightweight group activity in one place.

## Stack

- Expo SDK 56 and React Native
- Expo Router
- Cloudflare Workers API
- Cloudflare D1 for relational data
- Cloudflare R2 for uploaded media
- EAS Build for Android and iOS builds

## Local app setup

```bash
npm install
cp .env.example .env
npm start
```

Set `EXPO_PUBLIC_API_URL` in `.env` to the Worker URL. Android emulators cannot reach a host machine through `localhost`; use the machine's LAN address or a tunnel when required.

## Local API setup

```bash
cd api
npm install
cp .dev.vars.example .dev.vars
npm run db:migrate:local
npm run dev
```

Use a long random value for `JWT_SECRET` in `api/.dev.vars`.

## Production deployment

Store the Worker secret outside source control:

```bash
cd api
npx wrangler secret put JWT_SECRET
npm run db:migrate:remote
npm run deploy
```

After changing Expo config plugins, create a new development or production binary. JavaScript reloads alone do not apply native plugin changes.

```bash
eas build --platform android --profile development
```

## Checks

```bash
npm run typecheck
npm run api:typecheck
```

## Current implementation notes

- Push token registration runs after login and registration but does not block authentication when notification permission or network access is unavailable.
- Profile updates support name, username, bio, preset avatar and custom photo URI fields.
- Username availability is validated by the Worker and excludes the currently authenticated user.
- The Worker requires a production `JWT_SECRET` configured with Wrangler secrets.
