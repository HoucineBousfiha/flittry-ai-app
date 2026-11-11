import * as Haptics from 'expo-haptics';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { Image } from 'expo-image';
import { useEffect, useMemo, useState } from 'react';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { Alert, KeyboardAvoidingView, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';

import { SheetButton } from '@/components/auth/AuthSheet';
import { useFieldStyle } from '@/components/auth/PasswordFields';
import { BottomSheet } from '@/components/BottomSheet';
import { goBack, RoundButton } from '@/components/NotificationsScreen';
import { useAnswers } from '@/components/onboarding/answers';
import { PrimaryButton } from '@/components/onboarding/Buttons';
import { IncomingBubble, OutgoingBubble } from '@/components/onboarding/ChatParts';
import { chosenMood } from '@/components/onboarding/recap';
import { Screen } from '@/components/onboarding/Screen';
import { Segmented } from '@/components/onboarding/Segmented';
import { Chip, GlassCard } from '@/components/onboarding/Surfaces';
import { useOB } from '@/components/onboarding/tokens';
import { Subtitle, Title } from '@/components/onboarding/Typography';
import { ReportLink } from '@/components/report/ReportSheet';
import { isRTL, useT } from '@/i18n';
import { CUSTOM_MOOD_LIMITS, MOOD_EMOJI_USES, MOOD_FORMALITIES, MOOD_LENGTHS, MOOD_TRAITS, type Mood, type MoodTrait } from '@/lib/answerOptions';
import { useAccount, useMoodActions } from '@/lib/auth';
import { getCustomMood, useCustomMoods } from '@/lib/customMoods';
import { faceUri } from '@/lib/imagekit';
import { getFace, rankCollection, readSignals, suggestFaces, type FaceData, type MoodSignals } from '@/lib/moodFaces';
import { MoodFace } from '@/components/moods/MoodFace';
import { SlotReel } from '@/components/moods/SlotReel';
import { Fonts, MoodColors, useTheme, type MoodId } from '@/theme';

/**
 * Create your own mood (PDF "Personalize"; the + after Home's moods): name it, shape its voice (up to
 * 3 traits, length, emojis, tone), add an optional short note. Then "Meet your mood": Flittry reads
 * all of it and gives the mood its face (from the 96, the closest feeling, in a color the user
 * doesn't have yet), shown with a sample conversation; Change face opens the collections (shuffle,
 * or pick; Sassy for 18+ only). Save.
 *
 * `?id=` edits a saved mood. Needs an account: moods are saved for it (`/api/moods` → Inngest →
 * `custom_moods`). The preview uses sample replies; the AI preview, moderating the note and the
 * subscriber lock come with M5/M8.
 */
const STEPS = ['name', 'voice', 'notes', 'preview'] as const;
/** `picking`: the slot reel landing on the face, between the note and Meet your mood. */
type Step = (typeof STEPS)[number] | 'picking' | 'saved';

const MAX_TRAITS = CUSTOM_MOOD_LIMITS.traits;
const NAME_MAX = CUSTOM_MOOD_LIMITS.name;
const NOTE_MAX = CUSTOM_MOOD_LIMITS.note;

const TRAIT_ICON: Record<MoodTrait, SFSymbol> = {
  flirty: 'heart.fill',
  funny: 'face.smiling',
  sweet: 'sparkles',
  witty: 'lightbulb.fill',
  bold: 'bolt.fill',
  calm: 'leaf.fill',
  caring: 'hands.sparkles.fill',
  direct: 'arrow.right.circle.fill',
  sarcastic: 'theatermasks.fill',
  romantic: 'heart.circle.fill',
  chaotic: 'tornado',
  polite: 'hand.wave.fill',
};

/**
 * What the user builds (choices as positions in the pickers); saved as a `custom_moods` row.
 * `mascot`: the voice, always the face's collection. `pickedFace`: the user chose the face, so it's
 * no longer re-suggested when the name or voice changes.
 */
type Draft = { name: string; mascot: MoodId; face: string | null; pickedFace: boolean; traits: MoodTrait[]; length: number; emojis: number; tone: number; notes: string };

/** The draft's values, as the face suggestion reads them. */
const signalsOf = (d: Draft): MoodSignals => ({ name: d.name, traits: d.traits, length: MOOD_LENGTHS[d.length], emojiUse: MOOD_EMOJI_USES[d.emojis], formality: MOOD_FORMALITIES[d.tone] });

export function MoodCreator() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const answers = useAnswers();
  const s = tr.moodCreator;
  const startMood = chosenMood(answers);
  const { id } = useLocalSearchParams<{ id?: string }>();
  const account = useAccount();
  const moods = useMoodActions();
  const [editing] = useState(() => (id ? getCustomMood(id) : undefined));
  const custom = useCustomMoods();
  /** The faces of the user's other moods: the suggestion avoids them and their colors. */
  const used = useMemo(() => custom.filter((m) => m.id !== editing?.id && m.face).map((m) => m.face!), [custom, editing]);
  /** One per creator session: two equal faces come out in a different order next time. */
  const [seed] = useState(() => Math.floor(Math.random() * 1e9));
  const fallback: Mood = startMood === 'sassy' && !answers.adult ? 'playful' : startMood;
  const [step, setStep] = useState<Step>('name');
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<Draft>(() =>
    editing
      ? {
          name: editing.name,
          mascot: editing.mascot,
          face: editing.face,
          pickedFace: !!editing.face,
          traits: editing.traits,
          length: Math.max(0, MOOD_LENGTHS.indexOf(editing.length)),
          emojis: Math.max(0, MOOD_EMOJI_USES.indexOf(editing.emojiUse)),
          tone: Math.max(0, MOOD_FORMALITIES.indexOf(editing.formality)),
          notes: editing.instructions ?? '',
        }
      : { name: '', mascot: fallback, face: null, pickedFace: false, traits: [], length: 0, emojis: 1, tone: 0, notes: '' },
  );
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const index = step === 'saved' ? STEPS.length : step === 'picking' ? STEPS.indexOf('preview') : STEPS.indexOf(step);
  const name = draft.name.trim();

  /** Saved for the signed-in account (backend + Inngest). Stays on the preview if it fails. */
  const save = async () => {
    setSaving(true);
    const failure = await moods.save({
      id: editing?.id,
      name,
      mascot: draft.mascot,
      face: draft.face,
      traits: draft.traits,
      length: MOOD_LENGTHS[draft.length],
      emojiUse: MOOD_EMOJI_USES[draft.emojis],
      formality: MOOD_FORMALITIES[draft.tone],
      instructions: draft.notes.trim() || null,
    });
    setSaving(false);
    if (failure) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      const message = failure === 'mood_limit' ? s.errorLimit(CUSTOM_MOOD_LIMITS.perAccount) : failure === 'adult_only' ? tr.home.moodLocked : failure === 'network' ? s.errorNetwork : s.errorGeneric;
      return Alert.alert(s.errorTitle, message);
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setStep('saved');
  };

  const canContinue = (step !== 'name' || name.length > 0) && !saving;
  const next = () => {
    if (!canContinue) return;
    Haptics.selectionAsync().catch(() => {});
    if (step === 'preview') return save();
    if (step === 'saved') return goBack();
    const upcoming = STEPS[index + 1];
    // Meet your mood: Flittry picks the face from everything entered (unless the user already chose
    // one), and the slot reel lands on it first.
    if (upcoming === 'preview' && !draft.pickedFace) {
      const { face } = suggestFaces({ signals: signalsOf(draft), used, adult: answers.adult, fallback, seed });
      set({ face: face.id, mascot: face.mood });
      Image.prefetch(faceUri(face.id, ob.s(150)), 'memory-disk').catch(() => {});
      return setStep('picking');
    }
    setStep(upcoming);
  };
  const back = () => {
    if (step === 'picking') return setStep('notes');
    if (index > 0 && step !== 'saved') return setStep(STEPS[index - 1]);
    if (step === 'saved' || !name || editing) return goBack();
    // Something's been typed: don't lose it by accident.
    Alert.alert(s.leaveTitle, s.leaveBody, [
      { text: s.keepEditing, style: 'cancel' },
      { text: s.leave, style: 'destructive', onPress: goBack },
    ]);
  };

  const cta = step === 'preview' ? s.save : step === 'saved' ? s.done : tr.common.continue;

  // Your own moods belong to an account: signed out (or signed out meanwhile), back to Your moods.
  if (account.loaded && !account.signedIn && step !== 'saved') return <Redirect href="/moods" />;

  return (
    <Screen gutterPt={ob.gutter}>
      {/* Back (or close on the first step), the step, and a progress bar */}
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: ob.space.sm }}>
        {step === 'saved' ? (
          <View style={{ width: ob.s(42) }} />
        ) : (
          <RoundButton icon={index === 0 ? 'xmark' : isRTL ? 'chevron.right' : 'chevron.left'} label={index === 0 ? tr.common.close : tr.common.back} onPress={back} />
        )}
        <Text accessibilityRole="header" numberOfLines={1} style={{ flex: 1, textAlign: 'center', fontFamily: Fonts.displayBold, fontSize: ob.s(20), color: t.ink }}>
          {editing ? s.editTitle : s.title}
        </Text>
        <View style={{ width: ob.s(42) }} />
      </View>
      {step !== 'saved' && (
        <View accessible accessibilityLabel={tr.common.stepOf(index + 1, STEPS.length)} style={{ flexDirection: 'row', gap: ob.s(6), marginTop: ob.space.md, marginHorizontal: ob.s(4) }}>
          {STEPS.map((id, i) => (
            <View key={id} style={{ flex: 1, height: ob.s(5), borderRadius: 3, backgroundColor: i <= index ? t.violetDeep : t.divider }} />
          ))}
        </View>
      )}

      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView
          style={{ flex: 1, marginHorizontal: -ob.gutter }}
          contentContainerStyle={{ flexGrow: 1, paddingHorizontal: ob.gutter, paddingTop: ob.space.xl, paddingBottom: ob.space.lg }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <Animated.View key={step} entering={FadeIn.duration(220)} style={{ flexGrow: 1 }}>
            {step === 'name' && <NameStep draft={draft} set={set} onSubmit={next} />}
            {step === 'voice' && <VoiceStep draft={draft} set={set} />}
            {step === 'notes' && <NotesStep draft={draft} set={set} />}
            {step === 'picking' && getFace(draft.face) && <PickingStep face={getFace(draft.face)!} seed={seed} onDone={() => setStep('preview')} />}
            {step === 'preview' && <PreviewStep draft={draft} set={set} adult={answers.adult} used={used} fallback={fallback} seed={seed} />}
            {step === 'saved' && <SavedStep draft={draft} />}
          </Animated.View>
        </ScrollView>
        {/* While the reel spins there's nothing to press. */}
        <View style={{ paddingTop: ob.space.sm, paddingBottom: ob.space.sm, opacity: step === 'picking' ? 0 : 1 }} pointerEvents={step === 'picking' ? 'none' : 'auto'}>
          <PrimaryButton label={saving ? s.saving : cta} locked={!canContinue} onPress={next} />
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

type StepProps = { draft: Draft; set: (patch: Partial<Draft>) => void };

/** 1 — The name, with ideas to tap. */
function NameStep({ draft, set, onSubmit }: StepProps & { onSubmit: () => void }) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const field = useFieldStyle();
  const s = tr.moodCreator;
  return (
    <View style={{ gap: ob.space.md }}>
      <Title>{s.nameTitle}</Title>
      <Subtitle>{s.nameSubtitle}</Subtitle>
      <TextInput
        value={draft.name}
        onChangeText={(name) => set({ name })}
        autoFocus
        maxLength={NAME_MAX}
        autoCapitalize="words"
        returnKeyType="next"
        onSubmitEditing={onSubmit}
        placeholder={s.namePlaceholder}
        placeholderTextColor={t.inkSoft}
        selectionColor={t.violetDeep}
        accessibilityLabel={s.nameTitle}
        style={[field, { marginTop: ob.space.sm, height: ob.s(58), fontFamily: Fonts.display, fontSize: ob.s(20) }]}
      />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: ob.s(8) }}>
        {s.nameIdeas.map((idea) => (
          <Pressable
            key={idea}
            accessibilityRole="button"
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              set({ name: idea });
            }}
            style={({ pressed }) => ({
              paddingVertical: ob.s(8),
              paddingHorizontal: ob.s(14),
              borderRadius: 999,
              backgroundColor: t.row,
              borderWidth: 1.2,
              borderColor: draft.name === idea ? t.rowSelectedBorder : t.rowBorder,
              opacity: pressed ? 0.6 : 1,
            })}>
            <Text style={{ fontFamily: Fonts.bodySemi, fontSize: ob.s(14.5), color: t.ink }}>{idea}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

type FaceProps = StepProps & { adult: boolean; used: string[]; fallback: Mood; seed: number };

/**
 * Change face (a sheet over Meet your mood): the picked face, "Another face" (next in the suggestion
 * order), and every face of the 5 collections, best match first. The voice follows the face's
 * collection.
 */
function FacePicker({ draft, set, adult, used, fallback, seed, onDone }: FaceProps & { onDone: () => void }) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const s = tr.moodCreator;
  const signals = useMemo(() => signalsOf(draft), [draft]);
  const suggestion = useMemo(() => suggestFaces({ signals, used, adult, fallback, seed }), [signals, used, adult, fallback, seed]);
  const feelings = useMemo(() => readSignals(signals).feelings, [signals]);
  const face = getFace(draft.face) ?? suggestion.face;
  const [collection, setCollection] = useState<Mood>(face.mood);
  /** Bumped by Another face: a short reel spin onto the new face (a tap in the grid just shows it). */
  const [spin, setSpin] = useState(0);
  const ranked = useMemo(
    () => (collection === suggestion.mood ? suggestion.ranked : rankCollection(collection, { feelings, used, seed }).ranked),
    [collection, suggestion, feelings, used, seed],
  );
  const tile = ob.s(62);
  const big = ob.s(120);

  // The collection's small faces, loaded ahead so the grid appears at once.
  useEffect(() => {
    Image.prefetch(
      ranked.map((f) => faceUri(f.id, tile)),
      'memory-disk',
    ).catch(() => {});
  }, [ranked, tile]);

  const pick = (f: FaceData) => {
    Haptics.selectionAsync().catch(() => {});
    set({ face: f.id, mascot: f.mood, pickedFace: true });
    setCollection(f.mood);
  };
  /** The next face of the shown collection, in suggestion order. */
  const another = () => {
    const at = ranked.findIndex((f) => f.id === face.id);
    pick(ranked[(at + 1) % ranked.length]);
    setSpin((n) => n + 1);
  };
  // Detected mood first; Sassy shown locked under 18.
  const tabs: Mood[] = adult ? suggestion.moods : [...suggestion.moods, 'sassy'];

  return (
    <View style={{ gap: ob.space.md }}>
      <Text accessibilityRole="header" style={{ fontFamily: Fonts.displayBold, fontSize: ob.s(24), color: t.ink, textAlign: 'center' }}>
        {s.faceTitle}
      </Text>

      {/* The chosen face, on a soft glow of its own color */}
      <View style={{ alignItems: 'center' }}>
        <View style={{ width: big * 1.25, height: big * 1.25, borderRadius: big, alignItems: 'center', justifyContent: 'center', backgroundColor: `${face.color}26` }}>
          {spin > 0 ? (
            <SlotReel key={`${face.id}-${spin}`} target={face} size={big} count={7} duration={750} pool={ranked} seed={seed + spin} />
          ) : (
            <MoodFace face={face.id} mood={face.mood} size={big} />
          )}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: ob.s(6), marginTop: ob.space.sm, paddingVertical: ob.s(5), paddingHorizontal: ob.s(12), borderRadius: 999, backgroundColor: t.bubble }}>
          {face.id === suggestion.face.id && <SymbolView name="sparkles" size={ob.s(13)} tintColor={t.accent} />}
          <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(13.5), color: t.ink }}>
            {face.id === suggestion.face.id ? s.suggestedFor(tr.moods[face.mood]) : tr.moods[face.mood]}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={s.anotherFace}
          onPress={another}
          hitSlop={8}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: ob.s(6), marginTop: ob.space.md, paddingVertical: ob.s(9), paddingHorizontal: ob.s(16), borderRadius: 999, borderWidth: 1.5, borderColor: t.rowSelectedBorder, opacity: pressed ? 0.6 : 1 })}>
          <SymbolView name="shuffle" size={ob.s(14)} weight="semibold" tintColor={t.accent} />
          <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(15), color: t.accent }}>{s.anotherFace}</Text>
        </Pressable>
      </View>

      {/* The five collections */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -ob.gutter, marginTop: ob.space.sm }} contentContainerStyle={{ paddingHorizontal: ob.gutter, gap: ob.s(8) }}>
        {tabs.map((m) => {
          const locked = m === 'sassy' && !adult;
          const on = m === collection;
          return (
            <Pressable
              key={m}
              accessibilityRole="tab"
              accessibilityState={{ selected: on, disabled: locked }}
              accessibilityLabel={m === suggestion.mood ? s.suggestedFor(tr.moods[m]) : tr.moods[m]}
              onPress={() => {
                if (locked) return Alert.alert(tr.moods.sassy, tr.home.moodLocked);
                Haptics.selectionAsync().catch(() => {});
                setCollection(m);
              }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: ob.s(6), paddingVertical: ob.s(8), paddingHorizontal: ob.s(14), borderRadius: 999, backgroundColor: on ? MoodColors[m] : t.row, borderWidth: 1.2, borderColor: on ? MoodColors[m] : t.rowBorder, opacity: locked ? 0.5 : 1 }}>
              {m === suggestion.mood && <SymbolView name="sparkles" size={ob.s(12)} tintColor={on ? t.onPrimary : t.accent} />}
              {locked && <SymbolView name="lock.fill" size={ob.s(11)} tintColor={t.inkMuted} />}
              <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(14.5), color: on ? t.onPrimary : t.ink }}>{tr.moods[m]}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Every face of the collection, best match first */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: ob.s(10), justifyContent: 'center' }}>
        {ranked.map((f, i) => {
          const on = f.id === face.id;
          return (
            <Pressable
              key={f.id}
              accessibilityRole="button"
              accessibilityLabel={s.faceA11y(tr.moods[f.mood], i + 1)}
              accessibilityState={{ selected: on }}
              onPress={() => pick(f)}
              style={({ pressed }) => ({ padding: ob.s(3), borderRadius: 999, borderWidth: 2.5, borderColor: on ? f.color : 'transparent', transform: [{ scale: pressed ? 0.92 : 1 }] })}>
              <MoodFace face={f.id} mood={f.mood} size={tile} />
            </Pressable>
          );
        })}
      </View>
      <SheetButton label={s.done} kind="primary" onPress={onDone} />
    </View>
  );
}

