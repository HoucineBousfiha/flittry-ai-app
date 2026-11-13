import { Component, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react';

import { DEFAULT_MOOD, MOODS } from '../../lib/moods';
import { IMG } from '../../lib/site';
import type { KeyText, SceneApi } from './Scene';

export type HeroText = {
  moods: { name: string; reply: string }[];
  incoming: string;
  theyWrote: string;
  read: string;
  replyBy: string;
  writtenIn: string;
  hint: string;
  sound: string;
  pick: string;
};
const fill = (text: string, mood: string) => text.replace('{mood}', mood);

const Scene = lazy(() => import('./Scene'));

/** WebGL can fail (old phone, blocked GPU): the picture drawn in HTML stays instead. */
class Safe extends Component<{ children: ReactNode; onFail: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onFail();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function useDark() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const root = document.documentElement;
    const media = matchMedia('(prefers-color-scheme: dark)');
    const read = () => setDark(root.dataset.theme ? root.dataset.theme === 'dark' : media.matches);
    read();
    const watch = new MutationObserver(read);
    watch.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    media.addEventListener('change', read);
    return () => {
      watch.disconnect();
      media.removeEventListener('change', read);
    };
  }, []);
  return dark;
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    const read = () => setReduced(media.matches);
    read();
    media.addEventListener('change', read);
    return () => media.removeEventListener('change', read);
  }, []);
  return reduced;
}

/** The opening demo: the keys type the name, then a touch holds the space bar and slides through every mood, once. */
const DEMO_KEYS = ['KeyF', 'KeyL', 'KeyI', 'KeyT', 'KeyT', 'KeyR', 'KeyY'];
const DEMO = [2, 3, 4, 3, 2, 1, 0, 1, 2];

