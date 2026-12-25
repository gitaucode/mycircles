// The photo editor. One page, shown inside the app and on the web. It never talks to the server:
// the app hands it a photo and gets a finished picture back.
const $ = (id) => document.getElementById(id);
const native = window.ReactNativeWebView;
const tell = (message) => (native ? native.postMessage(JSON.stringify(message)) : parent !== window && parent.postMessage(message, location.origin));
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); for (const [k, v] of Object.entries(props.set ?? {})) n.setAttribute(k, v); n.append(...kids); return n; };

const view = $('view'), stage = $('stage'), pen = view.getContext('2d');
const S = { photos: [], filter: 'none', level: 1, frame: null, color: {}, words: {}, slots: {}, stickers: [], chosen: null, tab: 'filters', know: {}, changed: false };
let hits = [], place = { x: 0, y: 0, k: 1 };

// ── Filters ──────────────────────────────────────────────────────────────────
// contrast, brightness, colour, warmth, lift (faded blacks), a tint for darks and one for lights, corners, grain.
const FILTERS = [
  ['none', 'Normal'], ['jua', 'Jua', { con: 1.06, sat: 1.12, warm: 14, light: [255, 206, 130, 0.13] }],
  ['jioni', 'Jioni', { con: 1.04, sat: 1.05, warm: 8, dark: [92, 34, 110, 0.2], light: [255, 168, 104, 0.16] }],
  ['usiku', 'Usiku', { con: 1.16, sat: 0.92, warm: -5, dark: [6, 52, 74, 0.3], light: [255, 214, 160, 0.1], corners: 0.34 }],
  ['film', 'Film', { con: 0.96, sat: 0.84, warm: 5, lift: 20, dark: [28, 60, 48, 0.16], light: [255, 238, 206, 0.12], grain: 13 }],
  ['zamani', 'Zamani', { con: 0.92, sat: 0.72, warm: 17, lift: 30, dark: [90, 36, 26, 0.2], light: [255, 226, 168, 0.2], corners: 0.26, grain: 17 }],
  ['safi', 'Safi', { con: 1.09, sat: 1.06, warm: -9, bright: 5, light: [224, 240, 255, 0.09] }], ['pop', 'Pop', { con: 1.13, sat: 1.36 }],
  ['mono', 'Mono', { con: 1.16, sat: 0, bright: 5 }], ['noir', 'Noir', { con: 1.36, sat: 0, corners: 0.4, grain: 15 }],
];
const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
function filtered(src, id) {
  const f = FILTERS.find((x) => x[0] === id)?.[2]; if (!f) return src;
  const { width: w, height: h } = src, out = canvasOf(w, h), c = out.getContext('2d', { willReadFrequently: true });
  c.drawImage(src, 0, 0);
  const image = c.getImageData(0, 0, w, h), d = image.data, { con = 1, sat = 1, warm = 0, bright = 0, lift = 0, dark, light, corners = 0, grain = 0 } = f;
  const curve = [warm, 0, -warm].map((shift) => Uint8ClampedArray.from({ length: 256 }, (_, i) => { const v = (i - 128) * con + 128 + bright + shift * Math.sin((i / 255) * Math.PI); return lift + (v * (255 - lift)) / 255; }));
  let seed = 7; const mx = w / 2, my = h / 2, far = mx * mx + my * my;
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    let r = curve[0][d[i]], g = curve[1][d[i + 1]], b = curve[2][d[i + 2]];
    const l = r * 0.299 + g * 0.587 + b * 0.114;
    r = l + (r - l) * sat; g = l + (g - l) * sat; b = l + (b - l) * sat;
    const up = l / 255, low = 1 - up;
    if (dark) { const a = dark[3] * low; r += (dark[0] - r) * a; g += (dark[1] - g) * a; b += (dark[2] - b) * a; }
    if (light) { const a = light[3] * up; r += (light[0] - r) * a; g += (light[1] - g) * a; b += (light[2] - b) * a; }
    let more = 0; if (grain) { seed = (seed * 16807) % 2147483647; more = (seed / 2147483647 - 0.5) * grain; }
    let k = 1; if (corners) { const q = ((x - mx) * (x - mx) + (y - my) * (y - my)) / far; k = 1 - corners * q * q; }
    d[i] = r * k + more; d[i + 1] = g * k + more; d[i + 2] = b * k + more;
  }
  c.putImageData(image, 0, 0);
  return out;
}
const kept = new WeakMap(); // each photo remembers its last few looks
function look(photo, id) {
  if (id === 'none') return photo;
  let mine = kept.get(photo); if (!mine) kept.set(photo, (mine = new Map()));
  if (!mine.has(id)) { if (mine.size > 2) mine.delete(mine.keys().next().value); mine.set(id, filtered(photo, id)); }
  return mine.get(id);
}