/** 2 — Up to three traits, then length, emojis and tone. */
function VoiceStep({ draft, set }: StepProps) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const [full, setFull] = useState(false);
  const s = tr.moodCreator;
  const toggle = (trait: MoodTrait) => {
    if (draft.traits.includes(trait)) {
      setFull(false);
      return set({ traits: draft.traits.filter((x) => x !== trait) });
    }
    if (draft.traits.length >= MAX_TRAITS) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      return setFull(true);
    }
    set({ traits: [...draft.traits, trait] });
  };
  const fieldLabel = { marginTop: ob.space.lg, marginBottom: ob.space.sm, marginHorizontal: ob.s(4), fontFamily: Fonts.bodyBold, fontSize: ob.caption.size + 1, color: t.inkMuted } as const;
  return (
    <View>
      <Title>{s.voiceTitle}</Title>
      <Subtitle style={{ marginTop: ob.space.xs }}>{s.voiceSubtitle}</Subtitle>
      <Text style={fieldLabel}>
        {s.traitsLabel} · {draft.traits.length}/{MAX_TRAITS}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: ob.s(8) }}>
        {MOOD_TRAITS.map((trait) => (
          <Chip key={trait} label={s.traits[trait]} icon={TRAIT_ICON[trait]} selected={draft.traits.includes(trait)} onPress={() => toggle(trait)} />
        ))}
      </View>
      {full && <Text style={{ marginTop: ob.space.sm, marginHorizontal: ob.s(4), fontFamily: Fonts.bodySemi, fontSize: ob.caption.size, color: t.danger }}>{s.traitsMax}</Text>}
      <Text style={fieldLabel}>{s.lengthLabel}</Text>
      <Segmented options={s.lengths} value={draft.length} onChange={(length) => set({ length })} />
      <Text style={fieldLabel}>{s.emojiLabel}</Text>
      <Segmented options={s.emojis} value={draft.emojis} onChange={(emojis) => set({ emojis })} />
      <Text style={fieldLabel}>{s.toneLabel}</Text>
      <Segmented options={s.tones} value={draft.tone} onChange={(tone) => set({ tone })} />
    </View>
  );
}

