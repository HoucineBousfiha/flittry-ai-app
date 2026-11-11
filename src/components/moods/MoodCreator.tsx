import * as Haptics from 'expo-haptics';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useState } from 'react';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { Alert, KeyboardAvoidingView, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn, useReducedMotion, ZoomIn } from 'react-native-reanimated';

import { useFieldStyle } from '@/components/auth/PasswordFields';
import { goBack, RoundButton } from '@/components/NotificationsScreen';
import { useAnswers } from '@/components/onboarding/answers';
import { PrimaryButton } from '@/components/onboarding/Buttons';
import { IncomingBubble, OutgoingBubble } from '@/components/onboarding/ChatParts';
import { Mascot } from '@/components/onboarding/Mascot';
import { chosenMood } from '@/components/onboarding/recap';
import { Screen } from '@/components/onboarding/Screen';
import { Segmented } from '@/components/onboarding/Segmented';
import { Chip, GlassCard } from '@/components/onboarding/Surfaces';
import { useOB } from '@/components/onboarding/tokens';
import { Subtitle, Title } from '@/components/onboarding/Typography';
import { ReportLink } from '@/components/report/ReportSheet';
import { isRTL, useT } from '@/i18n';
import { CUSTOM_MOOD_LIMITS, MOOD_EMOJI_USES, MOOD_FORMALITIES, MOOD_LENGTHS, MOOD_TRAITS, type MoodTrait } from '@/lib/answerOptions';
import { useAccount, useMoodActions } from '@/lib/auth';
import { getCustomMood } from '@/lib/customMoods';
import { Fonts, MoodColors, ONBOARDING_MOODS, useTheme, type MoodId } from '@/theme';

/**
 * Create your own mood (PDF "Personalize"; the + after Home's moods): name it, pick its face (one of
 * the 5 mascots, Sassy for 18+ only), shape its voice (up to 3 traits, length, emojis, tone), add an
 * optional short note, preview it on a sample message, save.
 *
 * `?id=` edits a saved mood. Needs an account: moods are saved for it (`/api/moods` → Inngest →
 * `custom_moods`). The preview uses sample replies; the AI preview, moderating the note and the
 * subscriber lock come with M5/M8.
 */
const STEPS = ['name', 'mascot', 'voice', 'notes', 'preview'] as const;
type Step = (typeof STEPS)[number] | 'saved';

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

