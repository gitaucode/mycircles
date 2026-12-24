// Cloudflare redirects forever on asset addresses that contain "@" (as in node_modules/@expo),
// which silently drops the fonts and icons. Rename those folders and every mention of them.
const fs = require('fs');
const path = require('path');
const dist = path.join(__dirname, '..', 'dist');

let renamed = 0;
(function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    let full = path.join(dir, entry.name);
    if (entry.name.startsWith('@')) {
      const next = path.join(dir, `_${entry.name.slice(1)}`);
      fs.renameSync(full, next);
      full = next;
      renamed++;
    }
    walk(full);
  }
})(path.join(dist, 'assets'));

(function rewrite(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) rewrite(full);
    else if (/\.(js|css|html|json)$/.test(entry.name)) {
      const before = fs.readFileSync(full, 'utf8');
      const after = before.replace(/\/assets\/[^"'`)\s]*@[^"'`)\s]*/g, (url) => url.replace(/\/@/g, '/_'));
      if (after !== before) fs.writeFileSync(full, after);
      if (/["'`]\/assets\/[^"'`)\s]*\/@/.test(after)) throw new Error(`Still has an "@" asset address: ${full}`);
    }
  }
})(dist);
console.log(`Renamed ${renamed} asset folders`);