/** 4 — An optional short note, checked (moderated) before use once the AI runs. */
function NotesStep({ draft, set }: StepProps) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const field = useFieldStyle();
  const s = tr.moodCreator;
  return (
    <View style={{ gap: ob.space.md }}>
      <Title>{s.instructionsTitle}</Title>
      <Subtitle>{s.instructionsSubtitle}</Subtitle>
      <View>
        <TextInput
          value={draft.notes}
          onChangeText={(notes) => set({ notes })}
          multiline
          maxLength={NOTE_MAX}
          placeholder={s.instructionsPlaceholder}
          placeholderTextColor={t.inkSoft}
          selectionColor={t.violetDeep}
          accessibilityLabel={s.instructionsTitle}
          textAlignVertical="top"
          style={[field, { height: ob.s(130), paddingTop: ob.s(14), paddingBottom: ob.s(28), marginTop: ob.space.sm }]}
        />
        <Text style={{ position: 'absolute', bottom: ob.s(10), end: ob.s(16), fontFamily: Fonts.bodySemi, fontSize: ob.s(12), color: t.inkSoft }}>
          {draft.notes.length}/{NOTE_MAX}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', gap: ob.s(8), alignItems: 'flex-start', marginHorizontal: ob.s(4) }}>
        <SymbolView name="checkmark.shield.fill" size={ob.s(15)} tintColor={t.accent} />
        <Text style={{ flex: 1, fontFamily: Fonts.body, fontSize: ob.caption.size, lineHeight: ob.caption.line, color: t.inkMuted }}>{s.instructionsNote}</Text>
      </View>
    </View>
  );
}

