import { describe, expect, it } from 'vitest';

import { FACES, FACES_BY_MOOD, getFace, readSignals, suggestFaces } from './moodFaces';

const signals = (patch: Partial<Parameters<typeof suggestFaces>[0]['signals']> = {}) => ({ name: '', traits: [], ...patch });

describe('custom-mood faces', () => {
  it('has 96 faces, each in one of the 5 collections, with unique ids', () => {
    expect(FACES).toHaveLength(96);
    expect(new Set(FACES.map((f) => f.id)).size).toBe(96);
    expect(Object.values(FACES_BY_MOOD).reduce((n, list) => n + list.length, 0)).toBe(96);
    for (const f of FACES) expect(f.color).toMatch(/^#[0-9A-F]{6}$/);
  });

  it('reads the mood from the traits', () => {
    expect(suggestFaces({ signals: signals({ traits: ['sarcastic', 'witty'] }), adult: true }).mood).toBe('sassy');
    expect(suggestFaces({ signals: signals({ traits: ['calm'] }), adult: true }).mood).toBe('chill');
    expect(suggestFaces({ signals: signals({ traits: ['romantic', 'caring'] }), adult: true }).mood).toBe('sweet');
    expect(suggestFaces({ signals: signals({ traits: ['direct'], formality: 'formal' }), adult: true }).mood).toBe('confident');
  });

  it('reads the name, in English, French and Arabic', () => {
    expect(suggestFaces({ signals: signals({ name: 'Work Me' }), adult: true }).mood).toBe('confident');
    expect(suggestFaces({ signals: signals({ name: 'Moi au travail' }), adult: true }).mood).toBe('confident');
    expect(suggestFaces({ signals: signals({ name: 'Late-Night Me' }), adult: true }).mood).toBe('chill');
    expect(suggestFaces({ signals: signals({ name: 'Mon côté charmeur' }), adult: true }).mood).toBe('sassy');
    expect(suggestFaces({ signals: signals({ name: 'أنا في الليل' }), adult: true }).mood).toBe('chill');
    expect(suggestFaces({ signals: signals({ name: 'Bestie Mode' }), adult: true }).mood).toBe('playful');
  });

  it('picks a face that shows it: sleepy faces for a night mood, smart ones for work', () => {
    const night = suggestFaces({ signals: signals({ name: 'Late-Night Me', traits: ['calm'] }), adult: true });
    expect(['sleepy', 'angel', 'calm']).toContain(night.face.feeling);
    const work = suggestFaces({ signals: signals({ name: 'Work Me', traits: ['direct'] }), adult: true });
    expect(['smart', 'cool', 'thinking', 'proud']).toContain(work.face.feeling);
  });

  it('never suggests Sassy under 18', () => {
    const s = suggestFaces({ signals: signals({ traits: ['sarcastic', 'flirty'] }), adult: false });
    expect(s.mood).not.toBe('sassy');
    expect(s.moods).not.toContain('sassy');
    expect(s.face.mood).not.toBe('sassy');
  });

  it("falls back to the user's default mood when nothing points anywhere", () => {
    expect(suggestFaces({ signals: signals(), adult: true, fallback: 'chill' }).mood).toBe('chill');
    expect(suggestFaces({ signals: signals(), adult: false, fallback: 'sassy' }).mood).toBe('playful');
  });

  it("gives each new mood a face and color the user doesn't have yet", () => {
    const used: string[] = [];
    for (let i = 0; i < 6; i++) {
      const { face } = suggestFaces({ signals: signals({ traits: ['funny'] }), used, adult: true, seed: 7 });
      expect(used).not.toContain(face.id);
      used.push(face.id);
    }
    const colors = used.map((id) => getFace(id)!.color);
    expect(new Set(colors).size).toBe(colors.length);
  });

  it('ranks the whole collection, best first, for "Another face"', () => {
    const s = suggestFaces({ signals: signals({ traits: ['funny'] }), adult: true });
    expect(s.ranked).toHaveLength(FACES_BY_MOOD.playful.length);
    expect(s.ranked[0]).toBe(s.face);
  });

  it('matches name words at the start of a word only, and ignores accents', () => {
    expect(readSignals(signals({ name: 'propre' })).moods.confident).toBeGreaterThan(0); // "pro…" is a prefix: accepted
    expect(readSignals(signals({ name: 'Fête' })).moods.playful).toBeGreaterThan(0);
  });
});
