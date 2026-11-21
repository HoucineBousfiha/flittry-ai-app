"""Soundtrack for the "Planet Phone" documentary promo (34 s): comic pizzicato under the field-cam scenes,
a reveal, then the Flittry beat. Reuses the synths in mix.py. Usage: python3 mix_doc.py <events.json> <out.wav>"""
import json, subprocess, sys
import numpy as np
import mix as base
from mix import SR, place, pluck, pad, kick, clap, hat, bass, tone, add, key_click, del_click, thock, tick, mood, boom, CHORDS, PROG

DUR = 34.0
N = int(SR * DUR)
base.N = N
rng = np.random.default_rng(11)


def load(name, folder):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{base.HERE}/{folder}/{name}.wav', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).copy()


def to_rms(x, db):
    return x * (10 ** (db / 20) / (np.sqrt((x ** 2).mean()) + 1e-9))


def pizz(f, dur=.22):
    return pluck(f, dur, .35) * 1.3


def music():
    L = np.zeros((N, 2))
    # comic pizzicato, D minor, 100 bpm eighths
    line = [146.83, 220.0, 174.61, 220.0, 146.83, 220.0, 174.61, 220.0, 164.81, 220.0, 196.0, 220.0, 138.59, 220.0, 164.81, 220.0]
    t, i = .4, 0
    while t < 16.5:
        step = .3 if not (9.8 <= t < 13.3) else lerp_step(t)
        up = 1.0 if not (9.8 <= t < 13.3) else 2 ** ((t - 9.8) / 3.5)
        f = line[i % len(line)] * up
        place(L, pizz(f), t, .3 if t < 13.6 else .2, pan=-.2 if i % 2 else .2)
        if i % 4 == 0 and not (9.8 <= t < 13.3):
            place(L, pizz(73.42, .35), t, .35)
        t += step; i += 1
    place(L, pad([73.42, 110.0], 13.0, 1.5) * .12, .4)          # low cello-ish drone
    place(L, pad([69.3, 103.83], 1.8, .3) * .14, 16.9)            # tension after the scratch
    place(L, pad([293.66, 369.99, 440.0, 587.33], 3.0, .4) * .16, 18.65)   # the reveal (D major)
    for k, f in enumerate([587.33, 739.99, 880.0, 1174.66]):
        place(L, pluck(f, 1.6, .7) * .16, 18.9 + k * .09)
    beat = .5
    for start, end in ((21.6, 29.8), (30.0, 32.5)):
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
    place(L, pad([261.63, 329.63, 392.0, 587.33], 1.5, .05) * .22, 32.5)
    for k, f in enumerate([523.25, 659.25, 783.99, 1046.5]):
        place(L, pluck(f, 1.4, .7) * .2, 32.5 + k * .06)
    place(L, kick(), 32.5, .8)
    return L


def lerp_step(t):   # time-lapse accelerando: eighths -> sixteenths
    return .3 - .17 * min(1, (t - 9.8) / 2.5)


def main():
    events = json.load(open(sys.argv[1])); out = sys.argv[2]
    mus = music(); sfx = np.zeros((N, 2)); vox = np.zeros((N, 2))
    F = {n: load(n, 'audio') for n in ['buzz', 'ding', 'whoosh', 'sparkle', 'pop']}
    F.update({n: load(n, 'audio-doc') for n in ['crickets', 'beep', 'gasp', 'scratch', 'chime', 'tada']})
    b = F['buzz'][: int(SR * .9)]; b[-int(SR * .15):] *= np.linspace(1, 0, int(SR * .15))[:, None]; F['buzz'] = to_rms(b, -24)
    for n, db in [('ding', -20), ('whoosh', -20), ('sparkle', -20), ('pop', -20), ('beep', -22), ('gasp', -22), ('scratch', -18), ('chime', -21), ('tada', -21)]:
        F[n] = to_rms(F[n], db)
    c = F['crickets'][: int(SR * 18.4)].copy(); c[-int(SR * .4):] *= np.linspace(1, 0, int(SR * .4))[:, None]; F['crickets'] = to_rms(c, -32)
    for e in events:
        t, s, v = e['t'], e['s'], e['v']
        if s == 'key': place(sfx, key_click(rng.uniform(.9, 1.1)), t, .45 * v)
        elif s == 'space': place(sfx, key_click(.75), t, .45 * v)
        elif s == 'del': place(sfx, del_click(), t, .45 * v)
        elif s == 'tick': place(sfx, tick(), t, .5 * v)
        elif s == 'tickTL': place(sfx, tone(2400 if int(t * 10) % 2 else 1800, .03, .01, (1,)) * .6, t, .5 * v)
        elif s == 'thock': place(sfx, thock(), t, .7 * v)
        elif s.startswith('mood'): place(sfx, mood(int(s[4:])), t, .55 * v)
        elif s == 'boom': place(sfx, boom(), t, .8 * v)
        elif s == 'pop':
            cl = F['pop']; idx = np.arange(0, len(cl) - 1, rng.uniform(.9, 1.25)).astype(int); place(sfx, cl[idx], t, .55 * v)
        elif s == 'whooshS': place(sfx, F['whoosh'][::2], t, .5 * v)
        elif s in F: place(sfx, F[s], t, .8 * v)
    VO = [('n1', .5), ('n2', 5.6), ('n3', 9.8), ('n4', 13.8), ('n5', 18.9), ('n6', 21.8), ('n7', 26.4), ('n8', 30.2)]
    duck = np.ones(N)
    for name, t in VO:
        cl = load(name, 'audio-doc'); place(vox, cl, t)
        i, j = int(t * SR), int((t + len(cl) / SR) * SR); duck[max(0, i - 2000):j + 4000] = .35
    duck = np.convolve(duck, np.ones(2205) / 2205, mode='same')
    mix = mus * duck[:, None] * .55 + sfx * .85 + vox * 1.6
    mix[-int(SR * .4):] *= np.linspace(1, 0, int(SR * .4))[:, None]
    mix = np.tanh(mix * 1.1); mix /= np.abs(mix).max() / .89
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', '-', out], input=(mix * 32767).astype('<i2').tobytes(), check=True)
    print('wrote', out)


if __name__ == '__main__':
    main()
