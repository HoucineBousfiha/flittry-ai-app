import * as Haptics from 'expo-haptics';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { Image } from 'expo-image';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { Alert, KeyboardAvoidingView, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';

import { hasAiConsent } from '@/lib/aiConsent';
import { writeReplies } from '@/lib/aiTools';
import { useAiConsentGate } from '@/components/aiConsent/AiConsent';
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
import { saveAndSync } from '@/lib/backend';
import { getCustomMood, useCustomMoods } from '@/lib/customMoods';
import { faceUri } from '@/lib/imagekit';
import { getFace, suggestFaces, type FaceData, type MoodSignals } from '@/lib/moodFaces';
import { MoodFace } from '@/components/moods/MoodFace';
import { SlotReel } from '@/components/moods/SlotReel';
import { Fonts, useTheme, type MoodId } from '@/theme';
import { Text, TextInput } from '@/components/AppText';

/**
 * Create your own mood (PDF "Personalize"; the + after Home's moods): name it, shape its voice (up to
 * 3 traits, length, emojis, tone), add an optional short note. Then "Meet your mood": Flittry reads
 * all of it and gives the mood its face (from the 96, the closest feeling, in a color the user
 * doesn't have yet), revealed by a slot reel; Change face shows all 96 (Another face, or pick).
 * Last, "Try your mood": a sample conversation, then Save.
 *
 * `?id=` edits a saved mood. Needs an account: moods are saved for it (`/api/moods` → Inngest →
 * `custom_moods`). "Try your mood" is written by the AI from the draft (`/api/replies` with
 * `customMood`; the note is moderated there). The subscriber lock comes with M8.
 */
const STEPS = ['name', 'voice', 'notes', 'meet', 'try'] as const;
/** `picking`: the slot reel landing on the face, between the note and Meet your mood (`meet`). */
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
  /**
   * Who may create this mood is checked once, at the end, before "Try your mood" (so a minor never
   * sees a sexual preview): `checking` meanwhile, then the 18+ sheet if needed. Save checks again on
   * the server (`adultGate: 'save'`), so the gate can't be skipped.
   */
  const [checking, setChecking] = useState(false);
  const [adultGate, setAdultGate] = useState<'try' | 'save' | null>(null);
  const index = step === 'saved' ? STEPS.length : step === 'picking' ? STEPS.indexOf('meet') : STEPS.indexOf(step);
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
      // The server checks again: a sexual mood needs 18+, nothing past Flittry's limits is kept.
      if (failure === 'mood_adult_only') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
        return setAdultGate('save');
      }
      if (failure === 'mood_blocked') return Alert.alert(s.blockedTitle, s.blockedBody);
      const message = failure === 'mood_limit' ? s.errorLimit(CUSTOM_MOOD_LIMITS.perAccount) : failure === 'adult_only' ? tr.home.moodLocked : failure === 'network' ? s.errorNetwork : s.errorGeneric;
      return Alert.alert(s.errorTitle, message);
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setStep('saved');
  };

  const canContinue = (step !== 'name' || name.length > 0) && !saving && !checking;

  /**
   * Before "Try your mood": may this account create it? A mood meant for sexual texts (its name or
   * description) needs 18+: the sheet offers to update the age; one past Flittry's limits can't be
   * used. Offline: carry on (Save checks again, and a minor's preview stays clean anyway).
   */
  const checkThenTry = async () => {
    setChecking(true);
    const verdict = await moods.check({ name, instructions: draft.notes.trim() || null });
    setChecking(false);
    if (verdict === 'adult_only') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      return setAdultGate('try');
    }
    if (verdict === 'blocked') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      return Alert.alert(s.blockedTitle, s.blockedBody);
    }
    setStep('try');
  };

  const next = () => {
    if (!canContinue) return;
    Haptics.selectionAsync().catch(() => {});
    if (step === 'try') return save();
    if (step === 'saved') return goBack();
    if (STEPS[index + 1] === 'try') return void checkThenTry();
    proceed();
  };

  /** To the next step (the description already checked). */
  const proceed = () => {
    const upcoming = STEPS[index + 1];
    // Meet your mood: Flittry picks the face from everything entered (unless the user already chose
    // one), and the slot reel lands on it first. Try your mood comes last, with Save.
    if (upcoming === 'meet' && !draft.pickedFace) {
      const { face } = suggestFaces({ signals: signalsOf(draft), used, fallback, seed });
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

  const cta = checking ? s.checking : step === 'try' ? s.save : step === 'saved' ? s.done : tr.common.continue;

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
            {step === 'picking' && getFace(draft.face) && <PickingStep face={getFace(draft.face)!} seed={seed} onDone={() => setStep('meet')} />}
            {step === 'meet' && <MeetStep draft={draft} set={set} adult={answers.adult} used={used} fallback={fallback} seed={seed} />}
            {step === 'try' && <TryStep draft={draft} />}
            {step === 'saved' && <SavedStep draft={draft} />}
          </Animated.View>
        </ScrollView>
        {/* While the reel spins there's nothing to press. */}
        <View style={{ paddingTop: ob.space.sm, paddingBottom: ob.space.sm, opacity: step === 'picking' ? 0 : 1 }} pointerEvents={step === 'picking' ? 'none' : 'auto'}>
          <PrimaryButton label={saving ? s.saving : cta} locked={!canContinue} onPress={next} />
        </View>
      </KeyboardAvoidingView>
      {adultGate && (
        <AdultGateSheet
          mood={{ name, instructions: draft.notes.trim() || null }}
          onClose={() => setAdultGate(null)}
          onEdit={() => {
            // Back to the description (the name is one step further back).
            setAdultGate(null);
            setStep('notes');
          }}
          onAllowed={() => {
            const from = adultGate;
            setAdultGate(null);
            if (from === 'save') void save();
            else setStep('try');
          }}
        />
      )}
    </Screen>
  );
}