/** 5 — The mood answering the sample message (sample replies until the AI writes them). */
/**
 * Finding its face: a slot reel spins through the faces and lands on the one Flittry picked from
 * what the user entered, while the line below says what it's doing. Then Meet your mood.
 */
function PickingStep({ face, seed, onDone }: { face: FaceData; seed: number; onDone: () => void }) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const reduceMotion = useReducedMotion();
  const s = tr.moodCreator;
  const [stage, setStage] = useState(0);
  const size = ob.s(150);

  // "Reading your vibe…" → "Matching a face…" while it spins; "Found the one!" when it lands.
  useEffect(() => {
    const timer = setTimeout(() => setStage((n) => Math.max(n, 1)), 1000);
    return () => clearTimeout(timer);
  }, []);
  const landed = () => {
    setStage(2);
    setTimeout(onDone, reduceMotion ? 500 : 900);
  };

  return (
    <View style={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: ob.space.lg }}>
      <View style={{ width: size * 1.45, height: size * 1.8, borderRadius: ob.s(40), alignItems: 'center', justifyContent: 'center', backgroundColor: `${t.accent}14`, borderWidth: 1.5, borderColor: t.rowBorder }}>
        <SlotReel target={face} size={size} seed={seed} onLanded={landed} />
      </View>
      <Animated.View key={stage} entering={FadeIn.duration(220)}>
        <Text accessibilityLiveRegion="polite" style={{ fontFamily: Fonts.displayBold, fontSize: ob.s(22), color: t.ink, textAlign: 'center' }}>
          {s.pickingSteps[stage]}
        </Text>
      </Animated.View>
    </View>
  );
}