// ── Drawing ──────────────────────────────────────────────────────────────────
const frame = () => FRAMES.find((f) => f.id === S.frame);
const size = () => { const f = frame(), p = S.photos[0]; return f ? [1080, 1350] : [1080, p ? (1080 * p.height) / p.width : 1350]; };
const slotOf = (f, i) => ((S.slots[f.id] ??= [])[i] ??= { x: 0, y: 0, z: i >= S.photos.length ? [1, 1.3, 1.12, 1.45, 1.06, 1.22][i % 6] : 1 });
const wordsOf = (f) => (S.words[f.id] ??= Object.fromEntries(Object.entries(f.fields(S.know)).map(([k, v]) => [k, v[1] ?? ''])));

// Covers the box, moved and zoomed as the person left it, and never far enough to show an edge.
function cover(c, photo, x, y, w, h, slot = { x: 0, y: 0, z: 1 }) {
  const k = Math.max(w / photo.width, h / photo.height) * slot.z, pw = photo.width * k, ph = photo.height * k;
  slot.x = Math.max(-(pw - w) / 2, Math.min((pw - w) / 2, slot.x)); slot.y = Math.max(-(ph - h) / 2, Math.min((ph - h) / 2, slot.y));
  c.drawImage(photo, x + (w - pw) / 2 + slot.x, y + (h - ph) / 2 + slot.y, pw, ph);
}
function shown(c, photo, id, draw) {
  draw(photo); if (id === 'none') return;
  c.save(); c.globalAlpha = S.level; draw(look(photo, id)); c.restore();
}
const face = (o, px) => `${o.font && o.font !== 'Geist' ? (o.font === 'Caprasimo' ? 400 : 900) : o.weight ?? 900} ${px}px ${o.font ?? 'Geist'}`;
function fit(c, text, o) {
  let px = o.size; const wide = (n) => { c.font = face(o, n); if ('letterSpacing' in c) c.letterSpacing = `${(o.track ?? 0) * n}px`; return c.measureText(text).width; };
  let width = wide(px); if (o.max && width > o.max) { px *= o.max / width; width = wide(px); }
  if ('letterSpacing' in c) c.letterSpacing = '0px';
  return { px, width };
}
function paint(c, scale, f, { edit = false, found = null, fast = false } = {}) {
  const base = c.getTransform().inverse(), local = () => base.multiply(c.getTransform());
  const [W, H] = size(), list = S.photos; let id = S.filter;
  if (!f) { shown(c, list[0], id, (img) => c.drawImage(img, 0, 0, W, H)); return; }
  if (f.mono && id === 'none') id = 'mono';
  const words = wordsOf(f), fields = f.fields(S.know);
  const value = (key) => words[key] || (edit ? fields[key][2] ?? '' : '');
  const inside = (path, draw) => { c.save(); c.clip(path); draw(); c.restore(); };
  c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  f.draw(c, f.colors[S.color[f.id] ?? 0], {
    scale, value, has: (key) => Boolean(value(key)),
    measure: (text, o) => fit(c, text, o),
    photo(i, path) {
      const s = f.slots[i], [x, y] = s.turn ? [0, 0] : [s.x, s.y], photo = list[i % list.length];
      inside(path, () => shown(c, photo, fast ? 'none' : id, (img) => cover(c, img, x, y, s.w, s.h, slotOf(f, i))));
      found?.push({ slot: i, m: local(), x, y, w: s.w, h: s.h });
    },
    again: (i, path, x, y, w, h) => inside(path, () => shown(c, list[i % list.length], fast ? 'none' : id, (img) => cover(c, img, x, y, w, h))),
    text(key, x, y, o) {
      const ghost = !words[key]; let lines = o.lines ?? [value(key)]; if (!lines.join('')) return;
      if (o.up) lines = lines.map((l) => l.toUpperCase());
      c.save(); c.fillStyle = o.ink; c.globalAlpha *= (o.alpha ?? 1) * (ghost ? 0.45 : 1); c.textAlign = o.align ?? 'left';
      const sizes = lines.map((l) => fit(c, l, o)), least = Math.min(...sizes.map((s) => s.px));
      const step = (o.step ?? 1) < 3 ? (o.step ?? 1) * least : o.step; let wide = 0;
      lines.forEach((line, i) => {
        const px = o.same ? least : sizes[i].px, yy = y + i * step; c.font = face(o, px);
        if (o.spread && line.length > 1) {
          const letters = [...line], widths = letters.map((l) => c.measureText(l).width), gap = Math.min(px, (o.max - widths.reduce((a, b) => a + b, 0)) / (letters.length - 1)); let xx = x;
          letters.forEach((l, n) => { c.fillText(l, xx, yy); xx += widths[n] + gap; }); wide = o.max;
        } else { if ('letterSpacing' in c) c.letterSpacing = `${(o.track ?? 0) * px}px`; c.fillText(line, x, yy); wide = Math.max(wide, c.measureText(line).width); if ('letterSpacing' in c) c.letterSpacing = '0px'; }
      });
      c.restore();
      const left = o.align === 'center' ? x - wide / 2 : o.align === 'right' ? x - wide : x;
      found?.push({ key, m: local(), x: left - 12, y: y - least * 0.85 - 10, w: wide + 24, h: least + (lines.length - 1) * step + 20 });
    },
  });
}

