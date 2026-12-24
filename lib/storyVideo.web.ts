import type { StoryInput } from './storyVideo';

// Draws the Moment as a vertical video and records it, right in the browser. Nothing is uploaded.
const W = 720, H = 1280, FPS = 30, BEAT = 0.6;
const INTRO = BEAT * 5, EACH = BEAT * 4, OUTRO = BEAT * 5;

export const canMakeVideo = typeof window !== 'undefined' && 'MediaRecorder' in window
  && typeof HTMLCanvasElement !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype;

function load(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('A photo did not load'));
    // A separate address, so the browser does not reuse a copy it cached without permission to draw.
    image.src = `${url}&video=1`;
  });
}

// An original loop: soft chords, a round bass and a light beat. No licence needed.
function score(audio: AudioContext, out: AudioNode, start: number, length: number) {
  const note = (type: OscillatorType, freq: number, at: number, len: number, level: number, slide = freq) => {
    const osc = audio.createOscillator(), gain = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, at);
    osc.frequency.exponentialRampToValueAtTime(slide, at + len);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(level, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + len);
    osc.connect(gain).connect(out);
    osc.start(at);
    osc.stop(at + len + 0.05);
  };
  const noise = audio.createBuffer(1, audio.sampleRate * 0.2, audio.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const tick = (at: number, level: number, hz: number, len: number) => {
    const src = audio.createBufferSource(), filter = audio.createBiquadFilter(), gain = audio.createGain();
    src.buffer = noise; filter.type = 'highpass'; filter.frequency.value = hz;
    gain.gain.setValueAtTime(level, at); gain.gain.exponentialRampToValueAtTime(0.0001, at + len);
    src.connect(filter).connect(gain).connect(out); src.start(at); src.stop(at + len);
  };
  const chords = [[261.6, 329.6, 392, 493.9], [220, 261.6, 329.6, 392], [174.6, 220, 261.6, 329.6], [196, 246.9, 293.7, 349.2]];
  for (let beat = 0; beat * BEAT < length - 0.3; beat++) {
    const at = start + beat * BEAT, chord = chords[Math.floor(beat / 4) % 4];
    if (beat % 4 === 0) chord.forEach((f) => note('triangle', f, at, BEAT * 3.9, 0.07));
    note('sine', chord[beat % 4], at + BEAT / 2, BEAT * 0.9, 0.09);
    if (beat >= 4) {
      note('sine', 130, at, 0.22, 0.55, 45);
      note('triangle', chord[0] / 2, at + BEAT / 2, BEAT * 0.45, 0.2);
      if (beat % 2) tick(at, 0.16, 1800, 0.12);
      tick(at + BEAT / 2, 0.07, 7500, 0.05);
    }
  }
}