/**
 * "This mood is for 18+": the description is sexual and the account isn't marked 18 or older. Yes
 * saves the age the way Settings' switch does, waits until the server has it (the check asks again,
 * a few times), then carries on where the user was, the draft kept. Or: change the description.
 */
function AdultGateSheet({
  mood,
  onClose,
  onEdit,
  onAllowed,
}: {
  mood: { name: string; instructions: string | null };
  onClose: () => void;
  onEdit: () => void;
  onAllowed: () => void;
}) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const s = tr.moodCreator;
  const moods = useMoodActions();
  const [status, setStatus] = useState<'ask' | 'waiting' | 'still'>('ask');

  const confirm = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setStatus('waiting');
    saveAndSync({ adult: true });
    // The age reaches the server through the profile sync (a second or two): ask until it has it.
    for (let attempt = 0; attempt < 5; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      const verdict = await moods.check(mood);
      if (verdict === 'ok') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        return onAllowed();
      }
      if (verdict === 'blocked') return onEdit();
    }
    setStatus('still');
  };

  return (
    <BottomSheet visible onClose={onClose} closeLabel={tr.common.close}>
      {(dismiss) => (
        <View style={{ gap: ob.space.md, paddingBottom: ob.space.sm }}>
          <View style={{ alignItems: 'center', gap: ob.space.sm }}>
            <View style={{ width: ob.s(56), height: ob.s(56), borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: `${t.accent}1F` }}>
              <Text style={{ fontFamily: Fonts.displayBold, fontSize: ob.s(18), color: t.accent }}>18+</Text>
            </View>
            <Text accessibilityRole="header" style={{ fontFamily: Fonts.displayBold, fontSize: ob.s(22), color: t.ink, textAlign: 'center' }}>
              {s.adultTitle}
            </Text>
            <Text style={{ fontFamily: Fonts.body, fontSize: ob.body.size, lineHeight: ob.body.line, color: t.inkMuted, textAlign: 'center' }}>
              {status === 'still' ? s.adultStill : s.adultBody}
            </Text>
          </View>
          {status === 'still' ? (
            <PrimaryButton label={tr.common.close} onPress={dismiss} />
          ) : (
            <PrimaryButton label={status === 'waiting' ? s.adultWaiting : s.adultConfirm} locked={status === 'waiting'} onPress={() => void confirm()} />
          )}
          <Pressable accessibilityRole="button" onPress={onEdit} hitSlop={8} style={({ pressed }) => ({ alignSelf: 'center', paddingVertical: ob.s(6), opacity: pressed ? 0.6 : 1 })}>
            <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(15), color: t.accent }}>{s.adultEdit}</Text>
          </Pressable>
        </View>
      )}
    </BottomSheet>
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
 * Change face (a sheet over Meet your mood): the face, "Another face" (next in the suggestion order,
 * with a short reel spin), and every one of the 96 faces, best match first. Faces are free: no
 * collections, none locked; the mood is the user's own. The top and Done stay put; only the grid
 * scrolls.
 */
