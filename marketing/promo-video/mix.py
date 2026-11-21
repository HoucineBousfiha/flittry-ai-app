"""Builds the promo soundtrack: synthesized music (120 BPM) + UI sounds on the cues from events.json
+ the ElevenLabs voice lines and effects in audio/. Usage: python3 mix.py <events.json> <out.wav>"""
import json, subprocess, sys
import numpy as np

SR = 44100
DUR = 30.0
N = int(SR * DUR)
rng = np.random.default_rng(7)
HERE = __file__.rsplit('/', 1)[0]


def load(name):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{HERE}/audio/{name}.wav', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).copy()


def place(buf, clip, t, gain=1.0, pan=0.0):
    if clip.ndim == 1:
        clip = np.stack([clip * (1 - max(pan, 0)), clip * (1 + min(pan, 0))], 1)
    i = int(t * SR)
    if i >= len(buf):
        return
    j = min(len(buf), i + len(clip))
    buf[i:j] += clip[: j - i] * gain


def env(n, a=0.002, d=0.1):
    t = np.arange(n) / SR
    return np.minimum(1, t / max(a, 1e-4)) * np.exp(-t / d)


def tone(f, dur, d=0.2, harm=(1, .5, .25), a=0.003):
    t = np.arange(int(SR * dur)) / SR
    x = sum(h * np.sin(2 * np.pi * f * (k + 1) * t) for k, h in enumerate(harm))
    return x * env(len(t), a, d)


def noise(dur):
    return rng.standard_normal(int(SR * dur))


def hp(x, k=0.95):   # one-pole high-pass
    y = np.empty_like(x); prev_x = prev_y = 0.0
    for i, v in enumerate(x):
        prev_y = k * (prev_y + v - prev_x); prev_x = v; y[i] = prev_y
    return y


def lp(x, k=0.1):    # one-pole low-pass; k may vary over time (array)
    ks = np.broadcast_to(np.asarray(k, float), x.shape)
    y = np.empty_like(x); p = 0.0
    for i in range(len(x)):
        p += ks[i] * (x[i] - p); y[i] = p
    return y


def pluck(f, dur=0.6, bright=0.5):   # Karplus-Strong
    n = int(SR * dur); p = max(2, int(SR / f))
    buf = rng.uniform(-1, 1, p); out = np.empty(n)
    for i in range(n):
        out[i] = buf[i % p]
        buf[i % p] = 0.996 * (bright * buf[i % p] + (1 - bright) * buf[(i + 1) % p])
    return out * env(n, 0.001, dur * 0.6)


# ---------- UI sounds ----------
def add(*parts):   # sum clips of different lengths
    out = np.zeros(max(len(x) for x in parts))
    for x in parts: out[:len(x)] += x
    return out

def key_click(pitch=1.0):
    n = noise(0.018) * env(int(SR * .018), .0005, .004)
    return add(hp(n, .9) * .9, tone(2300 * pitch, .02, .006, (1,)) * .5)

def del_click():
    return add(hp(noise(0.02) * env(int(SR * .02), .0005, .005), .85) * .8, tone(1300, .03, .01, (1,)) * .6)

def thock():
    return add(tone(170, .25, .06, (1, .3)) * .9, hp(noise(.03) * env(int(SR * .03), .0005, .008), .8) * .6)

def tick():
    return tone(3600, .03, .008, (1,)) * .6

SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5]
def mood(i):
    return add(tone(SCALE[i], .5, .18, (1, .35, .12)) * .8, tone(SCALE[i] * 2, .3, .08, (1,)) * .15)

def boom():
    t = np.arange(int(SR * .9)) / SR
    f = 30 + 90 * np.exp(-t * 12)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 3.5)
    return x * 1.0 + lp(noise(.9), .3) * np.exp(-t * 9) * .35


# ---------- music ----------
def kick():
    t = np.arange(int(SR * .35)) / SR
    f = 45 + 110 * np.exp(-t * 30)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 9)

