"""Speaks the script with Kokoro (Apache 2.0) and records when each word is said.

   pip install kokoro-onnx soundfile numpy
   Needs model.onnx from onnx-community/Kokoro-82M-v1.0-ONNX-timestamped and voices-v1.0.bin (saved as voices.bin)
   from the kokoro-onnx releases in the working directory.
   python narrate.py bm_george 0.95 narration   ->  narration.wav, narration.json
"""
import json, re, sys, numpy as np, soundfile as sf, onnxruntime as ort
from kokoro_onnx.tokenizer import Tokenizer
VOICE = sys.argv[1]; SPEED = float(sys.argv[2]); OUT = sys.argv[3]
LANG = "en-gb" if VOICE[0] == "b" else "en-us"
# (text, pause after in seconds)
LINES = [
 ("In a sunlit spice bazaar, two honest men sealed a simple bargain for a piece of land.", .55),
 ("The next morning, the buyer walked beneath ancient olive trees and began turning the soil.", .4),
 ("Suddenly, his blade struck clay — a heavy jar buried deep beneath the roots, overflowing with gold.", .6),
 ("Not a single witness stood nearby.", .4),
 ("He knelt in awe, touching nothing.", .7),
 ("That night under the crescent moon, the gold glowed beside him — enough to change his life forever.", .5),
 ("Yet he shook his head, sealed the lid shut, and waited for dawn.", .7),
 ("At sunrise, he carried the jar straight back to the seller.", .35),
 ("“Take your gold,” he said — “I only bought the land.”", .5),
 ("The seller stepped back.", .3),
 ("“No, I sold you the land and everything inside it.”", .6),
 ("Unable to agree, they left the untouched jar between them and brought it to a wise elder's sunlit majlis.", .45),
 ("The elder listened in silence, smiling softly at their honesty.", .6),
 ("“Do you have children?” the elder asked.", .4),
 ("One had a son; the other, a daughter.", .55),
 ("“Then marry them,” he ruled, “and let this gold bless their home.”", .7),
 ("Soon, lanterns glowed across the courtyard as two honest families became one — sharing the rest in charity,", .3),
 ("proving a pure heart turns hidden gold into lasting blessing.", 0),
]
tok = Tokenizer(); V = tok.vocab
sess = ort.InferenceSession("model.onnx", providers=["CPUExecutionProvider"])
style = np.load("voices.bin")[VOICE]
SR = 24000; audio = [np.zeros(int(.35*SR), np.float32)]; at = .35; words = []; lines = []
bare = lambda s: re.sub(r"[^\w']", "", s)
strip = lambda s: re.sub(r"[ˈˌː\W]", "", s)
def ph(t): return tok.phonemize(t, LANG).replace("mˈadʒliz", "mˈadʒlɪs")
for text, pause in LINES:
    p = "".join(c for c in ph(text) if c in V)
    ids = [V[c] for c in p]
    out = sess.run(None, {"input_ids": np.array([[0, *ids, 0]], np.int64), "style": style[len(ids)].reshape(1, 256).astype(np.float32), "speed": np.array([SPEED], np.float32)})
    wav = out[0].reshape(-1); dur = out[1].reshape(-1).astype(float)
    unit = len(wav) / dur.sum()
    edge = np.concatenate([[0], np.cumsum(dur)]) * unit / SR
    groups = []; i = 0
    while i < len(p):
        if p[i] == " ": i += 1; continue
        j = i
        while j < len(p) and p[j] != " ": j += 1
        core = [k for k in range(i, j) if strip(p[k])]
        if core: groups.append((p[i:j], edge[core[0]+1], edge[core[-1]+2]))
        i = j
    ws = [w for w in text.split() if bare(w)]
    wl = [max(1, len(strip(ph(bare(w))))) for w in ws]
    gl = [max(1, len(strip(g[0]))) for g in groups]
    n, m = len(groups), len(ws); D = np.full((n+1, m+1), 1e9); B = np.zeros((n+1, m+1), int); D[0,0] = 0
    for a in range(n):
        for b in range(m):
            for k in (1,2,3):
                if D[a,b] < 1e9 and b+k <= m:
                    c = D[a,b] + abs(gl[a]-sum(wl[b:b+k])) + .1*(k-1)
                    if c < D[a+1,b+k]: D[a+1,b+k] = c; B[a+1,b+k] = k
    b = m; spans = []
    for a in range(n, 0, -1): k = B[a,b]; spans.append((a-1, b-k, k)); b -= k
    idx = np.where(np.abs(wav) > .012)[0]; s0 = max(0, idx[0]-int(.03*SR)); s1 = min(len(wav), idx[-1]+int(.09*SR))
    lines.append([round(at,3), text])
    for a, b0, k in reversed(spans):
        _, x, y = groups[a]; tot = sum(wl[b0:b0+k]); q = x
        for z in range(b0, b0+k):
            r = q + (y-x)*wl[z]/tot
            words.append([round(at + q - s0/SR, 2), round(at + r - s0/SR, 2), ws[z]]); q = r
    seg = wav[s0:s1].astype(np.float32).copy(); f = int(.008*SR); seg[:f] *= np.linspace(0,1,f); seg[-f*4:] *= np.linspace(1,0,f*4)
    gap = int(pause*SR); audio += [seg, np.zeros(gap, np.float32)]; at += (len(seg)+gap)/SR
a = np.concatenate(audio); a *= .8/np.abs(a).max(); sf.write(OUT+".wav", a, SR)
json.dump({"words": words, "lines": lines, "length": len(a)/SR}, open(OUT+".json","w"), ensure_ascii=False)
print(VOICE, len(a)/SR); print(" ".join(f"{w[0]}:{w[2]}" for w in words)); print(ph("sunlit majlis"))
