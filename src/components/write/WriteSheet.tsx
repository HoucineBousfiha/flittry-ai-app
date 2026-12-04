import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, Switch, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn, FadeInDown, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { useAiConsentGate } from '@/components/aiConsent/AiConsent';
import { BottomSheet } from '@/components/BottomSheet';
import { saveAndSync } from '@/lib/backend';
import { LANGUAGES } from '@/components/onboarding/languages';
import { Mascot } from '@/components/onboarding/Mascot';
import { useAnswers } from '@/components/onboarding/answers';
import { chosenMood } from '@/components/onboarding/recap';
import { useOB } from '@/components/onboarding/tokens';
import { ReportLink } from '@/components/report/ReportSheet';
import { INPUT_ALIGN, getLanguage, useT } from '@/i18n';
import { useActiveCustomMood } from '@/lib/activeMood';
import { failureOf, runTextTool, translateChoices, translateText, writeReplies, TRANSLATE_TO, type ToolFailure, type TranslateTo } from '@/lib/aiTools';
import { SPICE_LEVELS, type SpiceLevel } from '@/lib/answerOptions';
import { useCustomMoods, type CustomMood } from '@/lib/customMoods';
import { getFace } from '@/lib/moodFaces';
import { MoodFace } from '@/components/moods/MoodFace';
import type { ReportTarget } from '@/lib/reports';
import { toolIconUri } from '@/lib/imagekit';
import { track } from '@/lib/analytics';
import { setChatMemory, useChatMemory } from '@/lib/chatMemory';
import { chatMemoryActive, loadChats, memoryBody, payload, picked, record, saveChats, type Payload } from '@/lib/chatMemoryStore';
import { usePlan } from '@/lib/purchases';
import { noteGoodMoment } from '@/lib/reviewPrompt';
import { Settings } from '@/lib/settings';
import { Fonts, ONBOARDING_MOODS, useTheme, type MoodId } from '@/theme';
import { Text, TextInput } from '@/components/AppText';

/**
 * Write: Flittry's tools in the app, a bottom sheet over Home, for people who don't use the
 * keyboard. One text box and one
 * switch that says whose message it is:
 * - "They sent it": Replies (three, in the mood) and Translate (then reply in their language);
 * - "I wrote it": Rewrite (in the mood), Shorten, Expand, and "Use it" to keep working on the result.
 * Picking a tool, a mood, a spice or a language runs it at once; each result is kept until the text
 * changes, so going back and forth costs nothing. Same server routes as the keyboard.
 *
 * Chat Memory (Plus): replies follow the conversation, with the same saved conversations as the
 * keyboard (`src/lib/chatMemoryStore.ts`); copying a reply counts as the user's pick. A switch
 * under the moods shows it and turns it on or off (synced with Settings and the keyboard).
 */
export type WriteMode = 'their' | 'mine';
type Tool = 'replies' | 'translate' | 'rewrite' | 'shorten' | 'expand';

const TOOLS: Record<WriteMode, Tool[]> = { their: ['replies', 'translate'], mine: ['rewrite', 'shorten', 'expand'] };
/** The 3D icon of each tool (the keyboard's options art, from ImageKit). Replies: the moods' faces. */
const TOOL_ICON = { replies: 'moods', translate: 'translate', rewrite: 'rewrite', shorten: 'shorten', expand: 'expand' } as const;
const SPICE_EMOJI: Record<SpiceLevel, string> = { teasing: '🌶️', bold: '😈', fire: '🔥' };
const usesMood = (tool: Tool) => tool === 'replies' || tool === 'rewrite';

type Result =
  | { status: 'loading' }
  | { status: 'done'; items: string[]; meanings?: string[]; from?: string; shown: string[]; left?: number; remembered?: boolean }
  | { status: 'error'; failure: ToolFailure | 'empty' };

const isArabicScript = (text: string) => /[؀-ۿ]/.test(text.slice(0, 40));
const languageName = (code: string) => LANGUAGES.find((l) => l.code === code || l.code.startsWith(`${code}-`))?.native ?? code.toUpperCase();