const dark = (hex) => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114) < 150; };
const LETTERS = { plain: ['Bold', { size: 96, font: 'Geist' }], label: ['Label', { size: 80, font: 'Geist' }], wide: ['Wide', { size: 78, font: 'Unbounded' }], soft: ['Soft', { size: 100, font: 'Caprasimo' }], tall: ['Tall', { size: 130, font: 'Shoulders' }] };
function wrap(text) { // short lines, so words stay big
  return text.split('\n').flatMap((line) => line.split(/\s+/).reduce((all, word) => { const last = all[all.length - 1]; if (last && `${last} ${word}`.length <= 16) all[all.length - 1] = `${last} ${word}`; else all.push(word); return all; }, []));
}
function drawSticker(c, s) {
  c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  if (s.kind === 'emoji') { c.font = '190px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; c.fillStyle = '#fff'; c.textBaseline = 'middle'; c.fillText(s.text, 0, 12); return [220, 220]; }
  if (s.kind === 'words') {
    const o = LETTERS[s.style][1], lines = wrap(s.text), step = o.size * (s.style === 'label' ? 1.28 : 1.04); c.font = face(o, o.size);
    const wide = Math.max(...lines.map((l) => c.measureText(l).width)), top = (-(lines.length - 1) * step) / 2;
    lines.forEach((line, i) => {
      const y = top + i * step;
      if (s.style === 'label') { const w = c.measureText(line).width + 52; c.fillStyle = s.ink; c.fill(box(-w / 2, y - step / 2 - 2, w, step + 4, 22)); c.fillStyle = dark(s.ink) ? '#fff' : '#0F0E12'; }
      else { c.fillStyle = s.ink; c.shadowColor = dark(s.ink) ? 'transparent' : 'rgba(0,0,0,.38)'; c.shadowBlur = 16 * (s.sharp ?? 1); }
      c.fillText(line, 0, y + o.size * 0.35);
    });
    return [wide + 56, lines.length * step + 14];
  }
  const second = s.ink2 && dark(s.ink2) !== dark(s.ink) ? s.ink2 : dark(s.ink) ? '#FFFFFF' : '#0F0E12';
  return ART[s.kind].draw(c, s.text, s.ink, second);
}
function everything(c, scale, opts) {
  c.save(); c.scale(scale, scale); paint(c, scale, frame(), opts);
  for (const s of S.stickers) { c.save(); c.translate(s.x, s.y); c.rotate(s.turn); c.scale(s.z, s.z); s.sharp = scale; [s.w, s.h] = drawSticker(c, s); c.restore(); }
  c.restore();
}

let due = 0;
const redraw = () => { due ||= requestAnimationFrame(show); };
function show() {
  due = 0; if (!S.photos.length) return;
  const [W, H] = size(), bw = stage.clientWidth - 24, bh = stage.clientHeight - 12, k = Math.min(bw / W, bh / H), dpr = Math.min(2, devicePixelRatio || 1);
  place = { k, x: (stage.clientWidth - W * k) / 2, y: (stage.clientHeight - H * k) / 2 };
  const pw = Math.round(W * k * dpr), ph = Math.round(H * k * dpr);
  if (view.width !== pw || view.height !== ph) { view.width = pw; view.height = ph; }
  Object.assign(view.style, { left: `${place.x}px`, top: `${place.y}px`, width: `${W * k}px`, height: `${H * k}px` });
  pen.clearRect(0, 0, pw, ph); hits = []; everything(pen, k * dpr, { edit: true, found: hits });
  const s = S.chosen; $('grip').hidden = !s;
  if (s) { const w = s.w * s.z * k + 14, h = s.h * s.z * k + 14; Object.assign($('grip').style, { width: `${w}px`, height: `${h}px`, left: `${place.x + s.x * k - w / 2}px`, top: `${place.y + s.y * k - h / 2}px`, transform: `rotate(${s.turn}rad)` }); }
}
const change = () => { S.changed = true; redraw(); };

// ── Touch ────────────────────────────────────────────────────────────────────
const fingers = new Map(); let act = null;
const spot = (e) => { const r = stage.getBoundingClientRect(); return { x: (e.clientX - r.left - place.x) / place.k, y: (e.clientY - r.top - place.y) / place.k }; };
const within = (p, x, y, w, h) => p.x >= x && p.x <= x + w && p.y >= y && p.y <= y + h;
const stickerAt = (p) => [...S.stickers].reverse().find((s) => { const dx = p.x - s.x, dy = p.y - s.y, cos = Math.cos(-s.turn), sin = Math.sin(-s.turn), pad = 14 / place.k; return Math.abs(dx * cos - dy * sin) <= (s.w * s.z) / 2 + pad && Math.abs(dx * sin + dy * cos) <= (s.h * s.z) / 2 + pad; });
const hitAt = (p, what) => [...hits].reverse().find((h) => what in h && within(new DOMPoint(p.x, p.y).matrixTransform(h.m.inverse()), h.x, h.y, h.w, h.h));
const pair = () => { const [a, b] = [...fingers.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, far: Math.hypot(a.x - b.x, a.y - b.y) || 1, turn: Math.atan2(b.y - a.y, b.x - a.x) }; };

stage.addEventListener('pointerdown', (e) => {
  if (!S.photos.length || e.target.closest('#bin')) return;
  const p = spot(e); try { stage.setPointerCapture(e.pointerId); } catch { /* already gone */ }
  fingers.set(e.pointerId, p);
  if (fingers.size === 1) {
    const turning = e.target.closest('#turn'), s = turning ? S.chosen : stickerAt(p), slot = s ? null : hitAt(p, 'slot');
    act = { s, was: s && s === S.chosen, slot: slot && slotOf(frame(), slot.slot), from: p, last: p, start: e.timeStamp, moved: false };
    if (turning) act.turning = { far: Math.hypot(p.x - s.x, p.y - s.y) || 1, turn: Math.atan2(p.y - s.y, p.x - s.x), z: s.z, was: s.turn };
    if (s) { S.chosen = s; if (!turning) { S.stickers.splice(S.stickers.indexOf(s), 1); S.stickers.push(s); } redraw(); }
  } else if (fingers.size === 2 && act) { act.moved = true; if (!act.s && S.chosen) act.s = S.chosen; act.two = pair(); const t = act.s ?? act.slot; act.z = t?.z; act.angle = act.s?.turn; }
});
stage.addEventListener('pointermove', (e) => {
  if (!fingers.has(e.pointerId) || !act) return;
  const p = spot(e); fingers.set(e.pointerId, p);
  if (!act.moved && Math.hypot(p.x - act.from.x, p.y - act.from.y) * place.k < 6) return;
  act.moved = true; const t = act.s ?? act.slot; if (!t) return;
  if (act.turning) { const far = Math.hypot(p.x - t.x, p.y - t.y); t.z = Math.max(0.2, Math.min(6, (act.turning.z * far) / act.turning.far)); t.turn = level(act.turning.was + Math.atan2(p.y - t.y, p.x - t.x) - act.turning.turn); }
  else if (fingers.size >= 2 && act.two) {
    const now = pair(); t.x += now.x - (act.mid?.x ?? act.two.x); t.y += now.y - (act.mid?.y ?? act.two.y); act.mid = now;
    t.z = (act.z * now.far) / act.two.far; t.z = act.s ? Math.max(0.2, Math.min(6, t.z)) : Math.max(1, Math.min(4, t.z)); if (act.s) t.turn = level(act.angle + now.turn - act.two.turn);
  } else { t.x += p.x - act.last.x; t.y += p.y - act.last.y; }
  if (act.s) { const [W, H] = size(); t.x = Math.max(0, Math.min(W, t.x)); t.y = Math.max(0, Math.min(H, t.y)); }
  act.last = p; change();
});
const level = (a) => { const q = Math.round(a / (Math.PI / 2)) * (Math.PI / 2); return Math.abs(a - q) < 0.06 ? q : a; }; // settles when it is nearly straight
function lift(e) {
  if (!fingers.delete(e.pointerId) || !act) return;
  if (fingers.size) { act.two = act.mid = null; act.last = [...fingers.values()][0]; return; }
  const a = act; act = null; if (a.moved || a.turning || e.type === 'pointercancel') return;
  if (a.s) { if (a.was && a.s.text && a.s.kind !== 'emoji') editSticker(a.s); return; }
  if (S.chosen) { S.chosen = null; return redraw(); }
  const word = frame() && hitAt(a.from, 'key'); if (word) editField(word.key);
}
stage.addEventListener('pointerup', lift); stage.addEventListener('pointercancel', lift);
stage.addEventListener('wheel', (e) => { const h = !S.chosen && frame() && hitAt(spot(e), 'slot'); const t = S.chosen ?? (h && slotOf(frame(), h.slot)); if (!t) return; e.preventDefault(); t.z = Math.max(S.chosen ? 0.2 : 1, Math.min(4, t.z * (1 - e.deltaY / 800))); change(); }, { passive: false });
$('bin').onclick = () => { S.stickers = S.stickers.filter((s) => s !== S.chosen); S.chosen = null; change(); };

let fading = 0;
function hint(text) { $('hint').textContent = text; $('hint').classList.add('on'); clearTimeout(fading); fading = setTimeout(() => $('hint').classList.remove('on'), 2600); }

// ── Typing ───────────────────────────────────────────────────────────────────
const INKS = ['#FFFFFF', '#0F0E12', '#FF5A3C', '#FFE14A', '#FF4FA3', '#2B4BFF', '#0E9F6E', '#B8FF5C'];
let typing = null;
function type(name, text, { max = 60, lines = 1, hintText = '', style, ink, save }) {
  typing = { save, lines, style, ink }; $('sheetName').textContent = name; $('sheet').hidden = false;
  Object.assign($('input'), { value: text, maxLength: max, placeholder: hintText, rows: lines > 1 ? 2 : 1 }); $('input').setAttribute('aria-label', name);
  extras(); $('input').focus(); $('input').setSelectionRange(text.length, text.length);
}
function extras() {
  $('styles').replaceChildren(...(typing.style ? Object.entries(LETTERS).map(([id, [name]]) => el('button', { className: 'chip', textContent: name, onclick: () => { typing.style = id; extras(); }, set: { role: 'radio', 'aria-checked': typing.style === id } })) : []));
  $('inks').replaceChildren(...(typing.ink ? INKS.map((c) => dot([c], typing.ink === c, 'Colour', () => { typing.ink = c; extras(); })) : []));
}
const shut = () => { $('sheet').hidden = true; $('input').blur(); typing = null; };
$('sheetNo').onclick = shut;
$('sheet').onclick = (e) => { if (e.target.id === 'sheet') $('sheetYes').click(); }; // tapping beside the words is done, like the button
$('ask').onclick = (e) => { if (e.target.id === 'ask') e.currentTarget.hidden = true; };
$('sheetYes').onclick = () => { const t = typing, text = $('input').value.split('\n').slice(0, t.lines).join('\n').trim(); shut(); t.save(text, t); change(); };
$('input').addEventListener('keydown', (e) => { if (e.key === 'Enter' && typing?.lines === 1) { e.preventDefault(); $('sheetYes').click(); } });
function editField(key) {
  const f = frame(), [name, , example, lines = 1] = f.fields(S.know)[key];
  type(name, wordsOf(f)[key], { lines, max: 48, hintText: example ?? '', save: (text) => { wordsOf(f)[key] = text; panel(); } });
}
function editSticker(s) {
  type(s.kind === 'words' ? 'Words' : 'Sticker', s.text, { lines: s.kind === 'words' ? 5 : 1, max: s.kind === 'words' ? 90 : 26, style: s.kind === 'words' ? s.style : null, ink: s.ink,
    save: (text, t) => { if (!text) { S.stickers = S.stickers.filter((x) => x !== s); S.chosen = null; } else Object.assign(s, { text, style: t.style, ink: t.ink }); } });
}
function add(s) {
  const [, H] = size(), n = S.stickers.length % 4, fresh = { x: 540 + (n % 2 ? 70 : -40), y: H * (0.4 + n * 0.08), z: 1, turn: 0, ...s };
  if (S.stickers.length >= 30) return hint('That is plenty of stickers');
  S.stickers.push(fresh); S.chosen = fresh; change(); hint('Drag it, or pull the corner to resize and turn');
}

// ── The tools underneath ─────────────────────────────────────────────────────
function dot(colors, on, name, go) {
  const i = el('i'); i.style.background = colors[1] ? `linear-gradient(135deg, ${colors[0]} 50%, ${colors[1]} 50%)` : colors[0];
  return el('button', { className: 'dot', onclick: go, set: { role: 'radio', 'aria-checked': on, 'aria-label': name } }, i);
}
function thumb(name, on, w, h, draw, go) {
  const c = canvasOf(w * 2, h * 2); c.style.width = `${w}px`; c.style.height = `${h}px`; draw(c.getContext('2d'), c);
  return el('button', { className: 'pick', onclick: go, set: { role: 'radio', 'aria-checked': on, 'aria-label': name } }, c, name);
}
let small = null, looks = {};
function panel() {
  const old = $('panel').querySelector('.row')?.scrollLeft ?? 0, same = $('panel').dataset.tab === S.tab; $('panel').dataset.tab = S.tab;
  document.querySelectorAll('nav button').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === S.tab));
  const row = (...kids) => el('div', { className: 'row' }, ...kids), f = frame();
  let rows = [];
  if (S.tab === 'filters') {
    rows = [row(...FILTERS.map(([id, name]) => thumb(name, S.filter === id, 66, 82, (c, t) => cover(c, (looks[id] ??= filtered(small, id)), 0, 0, t.width, t.height), () => { S.filter = id; S.level = 1; panel(); busy(change); })))];
    const slide = el('input', { type: 'range', min: 10, max: 100, value: S.level * 100, oninput: (e) => { S.level = e.target.value / 100; change(); }, set: { 'aria-label': 'Strength' } });
    rows.push(el('div', { className: 'level' }, ...(S.filter === 'none' ? ['Pick a look for your photo'] : ['Strength', slide])));
  } else if (S.tab === 'frames') {
    const pick = (id) => () => { S.frame = id; S.chosen = null; panel(); busy(change); if (id) hint('Tap any words to change them'); };
    rows = [row(thumb('None', !f, 60, 75, (c, t) => cover(c, small, 0, 0, t.width, t.height), pick(null)),
      ...FRAMES.map((x) => thumb(x.name, f === x, 60, 75, (c, t) => { const k = t.width / 1080; c.scale(k, k); const keep = S.photos; S.photos = keep.map((p, i) => (i ? p : small)); const slots = S.slots; S.slots = {}; try { paint(c, k, x, { edit: true, fast: true }); } finally { S.photos = keep; S.slots = slots; } }, pick(x.id))))];
    if (f) rows.push(row(...f.colors.map((c, i) => dot(c, (S.color[f.id] ?? 0) === i, `Colour ${i + 1}`, () => { S.color[f.id] = i; panel(); change(); })),
      ...(f.many ? [el('button', { className: 'chip', textContent: 'Add photos', onclick: () => tell({ type: 'pick', most: f.many }) })] : []),
      ...Object.entries(f.fields(S.know)).map(([key, [name]]) => el('button', { className: 'chip', textContent: name, onclick: () => editField(key), set: { 'aria-label': `Change ${name.toLowerCase()}` } }))));
    else rows.push(el('div', { className: 'level', textContent: 'Frames fill themselves in. You can change every word.' }));
  } else if (S.tab === 'stickers') {
    rows = [row(...STICKERS(S.know).map(([kind, text, ink, ink2]) => {
      const probe = canvasOf(2, 2).getContext('2d'); probe.textAlign = 'center'; const [w, h] = drawSticker(probe, { kind, text, ink, ink2 }), k = Math.min(56 / h, 130 / w), c = canvasOf((w * k + 6) * 2, 58 * 2);
      c.style.width = `${w * k + 6}px`; c.style.height = '58px'; const d = c.getContext('2d'); d.translate(c.width / 2, c.height / 2 + (kind === 'bubble' ? -4 : 0)); d.scale(k * 1.9, k * 1.9); drawSticker(d, { kind, text, ink, ink2 });
      return el('button', { className: 'art', onclick: () => add({ kind, text, ink, ink2 }), set: { 'aria-label': `Add ${text || { heart: 'a heart', spark: 'a sparkle', loop: 'a circle', arrow: 'an arrow' }[kind]}` } }, c);
    })), row(...EMOJI.map((e) => el('button', { className: 'emoji', textContent: e, onclick: () => add({ kind: 'emoji', text: e }) })))];
  } else {
    rows = [row(...Object.entries(LETTERS).map(([id, [name, o]]) => { const b = el('button', { className: 'chip', textContent: name, onclick: () => newWords(id), set: { 'aria-label': `Add ${name.toLowerCase()} words` } }); b.style.font = face({ ...o }, 20); return b; })),
      el('div', { className: 'level', textContent: 'Pick a style, then type. Tap your words twice to change them.' })];
  }
  $('panel').replaceChildren(...rows); if (same && rows[0].scrollTo) rows[0].scrollLeft = old;
}
const newWords = (style) => type('Words', '', { lines: 5, max: 90, hintText: 'Write something', style, ink: '#FFFFFF', save: (text, t) => { if (text) add({ kind: 'words', text, style: t.style, ink: t.ink }); } });
document.querySelectorAll('nav button').forEach((b) => { b.onclick = () => { S.tab = b.dataset.tab; panel(); }; });
// Heavy work waits one frame, so the tap is felt first.
const busy = (work) => requestAnimationFrame(() => setTimeout(work, 0));