function PreviewStep(props: FaceProps) {
  const { draft } = props;
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const [changing, setChanging] = useState(false);
  const s = tr.moodCreator;
  const replies = s.previewReplies[draft.mascot];
  const name = draft.name.trim();
  const face = getFace(draft.face);
  const big = ob.s(150);
  const tint = face?.color ?? MoodColors[draft.mascot];
  return (
    <View style={{ gap: ob.space.md }}>
      <Title>{s.previewTitle}</Title>
      <Subtitle>{s.previewSubtitle}</Subtitle>

      {/* The face Flittry picked for it, on a glow of its color, with Change face */}
      <View style={{ alignItems: 'center', marginTop: ob.space.xs }}>
        <View style={{ width: big * 1.25, height: big * 1.25, borderRadius: big, alignItems: 'center', justifyContent: 'center', backgroundColor: `${tint}26` }}>
          <MoodFace face={draft.face} mood={draft.mascot} size={big} />
        </View>
        <Text numberOfLines={1} style={{ marginTop: ob.space.sm, fontFamily: Fonts.displayBold, fontSize: ob.s(22), color: t.ink }}>
          {name}
        </Text>
        <Text numberOfLines={1} style={{ marginTop: ob.s(2), fontFamily: Fonts.bodySemi, fontSize: ob.caption.size, color: tint }}>
          {[tr.moods[draft.mascot], ...draft.traits.map((x) => s.traits[x]), s.tones[draft.tone]].join(' · ')}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={s.changeFace}
          onPress={() => {
            Haptics.selectionAsync().catch(() => {});
            setChanging(true);
          }}
          hitSlop={8}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: ob.s(6), marginTop: ob.space.md, paddingVertical: ob.s(9), paddingHorizontal: ob.s(16), borderRadius: 999, borderWidth: 1.5, borderColor: t.rowSelectedBorder, opacity: pressed ? 0.6 : 1 })}>
          <SymbolView name="face.smiling" size={ob.s(15)} weight="semibold" tintColor={t.accent} />
          <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(15), color: t.accent }}>{s.changeFace}</Text>
        </Pressable>
      </View>

      <GlassCard radius={ob.s(26)} style={{ padding: ob.s(16), gap: ob.space.sm, marginTop: ob.space.sm }}>
        <View style={{ alignSelf: 'flex-start' }}>
          <IncomingBubble text={s.sampleMessage} />
        </View>
        {replies.map((reply, i) => (
          <Animated.View key={reply} entering={FadeIn.delay(150 + i * 160).duration(260)} style={{ alignSelf: 'flex-end', maxWidth: '88%' }}>
            <OutgoingBubble text={reply} />
          </Animated.View>
        ))}
      </GlassCard>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginHorizontal: ob.s(4) }}>
        <Text style={{ flex: 1, fontFamily: Fonts.body, fontSize: ob.caption.size, color: t.inkSoft }}>{s.previewDemo}</Text>
        <ReportLink target={{ kind: 'custom_mood', screen: 'mood/new', mood: draft.mascot, demo: true, content: `${name}: ${replies.join(' / ')}` }} />
      </View>

      {changing && (
        <BottomSheet visible onClose={() => setChanging(false)} closeLabel={tr.common.close}>
          {(dismiss) => (
            <ScrollView style={{ maxHeight: ob.s(560) }} showsVerticalScrollIndicator={false}>
              <FacePicker {...props} onDone={dismiss} />
            </ScrollView>
          )}
        </BottomSheet>
      )}
    </View>
  );
}

/** Saved: the mascot celebrates. Guests are offered sign-in, as the PDF asks for the first custom mood. */
function SavedStep({ draft }: { draft: Draft }) {
  const ob = useOB();
  const tr = useT();
  const reduceMotion = useReducedMotion();
  const s = tr.moodCreator;
  return (
    <View style={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: ob.space.md }}>
      <Animated.View entering={reduceMotion ? undefined : FadeIn.duration(400)}>
        <MoodFace face={draft.face} mood={draft.mascot} size={ob.s(180)} />
      </Animated.View>
      <Title hero>{s.savedTitle(draft.name.trim())}</Title>
      <Subtitle>{s.savedSubtitle}</Subtitle>
    </View>
  );
}