export function WriteSheet({ initialText = '', initialMode = 'their', onClose }: { initialText?: string; initialMode?: WriteMode; onClose: () => void }) {
  const t = useTheme();
  const { height } = useWindowDimensions();
  const ob = useOB();
  const tr = useT();
  const s = tr.write;
  const answers = useAnswers();
  const customMoods = useCustomMoods();
  const activeCustom = useActiveCustomMood();
  // The mood picked on Home (a custom mood writes in the mood it's built on, as in the keyboard).
  const homeMood = (customMoods.find((m) => m.id === activeCustom)?.mascot as MoodId | undefined) ?? chosenMood(answers);

  const [mode, setMode] = useState<WriteMode>(initialMode);
  const [text, setText] = useState(initialText);
  const [tool, setTool] = useState<Tool>(TOOLS[initialMode][0]);
  const [mood, setMood] = useState<MoodId>(homeMood);
  /** One of the user's own moods (its id), when picked: the server writes in its voice; `mood` is its base. */
  const [customId, setCustomId] = useState<string | null>(() => (customMoods.some((m) => m.id === activeCustom && !m.locked) ? activeCustom : null));
  // Translate's languages: the user's writing languages first, then all the others.
  const choices = translateChoices(answers.languages, getLanguage());
  // The target starts on the app language (their own), else their first writing language.
  const [to, setTo] = useState<TranslateTo>(() => (TRANSLATE_TO.includes(getLanguage()) ? getLanguage() : choices[0] ?? 'en'));
  /** The user picked the target themself: it's kept even when the message is already in it. */
  const toPicked = useRef(false);
  /** Replies opened from a translation: also what each one means, in the language translated into. */
  const [explainIn, setExplainIn] = useState<TranslateTo | undefined>();
  const [results, setResults] = useState<Record<string, Result>>({});
  const abort = useRef<AbortController | null>(null);
  const { requireAiConsent, sheet } = useAiConsentGate();
  /** Chat Memory: the conversation the message was matched to (asked again, it stays there; a copied reply lands in it). */
  /** `remembered`: the replies followed earlier messages of that conversation (the 🧠 sign shows). */
  const chatMatch = useRef<{ message: string; chatId: string; remembered: boolean } | null>(null);

  /** Chat Memory: saves where the message belongs and the new summary; on the free plan it turns off. */
  const rememberMatch = (set: { chat?: { index: number; summary: string }; memory?: string }, message: string, sentMemory: Payload) => {
    if (set.memory === 'plus_required') {
      setChatMemory(false);
      chatMatch.current = null;
      return;
    }
    if (!set.chat) return;
    // Two moods asked quickly for one message: the first answer placed it.
    if (!sentMemory.known && chatMatch.current?.message === message) return;
    const saved = record(message, set.chat.index, set.chat.summary, sentMemory, loadChats(), Date.now());
    saveChats(saved.chats);
    // Remembered: a saved conversation was continued (asked again: it had messages before this one).
    const remembered = set.chat.index >= 0 && (!sentMemory.known || (sentMemory.chats[0]?.turns.length ?? 0) > 0);
    chatMatch.current = { message, chatId: saved.chatId, remembered };
  };
  /** "Forget this chat" (the 🧠 sign): that conversation goes; the next message starts a new one. */
  const forgetChat = () => {
    const match = chatMatch.current;
    if (!match) return;
    Alert.alert(s.forgetChatTitle, s.forgetChatBody, [
      { text: tr.inbox.cancel, style: 'cancel' },
      {
        text: s.forgetChatConfirm,
        style: 'destructive',
        onPress: () => {
          saveChats(loadChats().filter((c) => c.id !== match.chatId));
          chatMatch.current = null;
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
          setResults((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v.status === 'done' ? { ...v, remembered: false } : v])));
        },
      },
    ]);
  };
  /** Chat Memory: the copied reply is what the user (probably) said next. */
  const rememberPick = (reply: string) => {
    const match = chatMatch.current;
    if (!match || match.message !== text.trim() || !chatMemoryActive()) return;
    saveChats(picked(reply, match.message, match.chatId, loadChats(), Date.now()));
  };

  const keyOf = (o: { tool: Tool; mood: MoodId; customId: string | null; to: TranslateTo; explainIn?: TranslateTo; text: string }) =>
    [o.tool, usesMood(o.tool) ? (o.customId ?? o.mood) : '', o.tool === 'translate' ? o.to : '', o.tool === 'replies' ? (o.explainIn ?? '') : '', o.text.trim()].join('|');
  const current = { tool, mood, customId, to, explainIn, text };
  const result = results[keyOf(current)];

  /** Runs a tool (`again`: new versions, different from the ones shown). Every value is passed in, never read from state. */
  const run = (o: typeof current, again = false) => {
    const message = o.text.trim();
    const key = keyOf(o);
    if (!message) {
      setResults((r) => ({ ...r, [key]: { status: 'error', failure: 'empty' } }));
      return;
    }
    const before = results[key];
    const shown = again && before?.status === 'done' ? [...before.shown, ...before.items] : [];
    requireAiConsent(async () => {
      abort.current?.abort();
      const controller = new AbortController();
      abort.current = controller;
      setResults((r) => ({ ...r, [key]: { status: 'loading' } }));
      try {
        let done: Result;
        if (o.tool === 'replies') {
          const matched = chatMatch.current?.message === message ? chatMatch.current.chatId : null;
          const sentMemory = chatMemoryActive() ? payload(loadChats(), message, matched, Date.now()) : null;
          const set = await writeReplies(
            { message, mood: o.mood, previous: shown, explainIn: o.explainIn, customMoodId: o.customId ?? undefined, memory: sentMemory ? memoryBody(sentMemory) : undefined },
            controller.signal,
          );
          if (sentMemory) rememberMatch(set, message, sentMemory);
          const remembered = !!sentMemory && chatMatch.current?.message === message && chatMatch.current.remembered;
          done = { status: 'done', items: set.replies, meanings: set.meanings, shown, left: set.left, remembered };
        } else if (o.tool === 'translate') {
          const { from, translation } = await translateText({ text: message, to: o.to }, controller.signal);
          // Already in the target (an English message, English app): translate into the user's next
          // language instead, as the keyboard does. Not when the user picked the target.
          const next = !toPicked.current && sameLanguage(from, o.to) ? nextTarget(from, [getLanguage(), ...answers.languages]) : null;
          if (next && !controller.signal.aborted) {
            // Forget this attempt (else picking this language later would show it loading forever).
            setResults((r) => {
              const { [key]: _skipped, ...rest } = r;
              return rest;
            });
            setTo(next);
            run({ ...o, to: next });
            return;
          }
          done = { status: 'done', items: [translation], from, shown };
        } else {
          const edited = await runTextTool({ action: o.tool, text: message, mood: o.mood, previous: shown, customMoodId: o.customId ?? undefined }, controller.signal);
          done = { status: 'done', items: [edited], shown };
        }
        if (controller.signal.aborted) return;
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        track('ai_tool_used', { tool: o.tool, mood: o.customId ? 'custom' : o.mood, outcome: 'ok' });
        setResults((r) => ({ ...r, [key]: done }));
      } catch (error) {
        if (controller.signal.aborted) return;
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
        const failure = failureOf(error);
        track('ai_tool_used', { tool: o.tool, mood: o.customId ? 'custom' : o.mood, outcome: failure });
        if (failure === 'quota') track('free_limit_reached', { where: 'app' });
        setResults((r) => ({ ...r, [key]: { status: 'error', failure } }));
      }
    });
  };

  // Coming from Home with a message: the replies start at once.
  useEffect(() => {
    if (initialText.trim()) run(current);
    return () => abort.current?.abort();
    // Only when the screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** A choice that changes the result: show it if it's known, else run it. */
  const choose = (next: Partial<typeof current>) => {
    const o = { ...current, ...next };
    if (next.tool) setTool(next.tool);
    if (next.mood) setMood(next.mood);
    if ('customId' in next) setCustomId(next.customId ?? null);
    if (next.to) setTo(next.to);
    if ('explainIn' in next) setExplainIn(next.explainIn);
    Haptics.selectionAsync().catch(() => {});
    if (!results[keyOf(o)] && o.text.trim()) run(o);
  };

  const switchMode = (next: WriteMode) => {
    if (next === mode) return;
    Haptics.selectionAsync().catch(() => {});
    setMode(next);
    setTool(TOOLS[next][0]);
    setExplainIn(undefined);
  };

  const pickSpice = (level: SpiceLevel) => {
    if (level === answers.spice) return;
    saveAndSync({ spice: level });
    // The spice isn't part of the result's key: run again with it.
    Haptics.selectionAsync().catch(() => {});
    setTimeout(() => run(current), 0);
  };

  const onUse = (value: string) => {
    setText(value);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  };
  const onReplyInTheirLanguage = () => {
    const from = result?.status === 'done' ? result.from : undefined;
    setMode('their');
    choose({ tool: 'replies', explainIn: from && from !== to ? to : undefined });
  };

  return (
    <BottomSheet
      visible
      onClose={onClose}
      closeLabel={tr.common.close}
      maxHeight={height * 0.92}
      dragFromHandle
      header={(dismiss) => (
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: ob.s(14) }}>
          <View style={{ width: ob.s(34) }} />
          <Text accessibilityRole="header" style={{ flex: 1, textAlign: 'center', fontFamily: Fonts.displayBold, fontSize: ob.s(22), color: t.ink }}>
            {s.title}
          </Text>
          <IconButton icon="xmark" label={tr.common.close} onPress={dismiss} />
        </View>
      )}>
      {() => (
        <>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            style={{ flexGrow: 0, flexShrink: 1 }}
            contentContainerStyle={{ paddingBottom: ob.s(14) }}>
            <Segmented value={mode} onChange={switchMode} labels={{ their: s.theySent, mine: s.iWrote }} />

            <TextCard value={text} onChange={setText} placeholder={mode === 'their' ? s.theirPlaceholder : s.minePlaceholder} />

            <View style={{ flexDirection: 'row', gap: ob.s(8), marginTop: ob.s(12) }}>
              {TOOLS[mode].map((id) => (
                <ToolChip key={id} tool={id} label={s.tools[id]} selected={tool === id} onPress={() => choose({ tool: id, ...(id === 'replies' ? {} : { explainIn: undefined }) })} />
              ))}
            </View>

            {usesMood(tool) && (
              <Animated.View entering={FadeIn.duration(180)} style={{ marginTop: ob.s(14), gap: ob.s(10) }}>
                <MoodRow
                  mood={mood}
                  customId={customId}
                  custom={customMoods.filter((m) => !m.locked)}
                  adult={answers.adult}
                  onPick={(m) => {
                    track('mood_picked', { mood: m, where: 'write' });
                    choose({ mood: m, customId: null });
                  }}
                  onPickCustom={(m) => {
                    track('mood_picked', { mood: 'custom', where: 'write' });
                    choose({ mood: m.mascot as MoodId, customId: m.id });
                  }}
                />
                {mood === 'sassy' && !customId && answers.adult && <SpiceRow value={answers.spice} onPick={pickSpice} />}
                {tool === 'replies' && <ChatMemoryRow />}
              </Animated.View>
            )}

            {tool === 'translate' && (
              <Animated.View entering={FadeIn.duration(180)} style={{ marginTop: ob.s(14) }}>
                <Label text={s.translateTo} />
                <LanguagePicker
                  choices={choices}
                  value={to}
                  onPick={(code) => {
                    toPicked.current = true;
                    choose({ to: code });
                  }}
                />
              </Animated.View>
            )}

            <View style={{ marginTop: ob.s(18) }}>
              <ResultBody
                tool={tool}
                mood={mood}
                moodName={customMoods.find((m) => m.id === customId)?.name}
                result={result}
                from={result?.status === 'done' ? result.from : undefined}
                onCopied={tool === 'replies' ? rememberPick : undefined}
                onForgetChat={forgetChat}
              />
            </View>
          </ScrollView>

          {/* The next step, always in reach: never scrolled away under the results. */}
          <Footer
            tool={tool}
            mood={mood}
            result={result}
            to={to}
            onRun={() => run(current)}
            onAgain={() => run(current, true)}
            onUse={onUse}
            onReplyInTheirLanguage={onReplyInTheirLanguage}
          />
          {/* Inside the sheet, so the consent card shows over it. */}
          {sheet}
        </>
      )}
    </BottomSheet>
  );
}

