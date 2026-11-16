import { getLocales } from 'expo-localization';
import { SymbolView } from 'expo-symbols';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { getAnswers, saveAnswers } from '@/components/onboarding/answers';
import { LANGUAGES, MAX_LANGUAGES, type Language } from '@/components/onboarding/languages';
import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { goNext } from '@/components/onboarding/steps';
import { useOB } from '@/components/onboarding/tokens';
import { Title } from '@/components/onboarding/Typography';
import { INPUT_ALIGN, useLanguage, useT } from '@/i18n';
import { Fonts, tracking, useTheme } from '@/theme';
import { Text, TextInput } from '@/components/AppText';

const byCode = (code: string) => LANGUAGES.find((l) => l.code === code)!;

/** The offered language for one of the device's languages, if there is one. */
function matchDeviceLanguage({ languageTag, languageCode, languageScriptCode }: ReturnType<typeof getLocales>[number]) {
  if (languageScriptCode === 'Hant') return undefined; // only Simplified Chinese is offered
  return LANGUAGES.find((l) => l.code === languageTag || l.code === languageCode) ?? LANGUAGES.find((l) => l.code.startsWith(`${languageCode}-`));
}

/** The app language first, then the languages set on the device. */
function suggestedLanguages(appLanguage: string) {
  const device = getLocales().flatMap((locale) => matchDeviceLanguage(locale)?.code ?? []);
  return [...new Set([appLanguage, ...device])];
}

/** Screen 2 — Writing languages. The first pick is the main (app) language. */
export default function Languages() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const language = useLanguage();
  const [picked, setPicked] = useState<string[]>(() => {
    const saved = getAnswers().languages;
    return saved.length ? saved : suggestedLanguages(language).slice(0, MAX_LANGUAGES);
  });
  const [query, setQuery] = useState('');
  const [limitHit, setLimitHit] = useState(false);
  // Skipped with nothing picked: the writing language is the app language.
  useEffect(() => saveAnswers({ languages: picked.length ? picked : [language] }), [picked, language]);
  const next = () => goNext('/onboarding/languages');

  const full = picked.length >= MAX_LANGUAGES;

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      // The device's languages come first.
      const first = suggestedLanguages(language).map(byCode);
      return [...first, ...LANGUAGES.filter((l) => !first.includes(l))];
    }
    return LANGUAGES.filter((l) => [l.native, l.english, tr.languageNames[l.code]].some((name) => name.toLowerCase().includes(q)));
  }, [query, tr, language]);

  const toggle = (code: string) => {
    if (full && !picked.includes(code)) {
      setLimitHit(true);
      return;
    }
    setLimitHit(false);
    setPicked((p) => (p.includes(code) ? p.filter((c) => c !== code) : [...p, code]));
  };

  // Skipped: the writing language is the app language.
  const skip = () => {
    saveAnswers({ languages: [language] });
    goNext('/onboarding/languages');
  };

  return (
    <OnboardingPage scroll={false} onSkip={skip} primary={{ label: picked.length ? tr.common.continue : tr.languages.pickLanguage, locked: picked.length === 0, onPress: next }}>
      <Title>{tr.languages.title}</Title>

      {/* Search */}
      <View
        style={{
          marginTop: ob.space.lg,
          height: ob.row.compact,
          borderRadius: ob.row.radius,
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: ob.row.padding,
          gap: ob.space.md,
          backgroundColor: t.row,
          borderWidth: 1.2,
          borderColor: t.rowBorder,
          boxShadow: t.rowShadow,
        }}>
        <SymbolView name="magnifyingglass" size={ob.s(17)} tintColor={t.inkSoft} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={tr.languages.search}
          placeholderTextColor={t.inkMuted}
          autoCorrect={false}
          clearButtonMode="while-editing"
          returnKeyType="search"
          style={{ flex: 1, height: '100%', fontFamily: Fonts.body, fontSize: ob.row.label - 1, color: t.ink, textAlign: INPUT_ALIGN, letterSpacing: 0 }}
        />
      </View>

      {/* Picked */}
      {picked.length > 0 && (
        <View style={{ marginTop: ob.space.md, flexDirection: 'row', flexWrap: 'wrap', gap: ob.space.sm }}>
          {picked.map((code, i) => (
            <PickedChip key={code} language={byCode(code)} main={i === 0} onRemove={() => toggle(code)} />
          ))}
        </View>
      )}
      <Text style={{ marginTop: ob.space.sm, fontFamily: Fonts.body, fontSize: ob.caption.size, lineHeight: ob.caption.line, color: limitHit ? t.accent : t.inkMuted }}>
        {limitHit ? tr.settings.languageLimit(MAX_LANGUAGES) : tr.languages.pickUpTo(MAX_LANGUAGES)}
      </Text>

      {/* List */}
      <ScrollView
        style={{ flex: 1, marginTop: ob.space.md, marginHorizontal: -ob.gutter }}
        contentContainerStyle={{ paddingHorizontal: ob.gutter, paddingTop: ob.space.xs, paddingBottom: ob.space.lg, gap: ob.space.sm }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}>
        {list.map((l) => (
          <LanguageRow
            key={l.code}
            language={l}
            selected={picked.includes(l.code)}
            main={picked[0] === l.code}
            dimmed={full && !picked.includes(l.code)}
            onPress={() => toggle(l.code)}
          />
        ))}
        {list.length === 0 && (
          <Text style={{ marginTop: ob.space.lg, fontFamily: Fonts.body, fontSize: ob.subtitle.size, color: t.inkMuted, textAlign: 'center' }}>
            {tr.languages.noMatch(query.trim())}
          </Text>
        )}
      </ScrollView>
    </OnboardingPage>
  );
}