/** What the user builds (choices as positions in the pickers); saved as a `custom_moods` row. */
type Draft = { name: string; mascot: MoodId; traits: MoodTrait[]; length: number; emojis: number; tone: number; notes: string };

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
  const [step, setStep] = useState<Step>('name');
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<Draft>(() =>
    editing
      ? {
          name: editing.name,
          mascot: editing.mascot,
          traits: editing.traits,
          length: Math.max(0, MOOD_LENGTHS.indexOf(editing.length)),
          emojis: Math.max(0, MOOD_EMOJI_USES.indexOf(editing.emojiUse)),
          tone: Math.max(0, MOOD_FORMALITIES.indexOf(editing.formality)),
          notes: editing.instructions ?? '',
        }
      : { name: '', mascot: startMood === 'sassy' && !answers.adult ? 'playful' : startMood, traits: [], length: 0, emojis: 1, tone: 0, notes: '' },
  );
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const index = step === 'saved' ? STEPS.length : STEPS.indexOf(step);
  const name = draft.name.trim();

  /** Saved for the signed-in account (backend + Inngest). Stays on the preview if it fails. */
  const save = async () => {
    setSaving(true);
    const failure = await moods.save({
      id: editing?.id,
      name,
      mascot: draft.mascot,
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
    setStep(STEPS[index + 1]);
  };
  const back = () => {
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
            {step === 'mascot' && <MascotStep draft={draft} set={set} adult={answers.adult} />}
            {step === 'voice' && <VoiceStep draft={draft} set={set} />}
            {step === 'notes' && <NotesStep draft={draft} set={set} />}
            {step === 'preview' && <PreviewStep draft={draft} />}
            {step === 'saved' && <SavedStep draft={draft} />}
          </Animated.View>
        </ScrollView>
        <View style={{ paddingTop: ob.space.sm, paddingBottom: ob.space.sm }}>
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

/** 2 — One of the five mascots wears the mood. Sassy needs the 18+ confirmation. */
function MascotStep({ draft, set, adult }: StepProps & { adult: boolean }) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const reduceMotion = useReducedMotion();
  const [lockedTap, setLockedTap] = useState(false);
  const s = tr.moodCreator;
  const big = ob.s(150);
  const small = ob.s(52);
  return (
    <View style={{ gap: ob.space.md, alignItems: 'center' }}>
      <Title>{s.mascotTitle}</Title>
      <Subtitle>{s.mascotSubtitle}</Subtitle>
      <Animated.View key={draft.mascot} entering={reduceMotion ? undefined : ZoomIn.springify().damping(14)} style={{ marginTop: ob.space.md }}>
        <Mascot mood={draft.mascot} set="hero" size={big} />
      </Animated.View>
      <Text numberOfLines={1} style={{ fontFamily: Fonts.displayBold, fontSize: ob.s(22), color: MoodColors[draft.mascot] }}>
        {draft.name.trim() || tr.moods[draft.mascot]}
      </Text>
      <GlassCard radius={ob.s(26)} style={{ alignSelf: 'stretch', flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', paddingVertical: ob.s(12), marginTop: ob.space.sm }}>
        {ONBOARDING_MOODS.map((m) => {
          const locked = m === 'sassy' && !adult;
          const selected = draft.mascot === m;
          return (
            <Pressable
              key={m}
              accessibilityRole="button"
              accessibilityLabel={tr.moods[m]}
              accessibilityState={{ selected, disabled: locked }}
              onPress={() => {
                if (locked) {
                  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
                  return setLockedTap(true);
                }
                Haptics.selectionAsync().catch(() => {});
                setLockedTap(false);
                set({ mascot: m });
              }}
              style={{
                padding: ob.s(4),
                borderRadius: 999,
                borderWidth: 2,
                borderColor: selected ? MoodColors[m] : 'transparent',
                opacity: locked ? 0.45 : 1,
              }}>
              <Mascot mood={m} size={small} glow={false} gray={locked} />
              {locked && (
                <View style={{ position: 'absolute', end: 0, bottom: 0, width: ob.s(20), height: ob.s(20), borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: t.ink }}>
                  <SymbolView name="lock.fill" size={ob.s(10)} tintColor={t.surfacePage} />
                </View>
              )}
            </Pressable>
          );
        })}
      </GlassCard>
      <Text style={{ minHeight: ob.caption.line * 2, fontFamily: Fonts.body, fontSize: ob.caption.size, lineHeight: ob.caption.line, color: t.inkMuted, textAlign: 'center' }}>
        {lockedTap ? tr.home.moodLocked : ''}
      </Text>
    </View>
  );
}

/** 3 — Up to three traits, then length, emojis and tone. */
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
function PreviewStep({ draft }: { draft: Draft }) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const s = tr.moodCreator;
  const replies = s.previewReplies[draft.mascot];
  const name = draft.name.trim();
  return (
    <View style={{ gap: ob.space.md }}>
      <Title>{s.previewTitle}</Title>
      <Subtitle>{s.previewSubtitle}</Subtitle>
      <GlassCard radius={ob.s(26)} style={{ padding: ob.s(16), gap: ob.space.sm, marginTop: ob.space.sm }}>
        {/* Who's writing: the mascot, the name, the traits */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: ob.space.sm }}>
          <Mascot mood={draft.mascot} size={ob.s(44)} glow={false} />
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={{ fontFamily: Fonts.displayBold, fontSize: ob.s(18), color: t.ink }}>
              {name}
            </Text>
            <Text numberOfLines={1} style={{ fontFamily: Fonts.bodySemi, fontSize: ob.caption.size, color: MoodColors[draft.mascot] }}>
              {[...draft.traits.map((x) => s.traits[x]), s.lengths[draft.length], s.tones[draft.tone]].join(' · ')}
            </Text>
          </View>
        </View>
        <View style={{ height: 1, backgroundColor: t.divider, marginVertical: ob.space.xs }} />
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
      <Animated.View entering={reduceMotion ? undefined : ZoomIn.springify().damping(12)}>
        <Mascot mood={draft.mascot} set="hero" size={ob.s(170)} />
      </Animated.View>
      <Title hero>{s.savedTitle(draft.name.trim())}</Title>
      <Subtitle>{s.savedSubtitle}</Subtitle>
    </View>
  );
}