/**
 * A solid card for the sheet. Liquid Glass needs something behind it to look right: on the sheet's
 * flat color it showed patches and glows.
 */
function useCard() {
  const t = useTheme();
  return { backgroundColor: t.surfaceRaised, borderWidth: 1, borderColor: t.divider, boxShadow: t.scheme === 'dark' ? undefined : '0 2px 8px rgba(91,57,227,0.06)' } as const;
}

function Label({ text }: { text: string }) {
  const t = useTheme();
  const ob = useOB();
  return <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(13), color: t.inkMuted, marginBottom: ob.s(8), textAlign: INPUT_ALIGN }}>{text}</Text>;
}

/** Same language, ignoring the region or script ("pt" and "pt-BR", "zh" and "zh-Hans"). */
const sameLanguage = (a: string, b: string) => a.split('-')[0].toLowerCase() === b.split('-')[0].toLowerCase();

/**
 * The target when the message is already in the chosen one: the app language, then the user's
 * writing languages, then English, then French; never the message's own language.
 */
function nextTarget(from: string, mine: string[]): string | null {
  return [...mine, 'en', 'fr'].find((code) => TRANSLATE_TO.includes(code) && !sameLanguage(code, from)) ?? null;
}

/** Lowercase, without accents: "Español" and "espanol" match. */
const fold = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/**
 * Translate's languages: a search field (own name, English name, name in the app language from
 * the app's own strings, or code; accents ignored), then the languages as a sideways row, the
 * user's own first.
 */