function FacePicker({ draft, set, used, fallback, seed, onDone }: FaceProps & { onDone: () => void }) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const { height } = useWindowDimensions();
  const s = tr.moodCreator;
  const signals = useMemo(() => signalsOf(draft), [draft]);
  // The ranking is made once, when the sheet opens: picking a face doesn't reshuffle the grid.
  const [suggestion] = useState(() => suggestFaces({ signals, used, fallback, seed }));
  const face = getFace(draft.face) ?? suggestion.face;
  /** Bumped by Another face: a short reel spin onto the new face (a tap in the grid just shows it). */
  const [spin, setSpin] = useState(0);
  const ranked = suggestion.ranked;
  const tile = ob.s(54);
  const big = ob.s(92);

  // The first faces of the grid, loaded ahead so it appears at once.
  useEffect(() => {
    Image.prefetch(
      ranked.slice(0, 32).map((f) => faceUri(f.id, tile)),
      'memory-disk',
    ).catch(() => {});
  }, [ranked, tile]);

  const pick = (f: FaceData) => {
    Haptics.selectionAsync().catch(() => {});
    set({ face: f.id, mascot: f.mood, pickedFace: true });
  };
  const another = () => {
    const at = ranked.findIndex((f) => f.id === face.id);
    pick(ranked[(at + 1) % ranked.length]);
    setSpin((n) => n + 1);
  };

  return (
    <View style={{ gap: ob.space.md }}>
      <Text accessibilityRole="header" style={{ fontFamily: Fonts.displayBold, fontSize: ob.s(22), color: t.ink, textAlign: 'center' }}>
        {s.faceTitle}
      </Text>

      {/* The face, and Another face */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: ob.space.lg }}>
        <View style={{ width: big * 1.7, height: big * 2, alignItems: 'center', justifyContent: 'center' }}>
          {spin > 0 ? (
            <SlotReel key={`${face.id}-${spin}`} target={face} size={big} count={7} duration={750} pool={ranked} seed={seed + spin} />
          ) : (
            <MoodFace face={face.id} mood={face.mood} size={big} />
          )}
        </View>
        <View style={{ gap: ob.space.sm, alignItems: 'flex-start' }}>
          {face.id === suggestion.face.id && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: ob.s(5) }}>
              <SymbolView name="sparkles" size={ob.s(13)} tintColor={t.accent} />
              <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(13.5), color: t.accent }}>{s.pickedForYou}</Text>
            </View>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={s.anotherFace}
            onPress={another}
            hitSlop={8}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: ob.s(6), paddingVertical: ob.s(9), paddingHorizontal: ob.s(14), borderRadius: 999, borderWidth: 1.5, borderColor: t.rowSelectedBorder, opacity: pressed ? 0.6 : 1 })}>
            <SymbolView name="shuffle" size={ob.s(14)} weight="semibold" tintColor={t.accent} />
            <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(15), color: t.accent }}>{s.anotherFace}</Text>
          </Pressable>
        </View>
      </View>

      {/* All 96 faces, best match first: the only part that scrolls */}
      <ScrollView style={{ maxHeight: Math.max(ob.s(180), height * 0.42) }} contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', gap: ob.s(8), justifyContent: 'center', paddingVertical: ob.space.xs }} showsVerticalScrollIndicator={false}>
        {ranked.map((f, i) => {
          const on = f.id === face.id;
          return (
            <Pressable
              key={f.id}
              accessibilityRole="button"
              accessibilityLabel={s.faceA11y(i + 1)}
              accessibilityState={{ selected: on }}
              onPress={() => pick(f)}
              style={({ pressed }) => ({ padding: ob.s(3), borderRadius: 999, borderWidth: 2.5, borderColor: on ? f.color : 'transparent', transform: [{ scale: pressed ? 0.92 : 1 }] })}>
              <MoodFace face={f.id} mood={f.mood} size={tile} />
            </Pressable>
          );
        })}
      </ScrollView>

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
          // A real description (up to 500 characters): the field grows with it, then scrolls.
          scrollEnabled
          style={[field, { height: undefined, minHeight: ob.s(150), maxHeight: ob.s(260), paddingTop: ob.s(14), paddingBottom: ob.s(28), marginTop: ob.space.sm }]}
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
      <View style={{ width: size * 1.95, height: size * 2.2, borderRadius: ob.s(44), borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: `${t.accent}14`, borderWidth: 1.5, borderColor: t.rowBorder }}>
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

