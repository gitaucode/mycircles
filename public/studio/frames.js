// The six frames and the stickers. Everything is drawn in a space 1080 wide, so it is sharp at any size.
// A frame draws its photos with p.photo(slot, path) and its words with p.text(key, …), and the editor does the rest.
const G = 'Geist', TAU = Math.PI * 2;
const star = (cx, cy, R, r, n, rot = 0) => { const p = new Path2D(); for (let i = 0; i < n * 2; i++) { const a = rot + (i * Math.PI) / n, q = i % 2 ? r : R; p[i ? 'lineTo' : 'moveTo'](cx + q * Math.cos(a), cy + q * Math.sin(a)); } p.closePath(); return p; };
const box = (x, y, w, h, r = 0) => { const p = new Path2D(); const k = Math.min(r, w / 2, h / 2); p.moveTo(x + k, y); p.arcTo(x + w, y, x + w, y + h, k); p.arcTo(x + w, y + h, x, y + h, k); p.arcTo(x, y + h, x, y, k); p.arcTo(x, y, x + w, y, k); p.closePath(); return p; };
const disc = (x, y, r) => { const p = new Path2D(); p.arc(x, y, r, 0, TAU); return p; };
const scallop = (x, y, w, h, nx, ny) => {
  const sx = w / nx / 2, sy = h / ny / 2; let d = `M${x},${y}`;
  for (let i = 0; i < nx; i++) d += `a${sx},${sx} 0 0 1 ${sx * 2},0`; for (let i = 0; i < ny; i++) d += `a${sy},${sy} 0 0 1 0,${sy * 2}`;
  for (let i = 0; i < nx; i++) d += `a${sx},${sx} 0 0 1 ${-sx * 2},0`; for (let i = 0; i < ny; i++) d += `a${sy},${sy} 0 0 1 0,${-sy * 2}`;
  return new Path2D(`${d}Z`);
};
const HEART = new Path2D('M38 68C8 46 2 30 6 18 11 4 30 2 38 17 46 2 65 4 70 18 74 30 68 46 38 68Z');
const at = (c, x, y, deg, draw) => { c.save(); c.translate(x, y); c.rotate((deg * Math.PI) / 180); draw(); c.restore(); };
// The small mark that stays on every frame: the name, with its two circles sharing a smile.
function mark(c, right, y, ink, s = 1) {
  c.save(); c.translate(right, y); c.scale(s, s); c.fillStyle = c.strokeStyle = ink; c.lineWidth = 4; c.textAlign = 'right'; c.font = `600 30px ${G}`;
  const w = c.measureText('mi').width; c.fillText('mi', 0, 0); c.fillText('ch', -w - 39, 0);
  // The two circles as one shape, with the eyes and the smile cut out of it.
  const x = -w - 19.5, y0 = -10.5, r = 11, half = 6.5, a = Math.acos(half / r), face = new Path2D();
  face.arc(x - half, y0, r, a, TAU - a); face.arc(x + half, y0, r, Math.PI + a, Math.PI - a + TAU); face.closePath();
  for (const side of [-1, 1]) { face.moveTo(x + side * 5.5 + 1.5, y0 - 2); face.ellipse(x + side * 5.5, y0 - 2, 1.5, 2.1, 0, 0, TAU); }
  face.moveTo(x + 6.2 * Math.cos(0.3), y0 + 6.2 * Math.sin(0.3)); face.arc(x, y0, 6.2, 0.3, Math.PI - 0.3); face.arc(x, y0, 4.3, Math.PI - 0.3, 0.3, true); face.closePath();
  c.fill(face, 'evenodd'); c.restore();
}
// Two lines of about the same length, or the lines the person typed.
const halves = (text) => {
  if (text.includes('\n')) return text.split('\n').slice(0, 2);
  const words = text.split(/\s+/); if (words.length < 2) return [text];
  let best = [text], gap = 1e9;
  for (let i = 1; i < words.length; i++) { const a = words.slice(0, i).join(' '), b = words.slice(i).join(' '), g = Math.abs(a.length - b.length); if (g < gap) { gap = g; best = [a, b]; } }
  return best;
};

