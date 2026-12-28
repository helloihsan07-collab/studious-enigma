"""Mixes the narration with synthesised ambience and effects. No instruments.
   python mix.py narration.wav out.wav"""
import sys
import numpy as np
import soundfile as sf
SR = 48000; T = 90.0; N = int(SR * T); rng = np.random.default_rng(4)
voice, sr = sf.read(sys.argv[1], dtype="float32")
m = len(voice) * SR // sr
v = np.fft.irfft(np.fft.rfft(voice), m) * (m / len(voice))  # band-limited upsampling
bed = np.zeros((N, 2)); fx = np.zeros((N, 2))
def band(n, lo, hi, tilt=0.0):
    f = np.fft.rfftfreq(n, 1 / SR); s = np.fft.rfft(rng.standard_normal(n))
    g = 1 / (1 + (lo / np.maximum(f, 1)) ** 4) / (1 + (f / hi) ** 4) * np.maximum(f, 20) ** tilt
    x = np.fft.irfft(s * g, n); return x / (np.abs(x).max() + 1e-9)
def add(buf, t, x, gain, pan=0.0):
    i = int(t * SR); x = x[: max(0, N - i)]
    buf[i:i + len(x), 0] += x * gain * np.sqrt((1 - pan) / 2); buf[i:i + len(x), 1] += x * gain * np.sqrt((1 + pan) / 2)
def env(n, a, d): t = np.arange(n) / SR; return np.minimum(1, t / a) * np.exp(-t / d)
def window(a, b, fade=0.5):
    t = np.arange(N) / SR; return np.clip((t - a) / fade + 0.5, 0, 1) * np.clip((b - t) / fade + 0.5, 0, 1)
def slow(rate, lo, hi):
    k = int(T * rate) + 3; return np.interp(np.arange(N) / SR * rate, np.arange(k), lo + (hi - lo) * rng.random(k))
# --- ambience
wind = np.stack([band(N, 120, 700, -0.4), band(N, 120, 700, -0.4)], 1) * slow(0.5, 0.35, 1)[:, None]
bed += wind * (window(6.5, 26.4) + 0.6 * window(26.4, 38) + 0.5 * window(38, 56) + 0.8 * window(83.2, 90))[:, None] * 0.05
crowd = sum(np.stack([band(N, 250 * k, 520 * k), band(N, 250 * k, 520 * k)], 1) * slow(5 + k, 0, 1)[:, None] ** 2 for k in (1, 1.7, 2.6))
bed += crowd * (window(-1, 6.5) * 0.045 + window(75.6, 83.2) * 0.03)[:, None]
room = np.stack([band(N, 80, 260), band(N, 80, 260)], 1); bed += room * window(56, 75.6)[:, None] * 0.018
def chirp(kind):
    out = []
    for _ in range(rng.integers(2, 6)):
        d = rng.uniform(0.04, 0.11); n = int(d * SR); u = np.linspace(0, 1, n); f0 = rng.uniform(2600, 4600) * (1 + 0.1 * kind)
        out += [np.sin(2 * np.pi * np.cumsum(f0 * (1 + 0.22 * np.sin(u * np.pi * rng.uniform(1, 3)))) / SR) * np.sin(u * np.pi) ** 1.5, np.zeros(int(rng.uniform(0.03, 0.1) * SR))]
    return np.concatenate(out)
for a, b, every in ((0, 6.5, 1.6), (6.6, 26, 1.1), (36.8, 55.5, 1.3), (83.3, 89, 0.9)):
    t = a + 0.2
    while t < b: add(bed, t, chirp(rng.integers(0, 3)), rng.uniform(0.008, 0.026), rng.uniform(-0.8, 0.8)); t += rng.exponential(every) + 0.25
tt = np.arange(N) / SR
for f, r, p in ((4300, 15.5, -0.6), (4750, 17.2, 0.5), (3900, 13.1, 0.1)):
    pulse = np.clip(np.sin(2 * np.pi * r * tt), 0, 1) ** 2 * (np.sin(2 * np.pi * (0.9 + r / 60) * tt + f) > -0.25)
    pulse = np.convolve(pulse, np.ones(240) / 240, "same")
    add(bed, 0, np.sin(2 * np.pi * f * tt) * pulse * (window(26.4, 37.2, 1.2) + 0.4 * window(75.6, 83.2)), 0.011, p)
# --- effects
def thud(f=85, d=0.09, noise=0.5):
    n = int(0.35 * SR); t = np.arange(n) / SR
    return np.sin(2 * np.pi * f * t * (1 - 0.8 * t)) * env(n, 0.002, d) + noise * band(n, 150, 1400) * env(n, 0.001, d * 0.6)
def step(): return thud(rng.uniform(70, 95), 0.04, 0.9)
def soil():
    n = int(0.5 * SR); return band(n, 700, 4200) * env(n, 0.03, 0.12) * (0.4 + 0.6 * rng.random(n // 200 + 1).repeat(200)[:n])
def clay(f=620, d=0.22):
    n = int(0.9 * SR); t = np.arange(n) / SR
    return sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t / (d / (1 + 0.6 * i))) for i, (r, a) in enumerate(((1, 1), (2.32, 0.6), (3.85, 0.35), (5.6, 0.2)))) * 0.5 + band(n, 900, 6000) * env(n, 0.001, 0.012) * 0.7