/**
 * Meet your mood: the face Flittry picked (or the one the user chose), standing on a soft shadow,
 * the name, what it's made of as small pills, and Change face.
 */
function MeetStep(props: FaceProps) {
  const { draft } = props;
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const [changing, setChanging] = useState(false);
  const s = tr.moodCreator;
  const big = ob.s(170);
  const pills = [...draft.traits.map((x) => s.traits[x]), s.lengths[draft.length], s.emojis[draft.emojis], s.tones[draft.tone]];
  return (
    <View style={{ gap: ob.space.md, alignItems: 'center' }}>
      <Title>{s.previewTitle}</Title>
      <Subtitle>{s.previewSubtitle}</Subtitle>

      <View style={{ alignItems: 'center', marginTop: ob.space.lg }}>
        <MoodFace face={draft.face} mood={draft.mascot} size={big} />
        {/* A soft shadow under the ball, so it stands on the page */}
        <View style={{ width: big * 0.62, height: ob.s(12), marginTop: ob.s(10), borderRadius: 999, backgroundColor: t.divider }} />
      </View>

      <Text numberOfLines={1} adjustsFontSizeToFit style={{ marginTop: ob.space.sm, fontFamily: Fonts.displayBold, fontSize: ob.s(26), color: t.ink, textAlign: 'center' }}>
        {draft.name.trim()}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: ob.s(6) }}>
        {pills.map((label, i) => (
          <View key={`${label}-${i}`} style={{ paddingVertical: ob.s(5), paddingHorizontal: ob.s(11), borderRadius: 999, backgroundColor: t.bubble, borderWidth: 1, borderColor: t.rowBorder }}>
            <Text style={{ fontFamily: Fonts.bodySemi, fontSize: ob.s(13), color: t.inkMuted }}>{label}</Text>
          </View>
        ))}
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={s.changeFace}
        onPress={() => {
          Haptics.selectionAsync().catch(() => {});
          setChanging(true);
        }}
        hitSlop={8}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: ob.s(6), marginTop: ob.space.sm, paddingVertical: ob.s(10), paddingHorizontal: ob.s(18), borderRadius: 999, borderWidth: 1.5, borderColor: t.rowSelectedBorder, opacity: pressed ? 0.6 : 1 })}>
        <SymbolView name="face.smiling" size={ob.s(15)} weight="semibold" tintColor={t.accent} />
        <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(15), color: t.accent }}>{s.changeFace}</Text>
      </Pressable>

      {changing && (
        <BottomSheet visible onClose={() => setChanging(false)} closeLabel={tr.common.close}>
          {(dismiss) => <FacePicker {...props} onDone={dismiss} />}
        </BottomSheet>
      )}
    </View>
  );
}

/**
 * Try your mood, the last step: the mood answering a sample message, written for real by Flittry's
 * AI from the draft (traits, length, emojis, tone, note; not saved yet), then Save. Without AI
 * consent, or when the AI fails, sample replies stand in, with a way to hear it for real.
 */
