/**
 * Key sounds made in the browser (no audio files): a short "thock" when a key goes down
 * and a lighter tick when it comes back. Browsers only allow sound after the visitor has
 * clicked or typed, so the first call from a real press is what starts it.
 */
let ctx: AudioContext | null = null;
let noise: AudioBuffer | null = null;

function context() {
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.08), ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

/** `size` 0 = a letter key, 1 = the space bar: bigger keys sound lower and fuller. */
export function keySound(kind: 'down' | 'up', size = 0) {
  const ac = context();
  if (!ac || !noise || ac.state !== 'running') return;
  const now = ac.currentTime;
  const down = kind === 'down';
  const vary = 0.94 + Math.random() * 0.12;

  // The body of the sound: a quick low thump.
  const osc = ac.createOscillator();
  const body = ac.createGain();
  const from = (down ? 190 : 260) * vary * (1 - size * 0.35);
  osc.type = 'sine';
  osc.frequency.setValueAtTime(from, now);
  osc.frequency.exponentialRampToValueAtTime(from * 0.5, now + 0.07);
  body.gain.setValueAtTime(down ? 0.16 + size * 0.06 : 0.05, now);
  body.gain.exponentialRampToValueAtTime(0.0001, now + (down ? 0.09 + size * 0.04 : 0.05));
  osc.connect(body).connect(ac.destination);
  osc.start(now);
  osc.stop(now + 0.16);

  // The click on top: filtered noise, a few milliseconds long.
  const src = ac.createBufferSource();
  const filter = ac.createBiquadFilter();
  const click = ac.createGain();
  src.buffer = noise;
  filter.type = 'bandpass';
  filter.frequency.value = (down ? 1700 : 2600) * vary * (1 - size * 0.3);
  filter.Q.value = 1.1;
  click.gain.setValueAtTime(down ? 0.11 : 0.045, now);
  click.gain.exponentialRampToValueAtTime(0.0001, now + (down ? 0.045 : 0.03));
  src.connect(filter).connect(click).connect(ac.destination);
  src.start(now);
}
