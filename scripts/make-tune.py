# Makes the tune on the homepage's record. Every sound is built here, so it is nobody else's song.
import numpy as np, wave, subprocess, sys
SR, BPM = 44100, 78
B = 60 / BPM; BARS = 8; L = int(round(BARS * 4 * B * SR)); rng = np.random.default_rng(7)
out = np.zeros((2, L)); wet = np.zeros((2, L)); duck = np.ones(L)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
def put(bus, x, beat, pan=0.0, gain=1.0):  # wraps round, so the end flows into the start
    i = (int(round(beat * B * SR)) + np.arange(len(x))) % L
    np.add.at(bus[0], i, x * gain * np.cos((pan + 1) * np.pi / 4)); np.add.at(bus[1], i, x * gain * np.sin((pan + 1) * np.pi / 4))
def soft(x, cut):  # gentle low-pass, no ringing
    f = np.fft.rfftfreq(len(x), 1 / SR); return np.fft.irfft(np.fft.rfft(x) / (1 + (f / cut) ** 4) ** 0.5, len(x))
def keys(m, beats, vel):  # an electric piano: a tine that rings bright, then mellows
    n = int((beats * B + 1.1) * SR); t = np.arange(n) / SR; f = hz(m)
    bright = 1.5 * vel * np.exp(-t * 5) + 0.22
    x = np.sin(2 * np.pi * f * t + bright * np.sin(2 * np.pi * f * t)) * 0.8 + 0.13 * vel * np.sin(2 * np.pi * f * 7 * t) * np.exp(-t * 16) + 0.18 * np.sin(2 * np.pi * f * 1.003 * t)
    env = np.minimum(t / 0.006, 1) * np.exp(-t * (0.9 + f / 900)); hold = beats * B
    env *= np.where(t < hold, 1, np.exp(-(t - hold) * 7)); return x * env * vel
def bass(m, beats, vel=1):
    n = int((beats * B + 0.12) * SR); t = np.arange(n) / SR; f = hz(m)
    x = np.sin(2 * np.pi * f * t) + 0.28 * np.sin(4 * np.pi * f * t) * np.exp(-t * 4) + 0.08 * np.sin(6 * np.pi * f * t) * np.exp(-t * 9)
    return np.tanh(1.3 * x) * np.minimum(t / 0.012, 1) * np.minimum(np.maximum(beats * B + 0.1 - t, 0) / 0.09, 1) * np.exp(-t * 0.7) * vel
def kick():
    t = np.arange(int(0.34 * SR)) / SR; return np.sin(2 * np.pi * (47 * t + 62 / 26 * (1 - np.exp(-t * 26)))) * np.exp(-t * 11) * np.minimum(t / 0.002, 1)
def snare():
    t = np.arange(int(0.26 * SR)) / SR; n = soft(rng.standard_normal(len(t)), 5200); n -= soft(n, 700)
    return n * np.exp(-t * 19) * 0.55 + np.sin(2 * np.pi * 186 * t) * np.exp(-t * 27) * 0.4
def hat(long=False):
    t = np.arange(int((0.2 if long else 0.07) * SR)) / SR; n = rng.standard_normal(len(t)); n -= soft(n, 6500); return soft(n, 11500) * np.exp(-t * (17 if long else 62))

# Two chords a bar at most, spread wide and rolled a touch, like two warm hands.
CH = [[(0, [53, 60, 64, 67, 69], 41)], [(0, [52, 59, 62, 67], 40), (2, [55, 61, 64, 71], 45)], [(0, [50, 60, 64, 65, 69], 38)], [(0, [53, 59, 64, 69], 43)],
      [(0, [52, 59, 62, 67, 71], 36)], [(0, [55, 60, 64, 71], 45)], [(0, [50, 60, 65, 69, 76], 38)], [(0, [53, 60, 62, 69], 43), (2, [53, 59, 62, 67], 43)]]
for bar, parts in enumerate(CH):
    for at, notes, low in parts:
        long = 4 / len(parts)
        for hits, vel in ((0, .62), (1.66 if long == 4 else 1.16, .36)):
            for k, m in enumerate(notes):
                x = keys(m, long - 0.5 if hits == 0 else 0.9, vel * (0.9 + rng.random() * .2)); p = -0.35 + 0.7 * k / (len(notes) - 1)
                at2 = bar * 4 + at + hits + k * 0.018 + rng.random() * 0.012; put(out, x, at2, p, 0.105); put(wet, x, at2, -p, 0.05)
        put(out, bass(low, 1.35), bar * 4 + at, 0, 0.30); put(out, bass(low, 0.55, .8), bar * 4 + at + 1.66, 0, 0.26)
        if long == 4: put(out, bass(low + 7 if low < 41 else low - 5, 0.8, .8), bar * 4 + 2.5, 0, 0.26); put(out, bass(low, 0.5, .7), bar * 4 + 3.5, 0, 0.24)