function LanguagePicker({ choices, value, onPick }: { choices: string[]; value: string; onPick: (code: string) => void }) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const card = useCard();
  const [query, setQuery] = useState('');
  const q = fold(query.trim());
  const shown = q
    ? choices.filter((code) => {
        const language = LANGUAGES.find((l) => l.code === code);
        return [language?.native ?? '', language?.english ?? '', tr.languageNames[code as keyof typeof tr.languageNames] ?? '', code].some((name) => fold(name).includes(q));
      })
    : choices;
  const height = ob.s(40);
  return (
    <View style={{ gap: ob.s(10) }}>
      <View style={{ ...card, height, borderRadius: height / 2, flexDirection: 'row', alignItems: 'center', paddingHorizontal: ob.s(14), gap: ob.s(8) }}>
        <SymbolView name="magnifyingglass" size={ob.s(14)} weight="semibold" tintColor={t.inkSoft} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={tr.write.searchLanguage}
          placeholderTextColor={t.inkSoft}
          selectionColor={t.accent}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
          onSubmitEditing={() => shown[0] && onPick(shown[0])}
          accessibilityLabel={tr.write.searchLanguage}
          style={{ flex: 1, padding: 0, fontFamily: Fonts.bodySemi, fontSize: ob.s(15), color: t.ink, textAlign: INPUT_ALIGN }}
        />
        {query ? (
          <Pressable accessibilityRole="button" accessibilityLabel={tr.write.clear} onPress={() => setQuery('')} hitSlop={10}>
            <SymbolView name="xmark.circle.fill" size={ob.s(16)} tintColor={t.inkSoft} />
          </Pressable>
        ) : null}
      </View>
      {shown.length ? (
        // All of Flittry's languages, the user's own first: scroll sideways for more.
        <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -ob.gutter }} contentContainerStyle={{ gap: ob.s(8), paddingHorizontal: ob.gutter }}>
          {shown.map((code) => (
            <Pill key={code} label={languageName(code)} selected={value === code} onPress={() => onPick(code)} fit />
          ))}
        </ScrollView>
      ) : (
        <Text style={{ height: ob.s(38), lineHeight: ob.s(38), fontFamily: Fonts.bodySemi, fontSize: ob.s(14), color: t.inkSoft, textAlign: 'center' }}>{tr.write.noLanguage}</Text>
      )}
    </View>
  );
}

