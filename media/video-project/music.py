# Background music, composed here in code (no samples, no licences): a slow, quiet pad on four chords with a soft bell motif.
# Usage: python3 music.py <seconds> -> audio/music.wav (48 kHz stereo)
import sys, numpy as np, soundfile as sf
from scipy.signal import fftconvolve, butter, sosfilt
SR = 48000; DUR = float(sys.argv[1]) if len(sys.argv) > 1 else 120
n = int(SR * DUR); t = np.arange(n) / SR; rng = np.random.default_rng(7)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
# D major: Dmaj9, Bm9, Gmaj9, A6/9 (MIDI notes), 8 seconds each
CH = [[50, 57, 62, 66, 69, 76], [47, 54, 61, 62, 66, 73], [43, 55, 59, 62, 66, 69], [45, 52, 59, 61, 64, 71]]
BAR = 8.0
pad = np.zeros((n, 2))
for i in range(int(DUR / BAR) + 2):
    c = CH[i % 4]; s0 = i * BAR - 1.5; s1 = s0 + BAR + 3.0
    a, b = int(max(0, s0) * SR), int(min(DUR, s1) * SR)
    if b <= a: continue
    tt = t[a:b] - s0; env = np.clip(tt / 2.5, 0, 1) * np.clip((s1 - s0 - tt) / 2.5, 0, 1); env = env ** 1.5
    for j, m in enumerate(c):
        for det, pan in ((-0.07, 0.3), (0.07, 0.7)):
            f = hz(m) * 2 ** (det / 12); ph = rng.uniform(0, 6.28)
            w = np.sin(2 * np.pi * f * tt + ph) + 0.18 * np.sin(4 * np.pi * f * tt + ph) + 0.06 * np.sin(6 * np.pi * f * tt)
            g = (0.5 if m < 50 else 0.32) / len(c)
            pad[a:b, 0] += w * env * g * (1 - pan); pad[a:b, 1] += w * env * g * pan
# bell motif: a few soft notes per bar from the chord, high register
bell = np.zeros((n, 2)); motif = [0, 2, 1, 3, 2, 4]
for i in range(int(DUR / BAR) + 1):
    c = CH[i % 4]
    for k, idx in enumerate(motif):
        st = i * BAR + 0.6 + k * 1.25 + rng.uniform(-.04, .04)
        if st > DUR - 1: continue
        m = c[2 + idx % 4] + 12; f = hz(m); a = int(st * SR); L = int(3.2 * SR); b = min(n, a + L); tt = t[a:b] - st
        w = (np.sin(2 * np.pi * f * tt) + 0.25 * np.sin(2 * np.pi * 2.01 * f * tt) * np.exp(-tt * 3)) * np.exp(-tt * 1.6) * np.clip(tt / 0.01, 0, 1)
        p = 0.35 + 0.3 * ((k % 3) / 2); bell[a:b, 0] += w * 0.045 * (1 - p); bell[a:b, 1] += w * 0.045 * p
mix = pad + bell
sos = butter(2, 3800, 'low', fs=SR, output='sos'); mix = sosfilt(sos, mix, axis=0)
# room: exponentially decaying noise impulse, 2.8 s
L = int(2.8 * SR); ir = rng.standard_normal((L, 2)) * np.exp(-np.arange(L) / SR * 2.4)[:, None]; ir[:, 0] /= np.sqrt((ir[:, 0] ** 2).sum()); ir[:, 1] /= np.sqrt((ir[:, 1] ** 2).sum())
wet = np.stack([fftconvolve(mix[:, ch], ir[:, ch])[:n] for ch in (0, 1)], axis=1)
out = 0.55 * mix + 0.45 * wet
fade = np.clip(t / 2.5, 0, 1) * np.clip((DUR - t) / 4.0, 0, 1); out *= fade[:, None]
out /= np.sqrt(np.mean(out ** 2)) / 10 ** (-20 / 20)  # about -20 dBFS RMS; the mix sets the final level
out = np.clip(out, -0.98, 0.98)
OUTP = sys.argv[2] if len(sys.argv) > 2 else 'audio/music.wav'
sf.write(OUTP, out.astype(np.float32), SR, subtype='PCM_24'); print('music', DUR, 's, peak', round(float(np.abs(out).max()), 3))