def clap():
    n = hp(noise(.2), .9) * env(int(SR * .2), .001, .05)
    return n * .7

def hat(open_=False):
    d = .09 if open_ else .025
    return hp(noise(d * 3), .6) * env(int(SR * d * 3), .0005, d) * .35

def bass(f, dur):
    t = np.arange(int(SR * dur)) / SR
    x = np.sin(2 * np.pi * f * t) + .35 * np.sin(2 * np.pi * 2 * f * t) + .15 * np.sign(np.sin(2 * np.pi * f * t))
    e = np.minimum(1, t / .005) * np.exp(-t / (dur * .8))
    return lp(x * e, .25)

def pad(freqs, dur, a=.6):
    t = np.arange(int(SR * dur)) / SR
    x = sum(np.sin(2 * np.pi * f * t * d) for f in freqs for d in (0.997, 1.003)) / (len(freqs) * 2)
    e = np.minimum(1, t / a) * np.minimum(1, (dur - t) / .3)
    return x * e

CHORDS = {  # root (bass), chord tones (pluck)
    'Am': (110.0, [440.0, 523.25, 659.25, 880.0]),
    'F': (87.31, [349.23, 440.0, 523.25, 698.46]),
    'C': (130.81, [392.0, 523.25, 659.25, 783.99]),
    'G': (98.0, [392.0, 493.88, 587.33, 783.99]),
}
PROG = ['Am', 'F', 'C', 'G']