const FRAMES = [
  {
    id: 'box', name: 'The box', slots: [{ x: 84, y: 216, w: 912, h: 836 }],
    colors: [['#FF5A3C', '#FFFFFF', '#0F0E12', '#6B6675', '#FF5A3C'], ['#2B4BFF', '#FFFFFF', '#0F0E12', '#6B6675', '#2B4BFF'], ['#0F0E12', '#26242B', '#FFFFFF', '#B9B6C0', '#FF5A3C'], ['#FF9EC7', '#FFF7EC', '#3A0E27', '#8A5A73', '#E0218A'], ['#0E7C5A', '#FFF4DC', '#0A2B1D', '#5D7567', '#0E7C5A']],
    fields: (k) => ({ name: ['Name', k.who], place: ['Place', k.place, 'Where were you?'], line: ['Caption', k.title || 'Good times', 'Say something'], date: ['Date', k.longDate, 'When?'] }),
    draw(c, [bg, card, ink, sub, love], p) {
      c.fillStyle = bg; c.fillRect(0, 0, 1080, 1350); c.fillStyle = card; c.fill(box(52, 52, 976, 1246, 44));
      p.photo(0, box(84, 216, 912, 836, 26));
      p.again(0, disc(134, 134, 46), 84, 84, 100, 100); c.lineWidth = 6; c.strokeStyle = love; c.stroke(disc(134, 134, 49));
      p.text('name', 208, p.has('place') ? 131 : 150, { size: 46, font: G, ink, max: 770, track: -0.02 });
      p.text('place', 208, 174, { size: 31, weight: 500, ink: sub, max: 770 });
      const line = p.has('line'); if (line) at(c, 84, 1084, 0, () => { c.fillStyle = love; c.fill(HEART); });
      p.text('line', line ? 174 : 84, 1138, { size: 46, ink, max: line ? 822 : 900, track: -0.02 });
      p.text('date', 84, 1230, { size: 33, weight: 500, ink: sub, max: 600 }); mark(c, 996, 1230, ink);
    },
  },
  {
    id: 'party', name: 'Party', slots: [{ x: 40, y: 70, w: 1000, h: 926 }],
    colors: [['#2B4BFF', '#FFE14A', '#2B4BFF', '#FF8AC4', '#FFFFFF'], ['#FF4FA3', '#FFFFFF', '#E0218A', '#FFE14A', '#FFFFFF'], ['#FF5A3C', '#FFF4DC', '#D93A1D', '#7DE0FF', '#FFFFFF'], ['#6C2BD9', '#B8FF5C', '#4A14A6', '#FF8AC4', '#FFFFFF'], ['#0F0E12', '#FF5A3C', '#FFFFFF', '#FFE14A', '#FFFFFF']],
    fields: (k) => ({ title: ['Title', k.title || 'Sherehe', 'Birthday ya…', 2], day: ['Day', k.day, '27'], month: ['Month', k.month, 'Dec'], name: ['Small line', k.who, 'Who?'] }),
    draw(c, [bg, label, ink, burst, light], p) {
      c.fillStyle = bg; c.fillRect(0, 0, 1080, 1350); p.photo(0, scallop(82, 118, 916, 833, 11, 10));
      c.fillStyle = burst; c.fill(star(1000, 960, 120, 56, 9, 0.3));
      if (p.has('day') || p.has('month')) at(c, 916, 136, 10, () => {
        c.fillStyle = label; c.fill(star(0, 0, 150, 78, 11, 0.1));
        p.text('day', 0, 6, { size: 52, font: 'Unbounded', ink, align: 'center', max: 120 }); p.text('month', 0, 38, { size: 27, font: 'Unbounded', ink, align: 'center', max: 116, up: true });
      });
      if (p.has('title')) at(c, 540, 1100, -3, () => {
        const lines = halves(p.value('title').toUpperCase()), big = lines.map((l) => p.measure(l, { size: 88, font: 'Unbounded', max: 770 }));
        lines.forEach((_, i) => { c.fillStyle = label; c.fill(box(-490, -192 + i * 148, big[i].width + 84, 164, 34)); });
        p.text('title', -450, -78, { size: 88, font: 'Unbounded', ink, max: 770, lines, step: 148, up: true });
      });
      p.text('name', 64, 1300, { size: 30, weight: 600, ink: light, max: 620 }); mark(c, 1016, 1300, light);
    },
  },
  {
    id: 'words', name: 'Big words', slots: [{ x: 108, y: 150, w: 864, h: 1010 }],
    colors: [['#0E7C5A', '#FFF4DC'], ['#F5A524', '#FFFFFF'], ['#C8102E', '#FFE3EC'], ['#1B1A1F', '#FF5A3C'], ['#5B3BD6', '#D8FF6B']],
    fields: (k) => ({ title: ['Big words', k.title || 'Good times', 'Rooftop crew', 2], second: ['Second words', k.weekday, 'Saturday, no plan', 2], name: ['Small line', k.who, 'Who?'], place: ['Place and date', [k.place, k.date].filter(Boolean).join(', '), 'Where and when?'] }),
    draw(c, [bg, ink], p) {
      c.fillStyle = bg; c.fillRect(0, 0, 1080, 1350); p.photo(0, box(108, 150, 864, 1010));
      p.text('title', 40, 212, { size: 212, ink, max: 1000, lines: halves(p.value('title')), step: 0.82, track: -0.06, same: true });
      const second = halves(p.value('second')); p.text('second', 1038, second.length > 1 ? 1106 : 1196, { size: 104, ink, align: 'right', max: 800, lines: second, step: 0.87, track: -0.045, same: true });
      p.text('name', 108, 1252, { size: 34, weight: 600, ink, max: 560 }); p.text('place', 108, 1294, { size: 32, weight: 500, ink, max: 600 }); mark(c, 972, 1294, ink);
    },
  },
  {
    id: 'nostalgia', name: 'Nostalgia', slots: [{ x: 150, y: 150, w: 780, h: 924 }],
    colors: [['#C8102E', '#111014', '#FFF1D6'], ['#1746A2', '#0B1330', '#FFF1D6'], ['#E8871E', '#4A1E0B', '#FFF4DC'], ['#0F7A55', '#10231B', '#FFE9A8'], ['#7A2A8C', '#1E0B26', '#FFD9EC']],
    fields: (k) => ({ word: ['Big word', 'Nostalgia', 'Nostalgia'], name: ['Small line', [k.who, k.monthYear].filter(Boolean).join(', '), 'Who and when?'] }),
    draw(c, [A, B, C], p) {
      c.fillStyle = A; c.fillRect(0, 0, 1080, 1350); p.photo(0, box(150, 150, 780, 924));
      const leaf = new Path2D('M0,-9C15,-20 13,-37 0,-43C-13,-37 -15,-20 0,-9Z');
      const flower = (x, y) => at(c, x, y, 0, () => { c.fillStyle = C; c.fill(disc(0, 0, 47)); for (let k = 0; k < 8; k++) { c.fillStyle = k % 2 ? A : B; c.fill(leaf); c.rotate(Math.PI / 4); } c.fillStyle = B; c.fill(disc(0, 0, 8)); });
      const xs = Array.from({ length: 9 }, (_, i) => 75 + i * 116.25), ys = Array.from({ length: 10 }, (_, i) => 75 + i * (1074 / 9));
      xs.forEach((x) => { flower(x, 75); flower(x, 1149); }); ys.slice(1, -1).forEach((y) => { flower(75, y); flower(1005, y); });
      c.fillStyle = C;
      for (let i = 0; i < 8; i++) for (const y of [75, 1149]) at(c, (xs[i] + xs[i + 1]) / 2, y, 0, () => c.fill(new Path2D('M-9,0L0,-26L9,0L0,26Z')));
      for (let i = 0; i < 9; i++) for (const x of [75, 1005]) at(c, x, (ys[i] + ys[i + 1]) / 2, 0, () => c.fill(new Path2D('M0,-9L26,0L0,9L-26,0Z')));
      c.strokeStyle = B; c.lineWidth = 22; c.strokeRect(139, 139, 802, 946);
      c.save(); c.strokeStyle = C; c.lineWidth = 8; c.lineCap = 'round'; c.setLineDash([2, 20]); c.strokeRect(154, 154, 772, 916); c.restore();
      c.fillStyle = B; c.fillRect(0, 1214, 1080, 136); c.fillStyle = C; c.fillRect(0, 1214, 1080, 10);
      p.text('word', 60, 1299, { size: 82, font: 'Unbounded', ink: C, max: 960, up: true, spread: true });
      p.text('name', 60, 1334, { size: 26, weight: 600, ink: C, max: 660 }); mark(c, 1020, 1333, C, 0.85);
    },
  },
  {
    id: 'ticket', name: 'Ticket', slots: [{ x: 122, y: 102, w: 836, h: 770 }],
    colors: [['#FF9EC7', '#FFF7EC', '#1C1230', '#E0218A'], ['#FF5A3C', '#FFF4DC', '#3B120F', '#D93A1D'], ['#7DC8FF', '#FFFFFF', '#0F1C47', '#2B4BFF'], ['#1B1A1F', '#FFD84A', '#1B1A1F', '#C8102E'], ['#B9E86B', '#FFFDF2', '#10231B', '#0E7C5A']],
    fields: (k) => ({ title: ['Title', k.title || 'Movie night', 'Movie night'], sub: ['Under the title', k.group ? 'Admit the whole circle' : 'Admit one', 'Admit…'], date: ['Date', k.date, '27 Dec'], time: ['Time', k.time, '19:30'], third: ['Third label', k.place ? 'Place' : 'Seats', 'Seats'], seats: [k.place ? 'Place' : 'Seats', k.place, 'F4 to F8'], stamp: ['Stamp', 'Tulikuwa hapo', 'Tulikuwa hapo', 2] }),
    draw(c, [bg, paper, ink, stamp], p) {
      c.fillStyle = bg; c.fillRect(0, 0, 1080, 1350);
      c.fillStyle = paper; c.fill(new Path2D('M90,70H990V880A42,42 0 0 0 990,964V1280H90V964A42,42 0 0 0 90,880V70Z')); p.photo(0, box(122, 102, 836, 770));
      c.save(); c.strokeStyle = ink; c.lineWidth = 6; c.lineCap = 'round'; c.setLineDash([0.1, 20]); c.beginPath(); c.moveTo(150, 922); c.lineTo(930, 922); c.stroke(); c.restore();
      p.text('title', 122, 1082, { size: 158, font: 'Shoulders', ink, max: p.has('stamp') ? 590 : 836, up: true });
      p.text('sub', 122, 1144, { size: 33, weight: 600, ink, max: 560 });
      c.globalAlpha = 0.62; c.fillStyle = ink; c.font = `500 27px ${G}`; if (p.has('date')) c.fillText('Date', 122, 1200); if (p.has('time')) c.fillText('Time', 330, 1200); c.globalAlpha = 1;
      if (p.has('seats')) p.text('third', 500, 1200, { size: 27, weight: 500, ink, max: 230, alpha: 0.62 });
      p.text('date', 122, 1242, { size: 35, ink, max: 190 }); p.text('time', 330, 1242, { size: 35, ink, max: 150 }); p.text('seats', 500, 1242, { size: 35, ink, max: p.has('stamp') ? 232 : 450 });
      if (p.has('stamp')) at(c, 850, 1120, -12, () => {
        c.strokeStyle = stamp; c.lineWidth = 8; c.stroke(disc(0, 0, 98)); c.lineWidth = 3; c.stroke(disc(0, 0, 80));
        const lines = halves(p.value('stamp').toUpperCase()); p.text('stamp', 0, lines.length > 1 ? -2 : 14, { size: 44, font: 'Shoulders', ink: stamp, align: 'center', max: 138, lines, step: 40, up: true });
      });
      mark(c, 990, 1322, bg === '#1B1A1F' ? paper : ink, 0.9);
    },
  },
  {
    id: 'strip', name: 'Photo strip', many: 6, mono: true,
    slots: [0, 1, 2, 3, 4, 5].map((i) => ({ x: 0, y: 0, w: 388, h: 326, turn: i < 3 ? { x: 292, y: 637, deg: -3, dx: -194, dy: -569 + (i % 3) * 340 } : { x: 786, y: 661, deg: 2.5, dx: -194, dy: -569 + (i % 3) * 340 } })),
    colors: [['#FFC83D', '#FFFFFF', '#1B1A1F'], ['#FF8AC4', '#FFFFFF', '#3A0E27'], ['#1B1A1F', '#FFF7EC', '#1B1A1F'], ['#8FD0FF', '#FFFFFF', '#0F1C47'], ['#FF5A3C', '#FFF7EC', '#3B120F']],
    fields: (k) => ({ left: ['Left words', `${k.title || 'Good times'}\n${k.year}`, 'Friendsmas 2026', 2], right: ['Right words', k.who, 'Kahawa Fridays', 2] }),
    draw(c, [bg, paper, ink], p) {
      c.fillStyle = bg; c.fillRect(0, 0, 1080, 1350);
      ['left', 'right'].forEach((key, side) => at(c, side ? 786 : 292, side ? 661 : 637, side ? 2.5 : -3, () => {
        c.save(); c.shadowColor = 'rgba(40,20,0,.28)'; c.shadowBlur = 30 * p.scale; c.shadowOffsetY = 14 * p.scale; c.fillStyle = paper; c.fillRect(-220, -595, 440, 1190); c.restore();
        for (let i = 0; i < 3; i++) at(c, -194, -569 + i * 340, 0, () => p.photo(side * 3 + i, box(0, 0, 388, 326)));
        p.text(key, -194, 504, { size: 44, font: 'Caprasimo', ink, max: 388, lines: halves(p.value(key)), step: 50 });
      }));
      mark(c, 1030, 1322, bg === '#1B1A1F' ? paper : ink);
    },
  },
];