function TryStep({ draft }: { draft: Draft }) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const s = tr.moodCreator;
  const name = draft.name.trim();
  const samples = s.previewReplies[draft.mascot];
  const { requireAiConsent, sheet } = useAiConsentGate();
  /** null: not asked yet (sample replies); 'loading'; the AI's replies; or 'failed'. */
  const [ai, setAi] = useState<string[] | 'loading' | 'failed' | null>(null);
  const shown = useRef<string[]>([]);
  const abort = useRef<AbortController | null>(null);

  const write = () =>
    requireAiConsent(async () => {
      abort.current?.abort();
      const controller = new AbortController();
      abort.current = controller;
      setAi('loading');
      try {
        const { replies } = await writeReplies(
          {
            message: s.sampleMessage,
            mood: draft.mascot,
            previous: shown.current,
            customMood: {
              name,
              mascot: draft.mascot,
              traits: draft.traits,
              length: MOOD_LENGTHS[draft.length],
              emojiUse: MOOD_EMOJI_USES[draft.emojis],
              formality: MOOD_FORMALITIES[draft.tone],
              instructions: draft.notes.trim() || null,
            },
          },
          controller.signal,
        );
        if (controller.signal.aborted) return;
        shown.current = [...shown.current, ...replies];
        setAi(replies);
      } catch {
        if (!controller.signal.aborted) setAi('failed');
      }
    });

  // With AI consent already given, the real replies start at once.
  useEffect(() => {
    if (hasAiConsent()) write();
    return () => abort.current?.abort();
    // Only when the step opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const real = Array.isArray(ai);
  const replies = real ? ai : samples;
  return (
    <View style={{ gap: ob.space.md }}>
      <Title>{s.tryTitle}</Title>
      <Subtitle>{s.trySubtitle}</Subtitle>
      <GlassCard radius={ob.s(26)} style={{ padding: ob.s(16), gap: ob.space.sm, marginTop: ob.space.sm }}>
        {/* Who's answering */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: ob.space.sm, paddingBottom: ob.space.sm, borderBottomWidth: 1, borderBottomColor: t.divider }}>
          <MoodFace face={draft.face} mood={draft.mascot} size={ob.s(40)} />
          <Text numberOfLines={1} style={{ flex: 1, fontFamily: Fonts.displayBold, fontSize: ob.s(18), color: t.ink }}>
            {name}
          </Text>
        </View>
        <View style={{ alignSelf: 'flex-start', marginTop: ob.space.xs }}>
          <IncomingBubble text={s.sampleMessage} />
        </View>
        {ai === 'loading' ? (
          <Animated.View entering={FadeIn.duration(200)} style={{ alignSelf: 'flex-end' }}>
            <OutgoingBubble text={s.previewWriting(name)} />
          </Animated.View>
        ) : (
          replies.map((reply, i) => (
            <Animated.View key={`${reply}-${i}`} entering={FadeIn.delay(150 + i * 200).duration(280)} style={{ alignSelf: 'flex-end', maxWidth: '88%' }}>
              <OutgoingBubble text={reply} />
            </Animated.View>
          ))
        )}
      </GlassCard>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: ob.space.sm, marginHorizontal: ob.s(4) }}>
        <Text style={{ flex: 1, fontFamily: Fonts.body, fontSize: ob.caption.size, color: t.inkSoft }}>
          {real ? s.previewReal : ai === 'failed' ? s.previewFailed : ai === 'loading' ? '' : s.previewDemo}
        </Text>
        {ai !== 'loading' && <ReportLink target={{ kind: 'custom_mood', screen: 'mood/new', mood: draft.mascot, demo: !real, content: `${name}: ${replies.join(' / ')}` }} />}
      </View>
      {ai !== 'loading' && (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            Haptics.selectionAsync().catch(() => {});
            write();
          }}
          hitSlop={8}
          style={({ pressed }) => ({ alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: ob.s(6), paddingVertical: ob.s(10), paddingHorizontal: ob.s(18), borderRadius: 999, borderWidth: 1.5, borderColor: t.rowSelectedBorder, opacity: pressed ? 0.6 : 1 })}>
          <SymbolView name={real ? 'arrow.clockwise' : 'sparkles'} size={ob.s(15)} weight="semibold" tintColor={t.accent} />
          <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(15), color: t.accent }}>{real ? s.previewAgain : s.previewTryReal}</Text>
        </Pressable>
      )}
      {sheet}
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