// ── Coming and going ─────────────────────────────────────────────────────────
async function open(src) {
  const img = new Image(); img.src = src; await img.decode();
  const k = Math.min(1, 1700 / Math.max(img.naturalWidth, img.naturalHeight)), c = canvasOf(img.naturalWidth * k, img.naturalHeight * k);
  const d = c.getContext('2d'); d.imageSmoothingQuality = 'high'; d.drawImage(img, 0, 0, c.width, c.height); return c;
}
function learn({ circle, title, place, when, time, who } = {}) {
  const d = when ? new Date(when) : new Date(), day = (o) => d.toLocaleDateString('en-GB', o);
  return { group: Boolean(circle), who: circle || (who || '').replace(/ & friends$/, ''), title: title || '', place: place || '', time: time || '', longDate: day({ day: 'numeric', month: 'long', year: 'numeric' }), date: day({ day: 'numeric', month: 'short' }), day: String(d.getDate()), month: day({ month: 'short' }), weekday: day({ weekday: 'long' }), monthYear: day({ month: 'long', year: 'numeric' }), year: String(d.getFullYear()) };
}
async function start({ photos, know, tab, canSend }) {
  try {
    await Promise.all(['600 20px Geist', '500 20px Geist', '900 20px Geist', '900 20px Unbounded', '900 20px Shoulders', '20px Caprasimo'].map((f) => document.fonts.load(f)));
    S.photos = await Promise.all(photos.map(open)); S.know = learn(know); if (tab) S.tab = tab;
    const p = S.photos[0], k = Math.min(1, 220 / Math.min(p.width, p.height)); small = canvasOf(p.width * k, p.height * k); small.getContext('2d').drawImage(p, 0, 0, small.width, small.height);
    if (tab === 'frames') S.frame = photos.length >= 3 ? 'strip' : 'box';
    $('send').hidden = native ? !canSend : !(navigator.share || 'download' in document.createElement('a'));
    panel(); show(); $('wait').hidden = true; $('wait').className = 'over'; if (S.frame) hint('Tap any words to change them'); tell({ type: 'open' });
  } catch { tell({ type: 'failed' }); }
}
async function more({ photos }) {
  try { S.photos = [...S.photos, ...await Promise.all(photos.map(open))].slice(-6); delete S.slots.strip; panel(); change(); } catch { hint('That photo would not open'); }
}
function finished() {
  const [W, H] = size(), p = S.photos[0], k = frame() ? 1.25 : Math.min(1.6, p.width / 1080, 1920 / H), c = canvasOf(W * k, H * k), d = c.getContext('2d');
  d.fillStyle = '#0F0E12'; d.fillRect(0, 0, c.width, c.height); d.imageSmoothingQuality = 'high'; everything(d, c.width / W, {}); return c;
}
const act2 = (work) => { S.chosen = null; $('wait').hidden = false; redraw(); setTimeout(async () => { try { await work(); } catch { hint('That did not work. Try again.'); } finally { $('wait').hidden = true; } }, 30); };
$('done').onclick = () => { if (!S.changed && !S.frame) return tell({ type: 'close' }); act2(() => { const c = finished(); tell({ type: 'done', image: c.toDataURL('image/jpeg', 0.9), width: c.width, height: c.height }); }); };
$('send').onclick = () => act2(async () => {
  const c = finished();
  if (native) return tell({ type: 'send', image: c.toDataURL('image/jpeg', 0.92) });
  const file = new File([await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.92))], 'my-circles.jpg', { type: 'image/jpeg' });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); } catch (e) { if (e.name !== 'AbortError') throw e; } return; }
  const a = el('a', { href: URL.createObjectURL(file), download: file.name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); hint('Saved to your downloads');
});
const leave = () => (S.changed ? ($('ask').hidden = false) : tell({ type: 'close' }));
$('close').onclick = leave; $('stay').onclick = () => { $('ask').hidden = true; }; $('leave').onclick = () => tell({ type: 'close' });

const heard = (m) => { if (m.type === 'start') start(m); else if (m.type === 'more') more(m); else if (m.type === 'back') { if (!$('sheet').hidden) shut(); else if (!$('ask').hidden) $('ask').hidden = true; else leave(); } };
// Photos come into the app version in pieces, because one huge message can be dropped.
let pieces = ''; window.studio = { piece(text) { pieces += text; }, end() { const whole = pieces; pieces = ''; heard(JSON.parse(whole)); } };
if (!native) addEventListener('message', (e) => { if (e.source === parent && e.origin === location.origin && e.data) heard(e.data); });
addEventListener('resize', redraw);
tell({ type: 'ready' });