function PickedChip({ language, main, onRemove }: { language: Language; main: boolean; onRemove: () => void }) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const name = tr.languageNames[language.code];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={tr.languages.remove(name)}
      onPress={onRemove}
      style={{
        height: ob.s(34),
        paddingLeft: main ? ob.s(5) : ob.s(14),
        paddingRight: ob.s(12),
        borderRadius: 999,
        flexDirection: 'row',
        alignItems: 'center',
        gap: ob.s(7),
        backgroundImage: t.primaryGradient,
        boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.3), 0 2px 0 #4A2BCB, 0 6px 12px rgba(91,57,227,0.25)',
      }}>
      {main && (
        <View style={{ paddingHorizontal: ob.s(7), height: ob.s(22), borderRadius: 999, backgroundColor: '#FFFFFF', justifyContent: 'center' }}>
          <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(10), letterSpacing: tracking(0.6), color: t.violetDeep }}>{tr.languages.main}</Text>
        </View>
      )}
      <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(15), color: '#FFFFFF' }}>{name}</Text>
      <SymbolView name="xmark" size={ob.s(10)} weight="bold" tintColor="rgba(255,255,255,0.85)" />
    </Pressable>
  );
}

type RowProps = { language: Language; selected: boolean; main: boolean; dimmed: boolean; onPress: () => void };

function LanguageRow({ language, selected, main, dimmed, onPress }: RowProps) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const name = tr.languageNames[language.code];
  const box = ob.s(24);
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={`${language.native}, ${name}`}
      onPress={onPress}
      style={{
        minHeight: ob.s(62),
        paddingHorizontal: ob.row.padding,
        paddingVertical: ob.s(9),
        borderRadius: ob.row.radius,
        flexDirection: 'row',
        alignItems: 'center',
        gap: ob.space.md,
        opacity: dimmed ? 0.45 : 1,
        backgroundColor: selected ? (t.scheme === 'dark' ? 'rgba(122,77,240,0.18)' : 'rgba(255,255,255,0.85)') : t.row,
        borderWidth: selected ? 1.8 : 1.2,
        borderColor: selected ? t.rowSelectedBorder : t.rowBorder,
        boxShadow: selected ? '0 6px 18px rgba(122,77,240,0.22)' : t.rowShadow,
      }}>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.row.label, color: t.ink }}>{language.native}</Text>
        <Text style={{ marginTop: 1, fontFamily: Fonts.bodySemi, fontSize: ob.caption.size, color: t.inkMuted }}>
          {name}
          {main ? ` · ${tr.languages.mainLanguage}` : ''}
        </Text>
      </View>
      <View
        style={{
          width: box,
          height: box,
          borderRadius: ob.s(7),
          alignItems: 'center',
          justifyContent: 'center',
          borderWidth: selected ? 0 : 1.6,
          borderColor: t.radio,
          backgroundImage: selected ? t.primaryGradient : undefined,
        }}>
        {selected && <SymbolView name="checkmark" size={ob.s(12)} weight="heavy" tintColor="#FFFFFF" />}
      </View>
    </Pressable>
  );
}
