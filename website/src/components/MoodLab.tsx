import { useEffect, useState } from 'react';

import { DEFAULT_MOOD, MOODS } from '../lib/moods';
import { IMG } from '../lib/site';

export type LabText = {
  moods: { name: string; voice: string; tagline: string }[];
  /** `out` holds the five rewrites, in mood order. */
  rewrites: { text: string; out: string[] }[];
  yourText: string;
  withMood: string;
  moodsA11y: string;
  textsA11y: string;
};

/** Pick a text and a mood, and see the same words in that mood's voice. */
export default function MoodLab({ t }: { t: LabText }) {
  const [mood, setMood] = useState(DEFAULT_MOOD);
  const [text, setText] = useState(0);
  const [shown, setShown] = useState({ mood: DEFAULT_MOOD, text: 0 });
  const swapping = shown.mood !== mood || shown.text !== text;

  useEffect(() => {
    if (!swapping) return;
    const timer = window.setTimeout(() => setShown({ mood, text }), 120);
    return () => clearTimeout(timer);
  }, [mood, text, swapping]);

  const m = t.moods[shown.mood];

  return (
    <div className="lab">
      <div className="lab__moods" role="group" aria-label={t.moodsA11y}>
        {MOODS.map((item, i) => (
          <button key={item.id} type="button" className="moodrow" aria-pressed={i === mood} onClick={() => setMood(i)}>
            <img src={IMG.mascot(item.id, 240)} alt="" width="444" height="430" loading="lazy" />
            <span>
              <strong>{t.moods[i].name}</strong>
              <span>{t.moods[i].voice}</span>
            </span>
          </button>
        ))}
      </div>

      <div className="lab__panel glass" style={{ ['--c' as string]: MOODS[shown.mood].color }}>
        <div>
          <p className="lab__label">{t.yourText}</p>
          <div className="lab__texts" role="group" aria-label={t.textsA11y}>
            {t.rewrites.map((r, i) => (
              <button key={r.text} type="button" className="chip" aria-pressed={i === text} onClick={() => setText(i)}>
                {r.text}
              </button>
            ))}
          </div>
        </div>
        <div aria-live="polite">
          <p className="lab__label">{t.withMood.replace('{mood}', m.name)}</p>
          <p className="lab__result" data-swapping={swapping}>
            {t.rewrites[shown.text].out[shown.mood]}
          </p>
        </div>
        <p className="lab__plain">{m.tagline}</p>
      </div>
    </div>
  );
}
