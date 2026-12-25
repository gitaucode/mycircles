// Runs at the end of every website build on Cloudflare and sends the same version to the phone app.
// It needs one secret among the build variables there, EXPO_TOKEN. Without it, or if sending fails, the website still goes out.
// "[build]" in a commit message also starts a full new app build, for when the app itself needs a new part.
const { execFileSync, spawnSync } = require('child_process');

const git = (...args) => { try { return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return ''; } };
const say = (text) => console.log(`[phones] ${text}`);
const eas = (...args) => spawnSync('npx', ['--yes', 'eas-cli@latest', ...args, '--non-interactive'], { stdio: 'inherit', timeout: 9 * 60_000, env: { ...process.env, EAS_BUILD_NO_EXPO_GO_WARNING: 'true' } }).status === 0;

const branch = process.env.WORKERS_CI_BRANCH;
if (!process.env.EXPO_TOKEN) say('EXPO_TOKEN is not set, so nothing was sent.');
else if (branch !== 'redesign') say(`Only the redesign branch is sent, and this is ${branch || 'not a Cloudflare build'}.`);
else {
  const message = git('log', '-1', '--format=%B') || 'Update', title = message.split('\n')[0].slice(0, 200);
  const changed = git('diff', '--name-only', 'HEAD~1', 'HEAD').split('\n').filter(Boolean);
  const onlyServer = changed.length > 0 && changed.every((file) => /^(api|public)\/|\.md$/.test(file));
  if (onlyServer) say('Only the server or website changed, so phones have nothing to download.');
  // Its files go in their own folder, because dist holds the finished website.
  else say(eas('update', '--channel', 'preview', '--environment', 'preview', '--platform', 'android', '--input-dir', '.phones', '--message', title) ? 'Sent.' : 'NOT sent. See the lines above.');
  if (message.includes('[build]')) say(eas('build', '--platform', 'android', '--profile', 'preview', '--no-wait') ? 'New app build started.' : 'The app build did NOT start.');
}
