"""Soundtrack for "Stage Fright" (32 s): heartbeat panic, a playful rescue, the crowd going wild, a tape-stop glitch,
then the Flittry beat. Reuses the synths in mix.py. Usage: python3 mix_stage.py <events.json> <out.wav>"""
import json, subprocess, sys
import numpy as np
import mix as base
from mix import SR, place, pluck, pad, kick, clap, hat, bass, tone, key_click, thock, tick, mood, boom, CHORDS, PROG

DUR = 32.0
N = int(SR * DUR)
rng = np.random.default_rng(21)


def load(name, folder):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{base.HERE}/{folder}/{name}.wav', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).copy()


def to_rms(x, db):
    return x * (10 ** (db / 20) / (np.sqrt((x ** 2).mean()) + 1e-9))


def heart():
    def thump(f, d):
        t = np.arange(int(SR * d)) / SR
        return np.sin(2 * np.pi * np.cumsum(f * (1 + .6 * np.exp(-t * 40))) / SR) * np.exp(-t * 14)
    a, b = thump(55, .25), thump(48, .25) * .7
    out = np.zeros(int(SR * .45)); out[:len(a)] += a; out[int(SR * .17):int(SR * .17) + len(b)] += b
    return out


def tape_stop(x, start, dur=.6):   # slow the music down to a stop at `start`
    i, n = int(start * SR), int(dur * SR)
    seg_ = x[i:i + n * 2].copy()
    pos = np.cumsum(np.linspace(1, 0, n)); pos = pos[pos < len(seg_) - 1].astype(int)
    out = seg_[pos] * np.linspace(1, 0, len(pos))[:, None]
    x[i:] = 0; x[i:i + len(out)] = out
    return x


def music():
    L = np.zeros((N, 2))
    place(L, pad([55.0, 82.41], 8.8, 2.0) * .14, 2.6)                    # tense drone under the panic
    place(L, pad([110.0, 116.54], 3.0, 2.5) * .06, 8.2)                  # dissonant swell before the feedback
    # the rescue: bouncy major pizzicato, 120 bpm
    line = [523.25, 659.25, 783.99, 659.25, 587.33, 698.46, 880.0, 698.46]
    for i, b in enumerate(np.arange(11.55, 15.0, .25)):
        place(L, pluck(line[i % 8], .25, .35) * .22, b, pan=-.25 if i % 2 else .25)
        if i % 2 == 0: place(L, pluck(130.81 if (i // 8) % 2 == 0 else 146.83, .35, .4) * .3, b)
        if i % 2 == 1: place(L, hat(), b, .35)
    # the crowd goes wild: big major hit
    place(L, pad([261.63, 329.63, 392.0, 523.25], 1.9, .02) * .25, 16.45)
    for k, f in enumerate([523.25, 659.25, 783.99, 1046.5]): place(L, pluck(f, 1.5, .7) * .22, 16.45 + k * .05)
    place(L, kick(), 16.45, .9)
    for i, b in enumerate(np.arange(16.95, 18.3, .25)):
        place(L, pluck([523.25, 659.25, 783.99, 1046.5][i % 4], .3, .5) * .15, b)
        if i % 2 == 0: place(L, kick(), b, .5)
    L = tape_stop(L, 18.3)
    # the real app: Flittry groove
    beat = .5
    for start, end in ((20.3, 26.9), (27.1, 30.5)):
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
    place(L, pad([261.63, 329.63, 392.0, 587.33], 1.5, .05) * .22, 30.5)
    for k, f in enumerate([523.25, 659.25, 783.99, 1046.5]): place(L, pluck(f, 1.4, .7) * .2, 30.5 + k * .06)
    place(L, kick(), 30.5, .8)
    return L


def main():
    events = json.load(open(sys.argv[1])); out = sys.argv[2]
    mus = music(); sfx = np.zeros((N, 2)); vox = np.zeros((N, 2))
    F = {n: load(n, 'audio') for n in ['ding', 'whoosh', 'sparkle', 'pop', 'glitch']}
    F.update({n: load(n, 'audio-doc') for n in ['crickets', 'scratch']})
    F.update({n: load(n, 'audio-stage') for n in ['clunk', 'murmur', 'cough', 'feedback', 'cheer', 'rewind', 'confetti']})
    for n, db in [('ding', -20), ('whoosh', -20), ('sparkle', -20), ('pop', -20), ('glitch', -24), ('scratch', -18), ('clunk', -16),
                  ('cough', -20), ('feedback', -22), ('cheer', -17), ('rewind', -20), ('confetti', -20)]:
        F[n] = to_rms(F[n], db)
    m = F['murmur'][: int(SR * 3.2)].copy(); m[-int(SR * .8):] *= np.linspace(1, 0, int(SR * .8))[:, None]; F['murmur'] = to_rms(m, -28)
    c = F['crickets'][: int(SR * 2.2)].copy(); c[:int(SR * .2)] *= np.linspace(0, 1, int(SR * .2))[:, None]; c[-int(SR * .5):] *= np.linspace(1, 0, int(SR * .5))[:, None]
    F['crickets'] = to_rms(c, -24)
    for e in events:
        t, s, v = e['t'], e['s'], e['v']
        if s == 'tick': place(sfx, tick(), t, .5 * v)
        elif s == 'blip': place(sfx, tone(880, .08, .03, (1, .3)) * .6, t, .5 * v)
        elif s == 'heart': place(sfx, heart(), t, .45 * v)
        elif s == 'thock': place(sfx, thock(), t, .7 * v)
        elif s.startswith('mood'): place(sfx, mood(int(s[4:])), t, .55 * v)
        elif s == 'boom': place(sfx, boom(), t, .8 * v)
        elif s == 'pop':
            cl = F['pop']; idx = np.arange(0, len(cl) - 1, rng.uniform(.9, 1.25)).astype(int); place(sfx, cl[idx], t, .55 * v)
        elif s == 'whooshS': place(sfx, F['whoosh'][::2], t, .5 * v)
        elif s in F: place(sfx, F[s], t, .8 * v)
    VO = [('g1', 2.6), ('g2', 7.4), ('s1', 11.55), ('s2', 13.75), ('g3', 15.0), ('v1', 18.75), ('v2', 21.3), ('v3', 27.6)]
    duck = np.ones(N)
    for name, t in VO:
        cl = load(name, 'audio-stage'); place(vox, cl, t)
        i, j = int(t * SR), int((t + len(cl) / SR) * SR); duck[max(0, i - 2000):j + 4000] = .35
    duck = np.convolve(duck, np.ones(2205) / 2205, mode='same')
    mix = mus * duck[:, None] * .55 + sfx * .85 + vox * 1.6
    mix[-int(SR * .4):] *= np.linspace(1, 0, int(SR * .4))[:, None]
    mix = np.tanh(mix * 1.1); mix /= np.abs(mix).max() / .89
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', '-', out], input=(mix * 32767).astype('<i2').tobytes(), check=True)
    print('wrote', out)


if __name__ == '__main__':
    main()