/** "They sent it" / "I wrote it": whose message is in the box decides the tools. */
function Segmented({ value, onChange, labels }: { value: WriteMode; onChange: (mode: WriteMode) => void; labels: Record<WriteMode, string> }) {
  const t = useTheme();
  const ob = useOB();
  const height = ob.s(44);
  const inner = height - ob.s(8);
  return (
    <View style={{ height, borderRadius: height / 2, flexDirection: 'row', padding: ob.s(4), backgroundColor: `${t.accent}14` }}>
      {(['their', 'mine'] as const).map((mode) => {
        const on = value === mode;
        return (
          <Pressable
            key={mode}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(mode)}
            style={{
              flex: 1,
              height: inner,
              borderRadius: inner / 2,
              alignItems: 'center',
              justifyContent: 'center',
              flexDirection: 'row',
              gap: ob.s(6),
              paddingHorizontal: ob.s(8),
              backgroundImage: on ? t.primaryGradient : undefined,
              boxShadow: on ? '0 3px 8px rgba(91,57,227,0.25)' : undefined,
            }}>
            <SymbolView name={mode === 'their' ? 'tray.and.arrow.down.fill' : 'square.and.pencil'} size={ob.s(14)} weight="semibold" tintColor={on ? t.onPrimary : t.inkMuted} />
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ flexShrink: 1, fontFamily: Fonts.bodyBold, fontSize: ob.s(15), color: on ? t.onPrimary : t.inkMuted }}>
              {labels[mode]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** The text: pasted or typed, always editable. Paste while empty, a small ✕ in the corner once there's text. */
function TextCard({ value, onChange, placeholder }: { value: string; onChange: (text: string) => void; placeholder: string }) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const card = useCard();
  const paste = async () => {
    const copied = await Clipboard.getStringAsync().catch(() => '');
    if (copied.trim()) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      onChange(copied.trim());
    }
  };
  const corner = ob.s(28);
  const rtl = value ? isArabicScript(value) : false;
  return (
    <View style={{ ...card, marginTop: ob.s(12), borderRadius: ob.s(20), paddingVertical: ob.s(12), paddingStart: ob.s(16), paddingEnd: ob.s(12) + corner, minHeight: ob.s(64) }}>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={t.inkSoft}
        selectionColor={t.accent}
        multiline
        scrollEnabled
        accessibilityLabel={placeholder}
        style={{
          maxHeight: ob.s(120),
          padding: 0,
          fontFamily: Fonts.bodySemi,
          fontSize: ob.s(17),
          lineHeight: ob.s(23),
          color: t.ink,
          textAlign: value ? (rtl ? 'right' : 'left') : INPUT_ALIGN,
          writingDirection: rtl ? 'rtl' : 'ltr',
          textAlignVertical: 'top',
        }}
      />
      <View style={{ position: 'absolute', top: ob.s(10), end: ob.s(10) }}>
        {value ? (
          <Pressable accessibilityRole="button" accessibilityLabel={tr.write.clear} onPress={() => onChange('')} hitSlop={10}>
            <View style={{ width: corner, height: corner, borderRadius: corner / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: `${t.ink}12` }}>
              <SymbolView name="xmark" size={ob.s(11)} weight="bold" tintColor={t.inkMuted} />
            </View>
          </Pressable>
        ) : (
          <Pressable accessibilityRole="button" accessibilityLabel={tr.write.paste} onPress={paste} hitSlop={10}>
            <View style={{ height: corner, borderRadius: corner / 2, paddingHorizontal: ob.s(10), flexDirection: 'row', alignItems: 'center', gap: ob.s(4), backgroundColor: `${t.accent}1A` }}>
              <SymbolView name="doc.on.clipboard" size={ob.s(12)} weight="semibold" tintColor={t.accent} />
              <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(13), color: t.accent }}>{tr.write.paste}</Text>
            </View>
          </Pressable>
        )}
      </View>
    </View>
  );
}

/** One tool: its 3D icon beside its name. The picked one is filled with Flittry's violet tint. */
function ToolChip({ tool, label, selected, onPress }: { tool: Tool; label: string; selected: boolean; onPress: () => void }) {
  const t = useTheme();
  const ob = useOB();
  const card = useCard();
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => ({ flex: 1, transform: [{ scale: pressed ? 0.96 : 1 }] })}>
      <View
        style={{
          ...card,
          height: ob.s(52),
          borderRadius: ob.s(16),
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: ob.s(6),
          paddingHorizontal: ob.s(8),
          borderWidth: selected ? 2 : 1,
          borderColor: selected ? t.accent : t.divider,
          backgroundColor: selected ? `${t.accent}14` : t.surfaceRaised,
        }}>
        <Image source={{ uri: toolIconUri(TOOL_ICON[tool]) }} style={{ width: ob.s(30), height: ob.s(30) }} contentFit="contain" cachePolicy="memory-disk" />
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ flexShrink: 1, fontFamily: Fonts.bodyBold, fontSize: ob.s(14), color: selected ? t.accent : t.ink }}>
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

/** The five moods, small (Sassy needs 18+). */
function MoodRow({
  mood,
  customId,
  custom,
  adult,
  onPick,
  onPickCustom,
}: {
  mood: MoodId;
  customId: string | null;
  custom: CustomMood[];
  adult: boolean;
  onPick: (mood: MoodId) => void;
  onPickCustom: (mood: CustomMood) => void;
}) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const size = ob.s(44);
  const cell = size + ob.s(18);
  const bubble = (key: string, label: string, on: boolean, locked: boolean, art: React.ReactNode, onPress: () => void, ring?: string) => (
    <Pressable
      key={key}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityHint={locked ? tr.home.moodLocked : undefined}
      accessibilityState={{ selected: on, disabled: locked }}
      disabled={locked}
      onPress={() => !on && onPress()}
      style={({ pressed }) => ({ width: custom.length ? cell : undefined, flex: custom.length ? undefined : 1, alignItems: 'center', transform: [{ scale: pressed ? 0.93 : 1 }] })}>
      <View style={{ width: size, height: size, borderRadius: 999, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: on ? (ring ?? t.accent) : 'transparent' }}>{art}</View>
      <Text numberOfLines={1} style={{ maxWidth: cell, marginTop: ob.s(3), fontFamily: on ? Fonts.bodyBold : Fonts.bodySemi, fontSize: ob.s(11.5), color: on ? t.accent : t.inkMuted }}>
        {label}
      </Text>
    </Pressable>
  );
  const five = ONBOARDING_MOODS.map((m) =>
    bubble(m, tr.moods[m], !customId && m === mood, m === 'sassy' && !adult, <Mascot mood={m} set="hero" size={size - ob.s(8)} glow={false} gray={m === 'sassy' && !adult} />, () => onPick(m)),
  );
  // The user's own moods after the five (they scroll sideways when there are some).
  const own = custom.map((m) =>
    bubble(m.id, m.name, m.id === customId, false, <MoodFace face={m.face} mood={m.mascot} size={size - ob.s(8)} />, () => onPickCustom(m), getFace(m.face)?.color),
  );
  if (!custom.length) return <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>{five}</View>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -ob.gutter }} contentContainerStyle={{ paddingHorizontal: ob.gutter - ob.s(6), alignItems: 'flex-start' }}>
      {five}
      <View style={{ width: 1, height: size * 0.6, marginTop: size * 0.2, marginHorizontal: ob.s(4), backgroundColor: t.divider }} />
      {own}
    </ScrollView>
  );
}