export default function HeroStage({ t, keys }: { t: HeroText; keys: KeyText }) {
  const names = useMemo(() => t.moods.map((m) => m.name), [t]);
  const [mood, setMood] = useState(DEFAULT_MOOD);
  const [shown, setShown] = useState(DEFAULT_MOOD);
  const [swapping, setSwapping] = useState(false);
  const [holding, setHolding] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [inView, setInView] = useState(true);
  const dark = useDark();
  const still = useReducedMotion();
  const stage = useRef<HTMLDivElement>(null);
  const demo = useRef<number[]>([]);
  const api = useRef<SceneApi>(null);
  const held = useRef(false);
  const [sound, setSound] = useState(true);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem('flittry-sound') === 'off') setSound(false);
    } catch {}
  }, []);
  const toggleSound = () => {
    setSound((on) => {
      try {
        localStorage.setItem('flittry-sound', on ? 'off' : 'on');
      } catch {}
      return !on;
    });
  };

  const stopDemo = useCallback(() => {
    demo.current.forEach(clearTimeout);
    demo.current = [];
  }, []);

  useEffect(() => {
    setMounted(true);
    try {
      const c = document.createElement('canvas');
      if (!c.getContext('webgl2') && !c.getContext('webgl')) setFailed(true);
    } catch {
      setFailed(true);
    }
  }, []);

  // The reply swaps under a short blur, so the eye reads one bubble changing, not two.
  useEffect(() => {
    if (mood === shown) return;
    setSwapping(true);
    const t = window.setTimeout(() => {
      setShown(mood);
      setSwapping(false);
    }, 110);
    return () => clearTimeout(t);
  }, [mood, shown]);

  // Draw only while the hero is on screen.
  useEffect(() => {
    if (!stage.current) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.05 });
    io.observe(stage.current);
    return () => io.disconnect();
  }, []);

  // Play the demo once the scene is drawn. Any touch from the visitor ends it.
  useEffect(() => {
    if (!ready || still) return;
    const at = (ms: number, fn: () => void) => demo.current.push(window.setTimeout(fn, ms));
    DEMO_KEYS.forEach((code, i) => at(700 + i * 130, () => api.current?.tap(code)));
    const start = 700 + DEMO_KEYS.length * 130 + 450;
    at(start, () => setHolding(true));
    DEMO.forEach((m, i) => at(start + 400 + i * 560, () => setMood(m)));
    const end = start + 400 + DEMO.length * 560 + 250;
    at(end, () => setHolding(false));
    at(end + 350, () => api.current?.tap('Enter', 160));
    return stopDemo;
  }, [ready, still, stopDemo]);

  const pick = useCallback(
    (i: number) => {
      stopDemo();
      setMood(i);
    },
    [stopDemo],
  );

  const moodAt = (e: PointerEvent) => {
    const box = stage.current!.getBoundingClientRect();
    const rel = (e.clientX - box.left) / box.width;
    return Math.max(0, Math.min(4, Math.floor(((rel - 0.1) / 0.8) * 5)));
  };
  // While the space bar is held, sliding sideways moves through the moods.
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (held.current) setMood(moodAt(e));
  };
  const onSpace = useCallback((down: boolean) => {
    held.current = down;
    setHolding(down);
  }, []);
  // Return "sends" the reply: the bubble answers with a small pop.
  const onReturn = useCallback(() => {
    setSent(true);
    window.setTimeout(() => setSent(false), 420);
  }, []);

  const current = { ...MOODS[shown], ...t.moods[shown] };

  return (
    <div className="stage" data-loaded={ready || failed}>
      <div className="chat" aria-live="polite">
        <p className="bubble bubble--in">
          <span className="sr-only">{t.theyWrote} </span>
          <span className="bubble__text">{t.incoming}</span>
        </p>
        <p className="chat__read"><span>
          <svg viewBox="0 0 24 16" width="18" height="12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m1.5 8.5 4 4 8-9M10.5 12.5l1 1 9-10" />
          </svg>
          {t.read}
          </span>
        </p>
        {/* A slot of fixed height: a reply of one line or two never moves what is under it. */}
        <div className="chat__slot">
          <p className="bubble bubble--out" data-swapping={swapping} data-sent={sent}>
            <span className="sr-only">{fill(t.replyBy, current.name)} </span>
            <span className="bubble__text">{current.reply}</span>
          </p>
        </div>
        <p className="chat__meta" data-swapping={swapping}><span>
          <img src={IMG.mascot(current.id, 96)} alt="" width="22" height="21" />
          {fill(t.writtenIn, current.name)}
          </span>
        </p>
      </div>

      <div ref={stage} className="stage__scene" data-ready={ready && !failed} data-fallback={failed} onPointerDown={stopDemo} onPointerMove={onMove}>
        {/* While the 3D scene loads: its outline, in the same place and shape. */}
        <div className="skeleton" data-hide={ready || failed} aria-hidden="true">
          <div className="skeleton__box">
            <div className="skeleton__tiles">
              {[-2, -1, 0, 1, 2].map((o) => (
                <span key={o} style={{ ['--o' as string]: o }} />
              ))}
            </div>
            <div className="skeleton__board">
              {[10, 9, 9, 3].map((n, row) => (
                <div key={row} data-row={row}>
                  {Array.from({ length: n }, (_, i) => (
                    <span key={i} />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
        {/* The same picture in HTML, shown only when the browser cannot draw the 3D scene. */}
        <div className="arc" aria-hidden="true">
          {MOODS.map((m, i) => (
            <span key={m.id} className="arc__tile" data-on={i === mood} style={{ ['--o' as string]: i - 2, ['--c' as string]: m.color }}>
              <img src={IMG.mascot(m.id, 480)} alt="" width="444" height="430" />
            </span>
          ))}
        </div>
        {mounted && !failed && (
          <Safe onFail={() => setFailed(true)}>
            <Suspense fallback={null}>
              <Scene api={api} names={names} keys={keys} mood={mood} holding={holding} dark={dark} still={still} running={inView} sound={sound} onHover={pick} onSpace={onSpace} onReturn={onReturn} onReady={() => setReady(true)} />
            </Suspense>
          </Safe>
        )}
      </div>

      <div className="stage__controls">
        <div className="moodkeys" role="group" aria-label={t.pick}>
          {MOODS.map((m, i) => (
            <button key={m.id} type="button" className="moodkey" aria-pressed={i === mood} onClick={() => pick(i)} style={{ ['--c' as string]: m.color }}>
              <span className="moodkey__dot" />
              {t.moods[i].name}
            </button>
          ))}
        </div>
        <button type="button" className="icon-btn stage__sound" aria-pressed={sound} aria-label={t.sound} onClick={toggleSound}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 9.5v5h3.5L12 18V6L7.5 9.5H4Z" />
            {sound ? <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" /> : <path d="m16 9.5 5 5m0-5-5 5" />}
          </svg>
        </button>
      </div>
      <p className="stage__hint">{t.hint}</p>
    </div>
  );
}