export async function makeStoryVideo(story: StoryInput, onProgress: (done: number) => void): Promise<File> {
  const audio = new AudioContext(); // must start inside the tap that asked for it
  const images = await Promise.all(story.photos.map((p) => load(p.url)));
  await Promise.all([700, 600, 500].map((w) => document.fonts.load(`${w} 40px Geist_600SemiBold`).catch(() => {})));
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const c = canvas.getContext('2d')!;
  const strong = 'Geist_600SemiBold, system-ui, sans-serif', plain = 'Geist_500Medium, system-ui, sans-serif';

  // One blurred copy each, made once, for the title and end cards.
  const blur = (image: HTMLImageElement) => {
    const small = document.createElement('canvas');
    small.width = 18; small.height = 32;
    const k = small.getContext('2d')!, scale = Math.max(18 / image.width, 32 / image.height);
    k.drawImage(image, 9 - (image.width * scale) / 2, 16 - (image.height * scale) / 2, image.width * scale, image.height * scale);
    return small;
  };
  const first = blur(images[0]), last = blur(images[images.length - 1]);
  const cover = (image: HTMLImageElement, zoom: number, x = 0) => {
    const scale = Math.max(W / image.width, H / image.height) * zoom;
    c.drawImage(image, x + W / 2 - (image.width * scale) / 2, H / 2 - (image.height * scale) / 2, image.width * scale, image.height * scale);
  };
  const shade = (stops: [number, number][]) => {
    const g = c.createLinearGradient(0, 0, 0, H);
    stops.forEach(([at, a]) => g.addColorStop(at, `rgba(10,8,14,${a})`));
    c.fillStyle = g; c.fillRect(0, 0, W, H);
  };
  const text = (value: string, y: number, size: number, font: string, alpha = 1, limit = W - 110) => {
    c.font = `${size}px ${font}`; c.textAlign = 'center'; c.fillStyle = `rgba(255,255,255,${alpha})`;
    const lines: string[] = [];
    for (const word of value.split(' ')) {
      const next = lines.length ? `${lines[lines.length - 1]} ${word}` : word;
      if (lines.length && c.measureText(next).width <= limit) lines[lines.length - 1] = next; else lines.push(word);
    }
    lines.forEach((line, i) => c.fillText(line, W / 2, y + i * size * 1.06, limit));
    return y + lines.length * size * 1.06;
  };
  const ease = (x: number) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3;
  const total = INTRO + images.length * EACH + OUTRO;

  const draw = (t: number) => {
    c.globalAlpha = 1;
    if (t < INTRO) {
      c.imageSmoothingQuality = 'high';
      c.drawImage(first, -40, -70, W + 80, H + 140); shade([[0, 0.3], [1, 0.6]]);
      c.globalAlpha = ease(t / 0.7);
      const y = text(story.title, H * 0.44 + (1 - ease(t / 0.7)) * 40, 92, strong);
      text(story.circle, y + 6, 36, plain); text(story.date, y + 58, 30, plain, 0.75);
    } else if (t < INTRO + images.length * EACH) {
      const at = Math.floor((t - INTRO) / EACH), inside = ((t - INTRO) % EACH) / EACH;
      const slide = ease(inside * EACH / 0.35);
      if (at > 0) { cover(images[at - 1], 1.12); } else { c.drawImage(first, -40, -70, W + 80, H + 140); }
      c.save(); c.beginPath(); c.rect((1 - slide) * W, 0, W, H); c.clip();
      cover(images[at], at % 2 ? 1.12 - inside * 0.1 : 1.02 + inside * 0.1, (1 - slide) * W * 0.3); c.restore();
      shade([[0, 0.35], [0.2, 0], [0.72, 0], [1, 0.65]]);
      text(story.title, 104, 34, strong); text(`by ${story.photos[at].name}`, H - 170, 30, plain, 0.9);
    } else {
      const k = ease((t - INTRO - images.length * EACH) / 0.6);
      c.drawImage(last, -40, -70, W + 80, H + 140); shade([[0, 0.35], [1, 0.7]]);
      c.globalAlpha = k;
      const y = text('My Circles', H * 0.46, 88, strong);
      text('Make a plan. Share one camera. See it all the next morning.', y + 10, 34, plain, 0.85, W - 170);
    }
  };

  const out = audio.createGain(); out.gain.value = 0.9;
  const track = audio.createMediaStreamDestination(); out.connect(track);
  // H.264 first: it is the one WhatsApp and iPhones are sure to play.
  const type = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1.42E01F,opus', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m));
  const stream = new MediaStream([...canvas.captureStream(FPS).getVideoTracks(), ...track.stream.getAudioTracks()]);
  const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 5_000_000 });
  const parts: Blob[] = [];
  recorder.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
  const stopped = new Promise<void>((resolve) => { recorder.onstop = () => resolve(); });
  await audio.resume();
  draw(0);
  recorder.start(500);
  const start = audio.currentTime + 0.05;
  score(audio, out, start, total);
  await new Promise<void>((resolve) => {
    // A timer, not animation frames: those stop when the tab is in the background.
    const timer = setInterval(() => {
      const t = audio.currentTime - start;
      draw(Math.max(0, Math.min(total - 0.01, t)));
      onProgress(Math.min(1, Math.max(0, t / total)));
      if (t >= total) { clearInterval(timer); resolve(); }
    }, 1000 / FPS);
  });
  recorder.stop();
  await stopped;
  audio.close();
  const mp4 = Boolean(type?.includes('mp4'));
  const name = story.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'moment';
  return new File(parts, `${name}.${mp4 ? 'mp4' : 'webm'}`, { type: mp4 ? 'video/mp4' : 'video/webm' });
}