def music():
    L = np.zeros((N, 2))
    beat = .5
    def bar_chord(t, origin):
        return CHORDS[PROG[int((t - origin) // 2) % 4]]
    # intro pad (lock screen) and soft pulse
    place(L, pad([220, 261.63, 329.63], 3.0, 1.0) * .18, 0.0)
    for b in np.arange(1.0, 7.0, beat):
        place(L, kick() * (.35 if b < 3 else .55), b) if int(b / beat) % 2 == 0 else None
    # typing section: hats + plucks
    for i, b in enumerate(np.arange(3.0, 7.0, beat / 2)):
        place(L, hat(), b, .5, pan=.3 if i % 2 else -.3)
    for i, b in enumerate(np.arange(3.0, 7.0, beat)):
        root, tones = bar_chord(b, 3.0)
        place(L, pluck(tones[i % 4], .5, .6) * .18, b, pan=-.25 if i % 2 else .25)
    place(L, pad([220, 261.63, 329.63], 4.0, .3) * .12, 3.0)
    # 7.0 hard stop, then tension pad + riser into the drop at 10.0
    place(L, pad([220, 311.13, 415.3], 2.6, 1.2) * .16, 7.35)
    rt = np.arange(int(SR * 2.65)) / SR
    riser = lp(noise(2.65), .05 + .4 * (rt / 2.65)) * (rt / 2.65) ** 2 * .5
    sweep = np.sin(2 * np.pi * np.cumsum(200 + 900 * (rt / 2.65) ** 2) / SR) * (rt / 2.65) ** 3 * .12
    place(L, add(riser, sweep), 7.35)
    # main groove 10.0–23.5 and 24.0–28.0
    for start, end in ((10.0, 23.5), (24.0, 28.0)):
        for i, b in enumerate(np.arange(start, end, beat)):
            place(L, kick(), b, .7)
            if i % 2 == 1:
                place(L, clap(), b, .55)
            place(L, hat(open_=True), b + beat / 2, .55, pan=.35)
            place(L, hat(), b + beat / 4, .3, pan=-.35); place(L, hat(), b + 3 * beat / 4, .3, pan=-.35)
            root, tones = bar_chord(b, start)
            place(L, bass(root, beat / 2), b, .32); place(L, bass(root * 2, beat / 2), b + beat / 2, .22)
        for i, b in enumerate(np.arange(start, end, beat / 2)):
            root, tones = bar_chord(b, start)
            arp = [0, 2, 1, 3, 2, 1, 3, 2][i % 8]
            place(L, pluck(tones[arp], .45, .55) * .14, b, pan=-.3 if i % 2 else .3)
        for b in np.arange(start, end, 2.0):
            root, tones = bar_chord(b, start)
            place(L, pad([f / 2 for f in tones[:3]], min(2.0, end - b), .2) * .10, b)
    # pre-drop riser into the end card
    rt = np.arange(int(SR * .5)) / SR
    place(L, lp(noise(.5), .3) * (rt / .5) ** 2 * .4, 23.5)
    # outro: final chord rings out
    place(L, pad([261.63, 329.63, 392.0, 587.33], 2.0, .05) * .22, 28.0)
    for k, f in enumerate([523.25, 659.25, 783.99, 1046.5]):
        place(L, pluck(f, 1.9, .7) * .2, 28.0 + k * .06)
    place(L, kick(), 28.0, .8)
    return L


def main():
    events = json.load(open(sys.argv[1])); out = sys.argv[2]
    mus = music()
    sfx = np.zeros((N, 2)); vox = np.zeros((N, 2))
    files = {n: load(n) for n in ['buzz', 'ding', 'whoosh', 'glitch', 'sparkle', 'pop']}
    # level the generated effects (the buzz came back near full scale)
    def to_rms(x, db):
        return x * (10 ** (db / 20) / (np.sqrt((x ** 2).mean()) + 1e-9))
    b = files['buzz'][: int(SR * .9)]; b[-int(SR * .15):] *= np.linspace(1, 0, int(SR * .15))[:, None]
    files['buzz'] = to_rms(b, -24)
    files['glitch'] = to_rms(files['glitch'], -20)
    for n in ('ding', 'whoosh', 'sparkle', 'pop'):
        files[n] = to_rms(files[n], -20)
    for e in events:
        t, s, v = e['t'], e['s'], e['v']
        if s == 'key': place(sfx, key_click(rng.uniform(.9, 1.1)), t, .45 * v, pan=rng.uniform(-.2, .2))
        elif s == 'space': place(sfx, key_click(.75), t, .45 * v)
        elif s == 'del': place(sfx, del_click(), t, .45 * v)
        elif s == 'tick': place(sfx, tick(), t, .5 * v)
        elif s == 'thock': place(sfx, thock(), t, .7 * v)
        elif s.startswith('mood'): place(sfx, mood(int(s[4:])), t, .55 * v)
        elif s == 'boom': place(sfx, boom(), t, .8 * v)
        elif s == 'pop':
            c = files['pop']; r = rng.uniform(.9, 1.25)
            idx = np.arange(0, len(c) - 1, r).astype(int)
            place(sfx, c[idx], t, .55 * v)
        elif s == 'whooshS': place(sfx, files['whoosh'][::2], t, .5 * v)
        elif s in files: place(sfx, files[s], t, .8 * v)
    VO = [('vo1', .4), ('vo2', 3.15), ('vo3', 7.1), ('vo4', 10.05), ('vo5', 15.6), ('vo6', 20.2), ('vo7', 24.6)]
    duck = np.ones(N)
    for name, t in VO:
        c = load(name); place(vox, c, t, 1.0)
        i, j = int(t * SR), int((t + len(c) / SR) * SR)
        duck[max(0, i - 2000):j + 4000] = .3
    duck = np.convolve(duck, np.ones(2205) / 2205, mode='same')   # 50 ms smoothing
    mix = mus * duck[:, None] * .5 + sfx * .85 + vox * 1.6
    # fade the very end, soft-limit, normalize
    mix[-int(SR * .4):] *= np.linspace(1, 0, int(SR * .4))[:, None]
    mix = np.tanh(mix * 1.1)
    mix /= np.abs(mix).max() / 0.89
    pcm = (mix * 32767).astype('<i2').tobytes()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', '-', out], input=pcm, check=True)
    print('wrote', out)


if __name__ == '__main__':
    main()
