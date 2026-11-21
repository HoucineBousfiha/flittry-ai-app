"""Soundtrack for "Defuse" (32 s): trailer pulse + siren, rising tension, silence at the snip, a sweet release,
then the Flittry beat. Reuses the synths in mix.py. Usage: python3 mix_defuse.py <events.json> <out.wav>"""
import json, subprocess, sys
import numpy as np
import mix as base
from mix import SR, place, pluck, pad, kick, clap, hat, bass, tone, add, noise, hp, env, key_click, thock, tick, mood, boom, CHORDS, PROG

DUR = 32.0
N = int(SR * DUR)
rng = np.random.default_rng(31)


def load(name, folder):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{base.HERE}/{folder}/{name}.wav', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).copy()


def to_rms(x, db):
    return x * (10 ** (db / 20) / (np.sqrt((x ** 2).mean()) + 1e-9))


def beep():
    return tone(2600, .09, .05, (1, .2)) * .7

def snip():
    c = hp(noise(.05) * env(int(SR * .05), .0005, .01), .7)
    return add(c, np.concatenate([np.zeros(int(SR * .045)), c * .8]), tone(5200, .04, .01, (1,)) * .3)


def music():
    L = np.zeros((N, 2))
    # trailer ostinato: low D sixteenths at 140 bpm, accents on the beat; tighter and higher from 9 s
    t, i = 1.0, 0
    while t < 16.0:
        step = (60 / 140) / 4 if t < 9 else lerp_step(t)
        f = 73.42 if (i // 8) % 2 == 0 else 77.78
        if t >= 9: f *= 2 ** (seg(t, 9, 16) * .5)
        place(L, pluck(f, .14, .3) * (.32 if i % 4 == 0 else .18), t)
        if i % 8 == 0: place(L, kick(), t, .6)
        t += step; i += 1
    place(L, pad([36.71, 55.0, 110.0], 15.0, 1.5) * .12, 1.0)              # dark drone
    place(L, pad([220.0, 233.08], 7.0, 6.0) * .06, 9.0)                      # dissonant rising tension
    rt = np.arange(int(SR * 2.4)) / SR
    place(L, np.sin(2 * np.pi * np.cumsum(300 + 1500 * (rt / 2.4) ** 2) / SR) * (rt / 2.4) ** 3 * .08, 13.6)
    L[int(16.0 * SR):int(16.9 * SR)] = 0                                    # the freeze: silence
    # the release: sweet arps over hearts
    for k, b in enumerate(np.arange(16.9, 19.2, .2)):
        place(L, pluck([523.25, 659.25, 783.99, 1046.5, 783.99, 659.25][k % 6], .5, .6) * .17, b, pan=-.25 if k % 2 else .25)
    place(L, pad([261.63, 329.63, 392.0], 2.4, .3) * .14, 16.9)
    # the real app: Flittry groove
    beat = .5
    for start, end in ((19.3, 26.4), (26.6, 30.0)):
        for i, b in enumerate(np.arange(start, end, beat)):
            place(L, kick(), b, .7)
            if i % 2 == 1: place(L, clap(), b, .5)
            place(L, hat(open_=True), b + beat / 2, .5, pan=.35)
            place(L, hat(), b + beat / 4, .28, pan=-.35); place(L, hat(), b + 3 * beat / 4, .28, pan=-.35)
            root, tones = CHORDS[PROG[int((b - start) // 2) % 4]]
            place(L, bass(root, beat / 2), b, .3); place(L, bass(root * 2, beat / 2), b + beat / 2, .2)
        for i, b in enumerate(np.arange(start, end, beat / 2)):
            root, tones = CHORDS[PROG[int((b - start) // 2) % 4]]
            place(L, pluck(tones[[0, 2, 1, 3, 2, 1, 3, 2][i % 8]], .45, .55) * .13, b, pan=-.3 if i % 2 else .3)
        for b in np.arange(start, end, 2.0):
            root, tones = CHORDS[PROG[int((b - start) // 2) % 4]]
            place(L, pad([f / 2 for f in tones[:3]], min(2.0, end - b), .2) * .09, b)
    place(L, pad([261.63, 329.63, 392.0, 587.33], 2.0, .05) * .22, 30.0)
    for k, f in enumerate([523.25, 659.25, 783.99, 1046.5]): place(L, pluck(f, 1.8, .7) * .2, 30.0 + k * .06)
    place(L, kick(), 30.0, .8)
    return L


def seg(t, a, b):
    return min(1, max(0, (t - a) / (b - a)))


def lerp_step(t):
    return (60 / 140) / 4 * (1 - .45 * seg(t, 9, 15.5))


def main():
    events = json.load(open(sys.argv[1])); out = sys.argv[2]
    mus = music(); sfx = np.zeros((N, 2)); vox = np.zeros((N, 2))
    F = {n: load(n, 'audio') for n in ['ding', 'whoosh', 'sparkle', 'pop']}
    F.update({n: load(n, 'audio-stage') for n in ['confetti']})
    F.update({n: load(n, 'audio-defuse') for n in ['braam', 'buzzer', 'siren', 'swell']})
    for n, db in [('ding', -20), ('whoosh', -20), ('sparkle', -20), ('pop', -20), ('confetti', -20), ('braam', -14), ('buzzer', -17), ('swell', -20)]:
        F[n] = to_rms(F[n], db)
    sr_ = F['siren']; loop = np.concatenate([sr_] * 4)[: int(SR * 15)].copy()
    loop[-int(SR * .3):] *= np.linspace(1, 0, int(SR * .3))[:, None]; F['siren'] = to_rms(loop, -30)
    for e in events:
        t, s, v = e['t'], e['s'], e['v']
        if s == 'key': place(sfx, key_click(rng.uniform(.9, 1.1)), t, .45 * v)
        elif s == 'beep': place(sfx, beep(), t, .6 * v)
        elif s == 'snip': place(sfx, snip(), t, 1.0 * v)
        elif s == 'tick': place(sfx, tick(), t, .5 * v)
        elif s == 'thock': place(sfx, thock(), t, .7 * v)
        elif s.startswith('mood'): place(sfx, mood(int(s[4:])), t, .55 * v)
        elif s == 'boom': place(sfx, boom(), t, .8 * v)
        elif s == 'pop':
            cl = F['pop']; idx = np.arange(0, len(cl) - 1, rng.uniform(.9, 1.25)).astype(int); place(sfx, cl[idx], t, .55 * v)
        elif s == 'whooshS': place(sfx, F['whoosh'][::2], t, .5 * v)
        elif s in F: place(sfx, F[s], t, .8 * v)
    sfx[int(16.05 * SR):int(16.85 * SR)] *= .15          # let the freeze breathe (keep the snip itself)
    VO = [('n1', .5), ('n2', 4.5), ('h1', 9.2), ('s1', 13.3), ('n3', 20.4), ('n4', 27.4)]
    duck = np.ones(N)
    for name, t in VO:
        cl = load(name, 'audio-defuse'); place(vox, cl, t)
        i, j = int(t * SR), int((t + len(cl) / SR) * SR); duck[max(0, i - 2000):j + 4000] = .35
    duck = np.convolve(duck, np.ones(2205) / 2205, mode='same')
    mix = mus * duck[:, None] * .55 + sfx * .85 + vox * 1.6
    mix[-int(SR * .4):] *= np.linspace(1, 0, int(SR * .4))[:, None]
    mix = np.tanh(mix * 1.1); mix /= np.abs(mix).max() / .89
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', '-', out], input=(mix * 32767).astype('<i2').tobytes(), check=True)
    print('wrote', out)


if __name__ == '__main__':
    main()