/** Sassy's spice: a heat scale, as in the keyboard. */
function SpiceRow({ value, onPick }: { value: SpiceLevel; onPick: (level: SpiceLevel) => void }) {
  const tr = useT();
  const ob = useOB();
  return (
    <View style={{ flexDirection: 'row', gap: ob.s(8) }} accessibilityLabel={tr.write.spice}>
      {SPICE_LEVELS.map((level) => (
        <Pill key={level} label={`${SPICE_EMOJI[level]} ${tr.write.spiceLevels[level]}`} selected={value === level} onPress={() => onPick(level)} />
      ))}
    </View>
  );
}

/** What the tool gave (its actions are in the footer): loading, the result, or what went wrong. */
/** `moodName`: the user's own mood's name, when it's the one writing. */
function ResultBody({
  tool,
  mood,
  moodName,
  result,
  from,
  onCopied,
  onForgetChat,
}: {
  tool: Tool;
  mood: MoodId;
  moodName?: string;
  result: Result | undefined;
  from?: string;
  onCopied?: (text: string) => void;
  onForgetChat?: () => void;
}) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const s = tr.write;
  if (!result) return null;
  if (result.status === 'loading') {
    const line = tool === 'translate' ? s.translating : usesMood(tool) ? s.writing(moodName ?? tr.moods[mood]) : s.working;
    return (
      <View style={{ gap: ob.s(8) }}>
        <Label text={line} />
        {Array.from({ length: tool === 'replies' ? 3 : 1 }, (_, i) => (
          <Shimmer key={i} />
        ))}
      </View>
    );
  }
  if (result.status === 'error') {
    const note = result.failure === 'empty' ? s.errors.empty : result.failure === 'consent' ? s.errors.failed : s.errors[result.failure];
    return (
      <Animated.View entering={FadeIn.duration(180)} style={{ alignItems: 'center', paddingVertical: ob.s(8) }}>
        <Text style={{ fontFamily: Fonts.bodySemi, fontSize: ob.s(15), lineHeight: ob.s(21), color: t.inkMuted, textAlign: 'center' }}>{note}</Text>
        {/* A Plus tool, or the free replies used up: Flittry Plus opens it. */}
        {(result.failure === 'plus' || result.failure === 'quota') && (
          <View style={{ marginTop: ob.s(12), alignSelf: 'stretch' }}>
            <SmallButton icon="crown.fill" label={s.getPlus} onPress={() => router.push({ pathname: '/paywall', params: { from: result.failure === 'quota' ? 'limit' : 'tool' } })} primary grow />
          </View>
        )}
      </Animated.View>
    );
  }
  if (tool === 'replies') {
    return (
      <View style={{ gap: ob.s(8) }}>
        <RepliesHeader remembered={!!result.remembered && !!onForgetChat} onForget={onForgetChat} />
        {result.items.map((reply, i) => (
          <Animated.View key={`${reply}-${i}`} entering={FadeInDown.delay(i * 80).duration(240)}>
            <CopyCard text={reply} meaning={result.meanings?.[i]} onCopied={onCopied} />
          </Animated.View>
        ))}
        {/* Free plan: how many free replies are left today. */}
        {result.left !== undefined && (
          <Text style={{ marginTop: ob.s(2), fontFamily: Fonts.bodySemi, fontSize: ob.caption.size, color: t.inkMuted, textAlign: 'center' }}>{s.freeLeft(result.left)}</Text>
        )}
      </View>
    );
  }
  return (
    <Animated.View entering={FadeInDown.duration(240)}>
      {tool === 'translate' && from ? <Label text={s.from(languageName(from))} /> : null}
      <CopyCard text={result.items[0]} big />
    </Animated.View>
  );
}

/**
 * The bottom of the sheet: the next step for what's on screen. Nothing yet: run the tool. Replies:
 * New replies. Translate: Reply in their language. Rewrite, Shorten, Expand: Try again and Use it.
 * Report sits at the end whenever there's a result.
 */
function Footer({
  tool,
  mood,
  result,
  to,
  onRun,
  onAgain,
  onUse,
  onReplyInTheirLanguage,
}: {
  tool: Tool;
  mood: MoodId;
  result: Result | undefined;
  to: TranslateTo;
  onRun: () => void;
  onAgain: () => void;
  onUse: (text: string) => void;
  onReplyInTheirLanguage: () => void;
}) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const s = tr.write;
  if (result?.status === 'loading') return null;

  let content: React.ReactNode;
  if (!result) {
    content = <WideButton icon="sparkles" label={s.tools[tool]} onPress={onRun} />;
  } else if (result.status === 'error') {
    const retry = result.failure === 'failed' || result.failure === 'consent';
    if (!retry) return null;
    content = <WideButton icon="arrow.clockwise" label={s.tryAgain} onPress={onRun} />;
  } else {
    const from = result.from;
    const report: ReportTarget = {
      kind: tool === 'replies' ? 'reply' : tool === 'translate' ? 'translation' : 'rewrite',
      content: result.items.join(' / '),
      screen: `home/write/${tool}`,
      mood: usesMood(tool) ? mood : undefined,
      context: tool === 'translate' ? { translate_from: from ?? 'und', translate_to: to } : { tool },
    };
    content = (
      <View style={{ gap: ob.s(6) }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: ob.s(8) }}>
          {tool === 'replies' && <SmallButton icon="arrow.clockwise" label={s.newReplies} onPress={onAgain} grow />}
          {tool === 'translate' && <SmallButton icon="bubble.left.and.bubble.right.fill" label={s.replyInTheirLanguage} onPress={onReplyInTheirLanguage} primary grow />}
          {tool !== 'replies' && tool !== 'translate' && (
            <>
              <SmallButton icon="arrow.clockwise" label={s.tryAgain} onPress={onAgain} grow />
              <SmallButton icon="arrow.up.doc" label={s.useIt} hint={s.useItHint} onPress={() => onUse(result.items[0])} primary grow />
            </>
          )}
        </View>
        {/* Under the main button, quiet and centered. */}
        <ReportLink target={report} style={{ alignSelf: 'center' }} />
      </View>
    );
  }
  return (
    <Animated.View entering={FadeIn.duration(160)} style={{ paddingTop: ob.s(12), borderTopWidth: 1, borderTopColor: t.divider }}>
      {content}
    </Animated.View>
  );
}