// Stickers with words. Tap one twice to change what it says.
const ART = {
  burst: { draw(c, t, a, b) { c.font = '900 70px Unbounded'; const w = Math.max(130, c.measureText(t).width / 2 + 60); c.save(); c.scale(1, 0.72); c.fillStyle = a; c.fill(star(0, 0, w * 1.32, w * 0.98, 16, 0.1)); c.restore(); c.fillStyle = b; c.textAlign = 'center'; c.fillText(t, 0, 25); return [w * 2.5, w * 1.8]; } },
  tag: { draw(c, t, a, b) { c.font = '900 72px Geist'; const w = c.measureText(t).width + 76; c.fillStyle = a; c.fill(box(-w / 2, -58, w, 116, 30)); c.fillStyle = b; c.textAlign = 'center'; c.fillText(t, 0, 26); return [w, 116]; } },
  bubble: { draw(c, t, a, b) { c.font = '900 62px Geist'; const w = c.measureText(t).width + 90; c.fillStyle = a; c.fill(box(-w / 2, -76, w, 122, 58)); c.fill(new Path2D(`M${-w / 4},30L${-w / 4 - 14},84L${-w / 4 + 62},38Z`)); c.fillStyle = b; c.textAlign = 'center'; c.fillText(t, 0, 7); return [w, 164]; } },
  stamp: { draw(c, t, a) { c.font = '900 92px Shoulders'; const w = c.measureText(t).width + 64; c.strokeStyle = c.fillStyle = a; c.lineWidth = 9; c.stroke(box(-w / 2, -64, w, 128, 14)); c.lineWidth = 3; c.stroke(box(-w / 2 + 13, -51, w - 26, 102, 7)); c.textAlign = 'center'; c.fillText(t, 0, 33); return [w, 128]; } },
  place: { draw(c, t, a, b) { c.font = '600 54px Geist'; const w = c.measureText(t).width + 132; c.fillStyle = a; c.fill(box(-w / 2, -50, w, 100, 50)); c.fillStyle = b; c.save(); c.translate(-w / 2 + 56, -4); c.beginPath(); c.arc(0, -6, 20, Math.PI * 0.85, Math.PI * 0.15); c.lineTo(0, 33); c.closePath(); c.moveTo(7, -6); c.arc(0, -6, 7, 0, TAU, true); c.fill('evenodd'); c.restore(); c.textAlign = 'left'; c.fillText(t, -w / 2 + 92, 19); return [w, 100]; } },
  heart: { draw(c, t, a) { c.save(); c.scale(3, 3); c.translate(-38, -36); c.fillStyle = a; c.fill(HEART); c.restore(); return [216, 206]; } },
  spark: { draw(c, t, a) { c.fillStyle = a; c.fill(new Path2D('M0,-110C10,-24 24,-10 110,0C24,10 10,24 0,110C-10,24 -24,10 -110,0C-24,-10 -10,-24 0,-110Z')); return [220, 220]; } },
  loop: { draw(c, t, a) { c.strokeStyle = a; c.lineWidth = 13; c.lineCap = 'round'; c.stroke(new Path2D('M-168,20C-180,-70 -60,-112 40,-104C150,-96 190,-30 170,30C146,100 0,122 -96,96C-180,72 -190,-20 -110,-76')); return [370, 230]; } },
  arrow: { draw(c, t, a) { c.strokeStyle = a; c.lineWidth = 15; c.lineCap = c.lineJoin = 'round'; c.stroke(new Path2D('M-140,60C-90,-60 20,-90 120,-30M58,-66L126,-28L80,38')); return [300, 180]; } },
};
const STICKERS = (k) => [
  ['burst', 'WUEH!', '#FFE14A', '#D9260F'], ['tag', 'Sherehe', '#FF5A3C', '#FFFFFF'], ['bubble', 'Form ni gani?', '#FFFFFF', '#0F0E12'], ['stamp', 'KUMEWAKA', '#FFE14A'], ['burst', 'VIBES', '#FF4FA3', '#FFFFFF'],
  ['place', k.place || 'Nairobi', '#0F0E12', '#FFFFFF'], ['tag', k.date, '#B8FF5C', '#10231B'], ['bubble', 'Nani alilipa?', '#2B4BFF', '#FFFFFF'], ['tag', k.who, '#FFFFFF', '#0F0E12'],
  ['heart', '', '#FF5A3C'], ['spark', '', '#FFE14A'], ['loop', '', '#FFFFFF'], ['arrow', '', '#FFFFFF'],
].filter(([, t], i) => t || i > 8);
const EMOJI = [...'😂😍🔥❤️🥳😎🤣😭🙌👏🎉🎂🍻🥂🍖🍕⚽🏀🎬🎮🎶💃🕺🌅🏖️⛰️🚌🇰🇪💯✨👑🫶😜🤪🥶😴👀🙏💪🤞'.matchAll(/\p{RI}\p{RI}|\p{Emoji}️?/gu)].map((m) => m[0]);