def coins(n=12, spread=0.7):
    out = np.zeros(int((spread + 0.6) * SR))
    for _ in range(n):
        m = int(0.35 * SR); t = np.arange(m) / SR; f = rng.uniform(3800, 7600)
        x = (np.sin(2 * np.pi * f * t) + 0.5 * np.sin(2 * np.pi * f * 1.51 * t)) * env(m, 0.0008, rng.uniform(0.03, 0.09)); i = int(rng.random() * spread * SR); out[i:i + m] += x * rng.uniform(0.3, 1)
    return out / np.abs(out).max()
def shimmer(d=1.2):
    n = int(d * SR); return coins(26, d * 0.7)[:n] * np.linspace(1, 0.2, n) if n <= int((d * 0.7 + 0.6) * SR) else coins(26, d * 0.7)
def whoosh(d=0.4):
    n = int(d * SR); return band(n, 400, 2600) * np.sin(np.linspace(0, np.pi, n)) ** 2
def pop():
    n = int(0.16 * SR); t = np.arange(n) / SR; return np.sin(2 * np.pi * (260 * t + 1500 * t * t)) * env(n, 0.003, 0.05)
def paper():
    n = int(0.45 * SR); return band(n, 1800, 9000) * np.sin(np.linspace(0, np.pi, n)) * (rng.random(n // 300 + 1).repeat(300)[:n] ** 2)
add(fx, 4.42, coins(9, 0.35), 0.07, 0.1); add(fx, 4.95, paper(), 0.10)
for a, b, dt, g in ((6.6, 10.6, 0.413, 0.075), (38.0, 40.15, 0.299, 0.10), (40.2, 41.45, 0.314, 0.09), (56.0, 59.3, 0.413, 0.05)):
    t = a
    while t < b: add(fx, t, step(), g * rng.uniform(0.75, 1), rng.uniform(-0.2, 0.2)); t += dt
for k in range(2):
    t0 = 10.45 + 1.1 * k; add(fx, t0 + 0.24, thud(70, 0.08, 1), 0.2); add(fx, t0 + 0.2, soil(), 0.10); add(fx, t0 + 0.72, soil(), 0.13, 0.3)
add(fx, 13.0, soil(), 0.08, 0.2); add(fx, 14.3, clay(), 0.34); add(fx, 14.3, thud(90, 0.07, 0.6), 0.2)
add(fx, 18.42, clay(480, 0.1), 0.13); add(fx, 18.55, shimmer(), 0.085)
add(fx, 31.28, whoosh(0.35), 0.10); add(fx, 31.32, shimmer(1.0), 0.07); add(fx, 33.22, whoosh(0.4), 0.10)
add(fx, 35.36, clay(430, 0.13), 0.24); add(fx, 35.36, thud(75, 0.06, 0.4), 0.14)
add(fx, 44.05, thud(70, 0.07, 0.5), 0.14)
for t in (46.75, 47.15): add(fx, t, step(), 0.10, 0.3)
for t in (48.35, 49.4, 50.15, 51.0): add(fx, t, whoosh(0.3), 0.06); add(fx, t + 0.25, thud(110, 0.05, 0.3), 0.10)
n = int(0.8 * SR); add(fx, 55.85, np.sin(2 * np.pi * np.cumsum(95 + 25 * np.sin(np.linspace(0, 9, n))) / SR) * (rng.random(n // 500 + 1).repeat(500)[:n] ** 3) * np.sin(np.linspace(0, np.pi, n)), 0.05); add(fx, 56.6, thud(52, 0.16, 0.3), 0.18)
add(fx, 67.95, pop(), 0.13, -0.3); add(fx, 69.35, pop(), 0.13, 0.3); add(fx, 73.45, shimmer(1.3), 0.075); add(fx, 73.3, clay(480, 0.1), 0.10)
for i in range(16): add(fx, 75.95 + i * 0.125, pop(), 0.022, rng.uniform(-0.7, 0.7))
def clap():
    m = int(0.12 * SR); return band(m, 700, 3200) * env(m, 0.001, 0.018)
for p in range(9):
    t = 76.2 + rng.random() * 0.4; q = rng.uniform(0.42, 0.48)
    while t < 83.0: add(fx, t + rng.normal(0, 0.012), clap(), rng.uniform(0.012, 0.03), rng.uniform(-0.8, 0.8)); t += q
add(fx, 81.9, coins(5, 0.2), 0.05, -0.2); add(fx, 84.5, shimmer(1.6), 0.07)
n = int(2.6 * SR); add(fx, 84.6, band(n, 900, 5000) * np.sin(np.linspace(0, np.pi, n)) * (0.3 + 0.7 * rng.random(n // 900 + 1).repeat(900)[:n]), 0.035)
mix = bed + fx; mix[: len(v)] += v[:N, None] * 0.92
end = np.clip((T - tt) / 1.4, 0, 1); start = np.clip(tt / 0.15, 0, 1); mix *= (end * start)[:, None]
mix = np.tanh(mix * 1.05) if np.abs(mix).max() > 0.98 else mix
sf.write(sys.argv[2], mix.astype(np.float32), SR); print("peak", np.abs(mix).max(), "voice rms", np.sqrt((v ** 2).mean()), "bed rms", np.sqrt((bed ** 2).mean()), "fx peak", np.abs(fx).max())