/** A result: tap to copy it (a green ✓ and "Copied" for a moment). `meaning`: what it says in the user's language. */
function CopyCard({ text, meaning, big, onCopied }: { text: string; meaning?: string; big?: boolean; onCopied?: (text: string) => void }) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const card = useCard();
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const copy = () => {
    Clipboard.setStringAsync(text).catch(() => {});
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    onCopied?.(text);
    // A good moment: after enough real use, the App Store rating request (never in onboarding, 5.6.3).
    noteGoodMoment();
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1500);
  };
  const rtl = isArabicScript(text);
  const icon = ob.s(30);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={meaning ? `${text}. ${meaning}` : text}
      accessibilityHint={tr.write.copy}
      onPress={copy}
      style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.98 : 1 }] })}>
      <View
        style={{
          ...card,
          borderRadius: ob.s(18),
          paddingVertical: ob.s(big ? 14 : 11),
          paddingStart: ob.s(16),
          paddingEnd: ob.s(10),
          flexDirection: 'row',
          alignItems: 'center',
          gap: ob.s(10),
          borderColor: copied ? t.success : t.divider,
        }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: Fonts.bodySemi, fontSize: ob.s(big ? 17 : 16), lineHeight: ob.s(big ? 24 : 22), color: t.ink, textAlign: rtl ? 'right' : 'left', writingDirection: rtl ? 'rtl' : 'ltr' }}>
            {text}
          </Text>
          {meaning ? (
            <Text style={{ marginTop: ob.s(3), fontFamily: Fonts.bodySemi, fontSize: ob.s(13), lineHeight: ob.s(18), color: t.inkSoft, textAlign: isArabicScript(meaning) ? 'right' : 'left' }}>{meaning}</Text>
          ) : null}
        </View>
        <View style={{ width: icon, height: icon, borderRadius: icon / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: copied ? t.success : `${t.accent}1A` }}>
          <SymbolView name={copied ? 'checkmark' : 'doc.on.doc'} size={ob.s(13)} weight="bold" tintColor={copied ? t.onPrimary : t.accent} />
        </View>
      </View>
      {copied && (
        <Animated.View entering={FadeIn.duration(120)} style={{ position: 'absolute', top: -ob.s(9), end: ob.s(14), paddingHorizontal: ob.s(8), paddingVertical: ob.s(2), borderRadius: 999, backgroundColor: t.success }}>
          <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(11), color: t.onPrimary }}>{tr.write.copied}</Text>
        </Animated.View>
      )}
    </Pressable>
  );
}

/**
 * Chat Memory, where the replies are written: on or off at a glance (the same switch as Settings
 * and the keyboard). A free user's tap opens the paywall.
 */
function ChatMemoryRow() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const s = tr.settings;
  const card = useCard();
  const { plus, known } = usePlan();
  const memory = useChatMemory();
  const locked = known && !plus;
  const on = memory.on && !locked;
  const toggle = (next: boolean) => {
    if (locked) {
      router.push({ pathname: '/paywall', params: { from: 'tool' } });
      return;
    }
    Haptics.selectionAsync().catch(() => {});
    setChatMemory(next);
  };
  return (
    <View style={{ ...card, borderRadius: ob.s(16), paddingVertical: ob.s(8), paddingHorizontal: ob.s(12), flexDirection: 'row', alignItems: 'center', gap: ob.s(10) }}>
      <SymbolView name="bubble.left.and.text.bubble.right.fill" size={ob.s(18)} tintColor={on ? t.accent : t.inkSoft} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(15), color: t.ink, textAlign: INPUT_ALIGN }}>{s.chatMemory}</Text>
        <Text style={{ fontFamily: Fonts.body, fontSize: ob.s(12.5), lineHeight: ob.s(17), color: t.inkMuted, textAlign: INPUT_ALIGN }}>
          {locked ? s.chatMemoryLockedHint : s.chatMemoryHint}
        </Text>
      </View>
      {locked ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`${s.chatMemory}. ${tr.write.getPlus}`} hitSlop={10} onPress={() => toggle(true)}>
          <SymbolView name="lock.fill" size={ob.s(16)} tintColor={t.inkSoft} />
        </Pressable>
      ) : (
        <Switch value={on} onValueChange={toggle} trackColor={{ true: t.violetDeep }} accessibilityLabel={s.chatMemory} />
      )}
    </View>
  );
}

const REMEMBERED_SHOWN_KEY = 'flittry.chatRememberedShown';

/**
 * "Tap one to copy it", and Chat Memory's 🧠 sign when the replies followed a remembered
 * conversation (tap or hold it to forget that chat). The very first time, the sign says it in full
 * ("Flittry remembered this chat") and glows, and a gray line teaches the habit that makes it work:
 * keep pasting each new message. After that, one word.
 */