# The tune: short sentences with room to breathe between them.
for beat, m, long, vel in [(0.66, 76, .5, .6), (1, 79, 1, .75), (2.5, 77, .4, .55), (3, 76, 1.3, .7), (4.66, 74, .4, .5), (5, 76, .6, .65), (5.66, 71, 1.6, .6), (8.66, 72, .4, .55), (9, 77, .9, .72), (10, 76, .5, .6), (10.66, 74, .4, .55), (11, 72, 1.6, .62), (13.66, 69, .4, .5), (14, 71, .6, .6), (14.66, 74, 1.4, .65),
                           (16.66, 79, .4, .6), (17, 83, 1, .75), (18.5, 81, .4, .55), (19, 79, 1.3, .7), (21, 76, .6, .6), (21.66, 79, 1.5, .62), (24.66, 81, .4, .6), (25, 77, .9, .7), (26, 76, .6, .58), (26.66, 72, 1.6, .6), (29, 74, .6, .55), (29.66, 72, .4, .5), (30, 69, 1.7, .55)]:
    x = keys(m, long, vel); put(out, x, beat + rng.random() * .015, 0.12, 0.17); put(wet, x, beat, -0.2, 0.13)
K, S = kick(), snare()
for bar in range(BARS):
    for b in (0, 2.5) if bar % 2 == 0 else (0, 1.66, 2.5):
        put(out, K, bar * 4 + b, 0, 0.42 if b == 0 else 0.32); i = (int((bar * 4 + b) * B * SR) + np.arange(int(.22 * SR))) % L; duck[i] = np.minimum(duck[i], 1 - .22 * np.exp(-np.arange(len(i)) / SR * 14))
    for b in (1, 3): put(out, S, bar * 4 + b + 0.018, 0.05, 0.19); put(wet, S, bar * 4 + b, 0, 0.045)
    for e in range(8):  # swung
        put(out, hat(e == 7 and bar % 4 == 3), bar * 4 + e / 2 + (0.16 if e % 2 else 0) + rng.random() * .01, 0.3, (0.06 if e % 2 else 0.085) * (0.8 + rng.random() * .4))
# A small warm room, circular too.
n = int(1.9 * SR); t = np.arange(n) / SR
for c in range(2):
    r = soft(rng.standard_normal(n), 2600) * np.exp(-t * 3.4) * np.minimum(t / .012, 1); r /= np.sqrt((r ** 2).sum()); room = np.zeros(L); room[:n] = r
    out[c] = out[c] * duck + np.fft.irfft(np.fft.rfft(wet[c]) * np.fft.rfft(room), L) * 0.9
# The record itself: hiss, a few crackles, and a pitch that leans a hair as it turns.
for c in range(2):
    crack = np.zeros(L); at = rng.integers(0, L, 260); crack[at] = rng.standard_normal(260) * rng.random(260) ** 3; out[c] = soft(out[c], 7200) + (soft(crack, 6000) * 0.22 + soft(rng.standard_normal(L), 3000) * 0.0011)
turns = round(L / SR / 1.8); g = np.arange(L); lean = 16 * np.sin(2 * np.pi * turns * g / L)
for c in range(2): out[c] = np.interp((g + lean) % L, np.arange(L + 1), np.append(out[c], out[c][0]))
out = np.tanh(out / np.abs(out).max() * 1.25) * 0.8
pad = SR // 2; full = np.concatenate([out[:, -pad:], out, out[:, :pad]], 1)  # half a second extra each side, so any player can loop the middle cleanly
w = wave.open('/tmp/tune.wav', 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((full.T * 32767).astype('<i2').tobytes()); w.close()
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', '/tmp/tune.wav', '-b:a', '112k', sys.argv[1]], check=True)
print('loop', round(L / SR, 4), 'rms', round(float(np.sqrt((out ** 2).mean())), 3), 'join', round(float(abs(out[:, 0] - out[:, -1]).max()), 4))