function RepliesHeader({ remembered, onForget }: { remembered: boolean; onForget?: () => void }) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const s = tr.write;
  const [first] = useState(() => !Settings.get(REMEMBERED_SHOWN_KEY));
  useEffect(() => {
    if (first && remembered) Settings.set({ [REMEMBERED_SHOWN_KEY]: 1 });
  }, [first, remembered]);
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: ob.s(8) }}>
        <Label text={s.tapToCopy} />
        {remembered && onForget && (
          <Animated.View entering={FadeIn.duration(240)}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={s.rememberedA11y}
              hitSlop={8}
              onPress={onForget}
              onLongPress={onForget}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: ob.s(5),
                paddingVertical: ob.s(4),
                paddingHorizontal: ob.s(10),
                borderRadius: 999,
                backgroundColor: `${t.accent}1A`,
                borderWidth: 1,
                borderColor: `${t.accent}${first ? '80' : '33'}`,
                boxShadow: first ? `0 0 14px ${t.accent}55` : undefined,
                opacity: pressed ? 0.6 : 1,
              })}>
              <SymbolView name="brain.head.profile" size={ob.s(13)} tintColor={t.accent} weight="semibold" />
              <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(12), color: t.accent }}>{first ? s.rememberedFirst : s.remembered}</Text>
            </Pressable>
          </Animated.View>
        )}
      </View>
      {remembered && first && (
        <Animated.View entering={FadeIn.delay(300).duration(240)}>
          <Text style={{ marginBottom: ob.s(8), fontFamily: Fonts.body, fontSize: ob.s(13), lineHeight: ob.s(18), color: t.inkMuted, textAlign: INPUT_ALIGN }}>{s.rememberedTip}</Text>
        </Animated.View>
      )}
    </View>
  );
}

/** A placeholder card that pulses while Flittry writes. */
function Shimmer() {
  const t = useTheme();
  const ob = useOB();
  const card = useCard();
  const opacity = useSharedValue(1);
  useEffect(() => {
    opacity.value = withRepeat(withTiming(0.4, { duration: 600 }), -1, true);
  }, [opacity]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <View style={{ ...card, borderRadius: ob.s(18), paddingHorizontal: ob.s(16), height: ob.s(48), justifyContent: 'center' }}>
      <Animated.View style={[{ height: ob.s(11), width: '58%', borderRadius: 6, backgroundColor: `${t.ink}1A` }, style]} />
    </View>
  );
}

/** A small rounded choice (a language, a spice level). `fit`: as wide as its label (in a scrolling row). */
function Pill({ label, selected, onPress, fit }: { label: string; selected: boolean; onPress: () => void; fit?: boolean }) {
  const t = useTheme();
  const ob = useOB();
  const card = useCard();
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ selected }} onPress={onPress} style={({ pressed }) => ({ flex: fit ? undefined : 1, transform: [{ scale: pressed ? 0.96 : 1 }] })}>
      <View
        style={{
          ...card,
          height: ob.s(38),
          borderRadius: 999,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: ob.s(fit ? 16 : 8),
          borderWidth: selected ? 2 : 1,
          borderColor: selected ? t.accent : t.divider,
          backgroundColor: selected ? `${t.accent}14` : t.surfaceRaised,
        }}>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(14), color: selected ? t.accent : t.ink }}>
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

/** The footer's main button when there's nothing yet: wide, Flittry's violet. */
function WideButton({ icon, label, onPress }: { icon: SFSymbol; label: string; onPress: () => void }) {
  const t = useTheme();
  const ob = useOB();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => ({ transform: [{ translateY: pressed ? 2 : 0 }] })}>
      <View
        style={{
          height: ob.s(50),
          borderRadius: 999,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: ob.s(8),
          backgroundImage: t.primaryGradient,
          borderWidth: 1,
          borderColor: t.primaryBorder,
          boxShadow: t.primaryShadow,
        }}>
        <SymbolView name={icon} size={ob.s(16)} weight="bold" tintColor={t.onPrimary} />
        <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(17), color: t.onPrimary }}>{label}</Text>
      </View>
    </Pressable>
  );
}

/** An action in the footer (New replies, Try again, Use it…). `primary`: Flittry's violet. `grow`: shares the row. */
function SmallButton({ icon, label, hint, onPress, primary, grow }: { icon: SFSymbol; label: string; hint?: string; onPress: () => void; primary?: boolean; grow?: boolean }) {
  const t = useTheme();
  const ob = useOB();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => ({ flex: grow ? 1 : undefined, opacity: pressed ? 0.75 : 1 })}>
      <View
        style={{
          height: ob.s(44),
          borderRadius: 999,
          paddingHorizontal: ob.s(14),
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: ob.s(6),
          backgroundImage: primary ? t.primaryGradient : undefined,
          backgroundColor: primary ? undefined : `${t.accent}14`,
          borderWidth: 1,
          borderColor: primary ? t.primaryBorder : 'transparent',
        }}>
        <SymbolView name={icon} size={ob.s(14)} weight="bold" tintColor={primary ? t.onPrimary : t.accent} />
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ flexShrink: 1, fontFamily: Fonts.bodyBold, fontSize: ob.s(15), color: primary ? t.onPrimary : t.accent }}>
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

/** The ✕ in the sheet's top bar. */
function IconButton({ icon, label, onPress }: { icon: SFSymbol; label: string; onPress: () => void }) {
  const t = useTheme();
  const ob = useOB();
  const size = ob.s(34);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={10}>
      <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: `${t.ink}10` }}>
        <SymbolView name={icon} size={ob.s(13)} weight="bold" tintColor={t.ink} />
      </View>
    </Pressable>
  );
}
