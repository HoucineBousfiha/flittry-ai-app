import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { PrimaryButton, SecondaryButton, TextLink } from '@/components/onboarding/Buttons';
import { useOB } from '@/components/onboarding/tokens';
import { useLanguage, useT } from '@/i18n';
import { hasAiConsent, setAiConsent, useAiConsent } from '@/lib/aiConsent';
import { isAiConsentValid } from '@/lib/aiDisclosure';
import { openWebPage } from '@/lib/links';
import { Fonts, useTheme } from '@/theme';
import { Text } from '@/components/AppText';

type Point = { icon: SFSymbol; title: string; body: string };

/**
 * What Apple asks us to tell before any personal data goes to a third-party AI service
 * (guidelines 5.1.1(i), 5.1.2(i)): what is sent, who receives it, what is never sent, and how it's
 * protected. Used by the onboarding screen, the sheet before an AI action, and Settings.
 * The wording lives in `aiConsent` (i18n) and follows `src/lib/aiDisclosure.ts`.
 */
export function AiDisclosure({ compact }: { compact?: boolean }) {
  const t = useTheme();
  const ob = useOB();
  const s = useT().aiConsent;
  const points: Point[] = [
    { icon: 'paperplane.fill', title: s.sentTitle, body: s.sent },
    { icon: 'building.2.fill', title: s.whoTitle, body: s.who },
    { icon: 'eye.slash.fill', title: s.neverTitle, body: s.never },
    { icon: 'lock.shield.fill', title: s.protectTitle, body: s.protect },
  ];
  const tile = ob.s(compact ? 32 : 36);
  return (
    <View
      style={{
        borderRadius: ob.s(24),
        borderCurve: 'continuous',
        paddingVertical: ob.s(compact ? 10 : 14),
        paddingHorizontal: ob.s(14),
        gap: ob.s(compact ? 10 : 14),
        backgroundColor: t.row,
        borderWidth: 1.5,
        borderColor: t.glassBorder,
        boxShadow: t.rowShadow,
      }}>
      {points.map((p) => (
        <View key={p.title} accessible style={{ flexDirection: 'row', alignItems: 'flex-start', gap: ob.s(12) }}>
          <View style={{ width: tile, height: tile, borderRadius: tile / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: `${t.accent}1F` }}>
            <SymbolView name={p.icon} size={ob.s(compact ? 15 : 17)} tintColor={t.accent} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(compact ? 14 : 15), color: t.ink }}>{p.title}</Text>
            <Text style={{ marginTop: ob.s(2), fontFamily: Fonts.body, fontSize: ob.s(compact ? 12.5 : 13.5), lineHeight: ob.s(compact ? 17 : 19), color: t.inkMuted }}>{p.body}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

/** "Privacy policy", opening the policy's AI section on the website. */
export function AiPrivacyLink() {
  const ob = useOB();
  const s = useT().aiConsent;
  return <TextLink label={s.privacyPolicy} underline size={ob.s(14)} onPress={() => openWebPage('privacy', 'ai')} />;
}

/**
 * Asks before an AI action, while the user hasn't agreed: what's sent, to OpenAI, and their
 * choice. "I agree" saves it and runs `onAgree`; "Not now" or a swipe down sends nothing.
 */
export function AiConsentSheet({ visible, onClose, onAgree }: { visible: boolean; onClose: () => void; onAgree?: () => void }) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const s = tr.aiConsent;
  const [agreed, setAgreed] = useState(false);
  return (
    <BottomSheet
      visible={visible}
      onClose={() => {
        onClose();
        // Run the action once the sheet is gone (it may open another screen or sheet).
        if (agreed) onAgree?.();
        setAgreed(false);
      }}
      closeLabel={tr.common.close}>
      {(dismiss) => (
        <View>
          <Text style={{ fontFamily: Fonts.displayBold, fontSize: ob.s(23), color: t.ink, textAlign: 'center' }}>{s.sheetTitle}</Text>
          <Text style={{ marginTop: ob.space.xs, marginBottom: ob.space.md, fontFamily: Fonts.body, fontSize: ob.s(14.5), lineHeight: ob.s(20), color: t.inkMuted, textAlign: 'center' }}>
            {s.sheetSubtitle}
          </Text>
          <AiDisclosure compact />
          <Text style={{ marginTop: ob.space.sm, fontFamily: Fonts.body, fontSize: ob.caption.size, color: t.inkMuted, textAlign: 'center' }}>{s.choice}</Text>
          <AiPrivacyLink />
          <PrimaryButton
            label={s.agree}
            style={{ marginTop: ob.space.xs }}
            onPress={() => {
              setAiConsent(true);
              setAgreed(true);
              dismiss();
            }}
          />
          <TextLink
            label={s.notNow}
            onPress={() => {
              // Saved, so the app knows they were asked; the next AI action asks again.
              setAiConsent(false);
              dismiss();
            }}
          />
        </View>
      )}
    </BottomSheet>
  );
}

/**
 * Wraps every AI action in the app: `requireAiConsent(run)` runs it at once with consent, else
 * asks first (`sheet` must be rendered by the screen). The backend checks the consent again.
 */
export function useAiConsentGate(): { requireAiConsent: (run: () => void) => void; sheet: ReactNode } {
  const [pending, setPending] = useState<(() => void) | null>(null);
  const requireAiConsent = (run: () => void) => {
    if (hasAiConsent()) run();
    else setPending(() => run);
  };
  const sheet = <AiConsentSheet visible={pending !== null} onClose={() => setPending(null)} onAgree={pending ?? undefined} />;
  return { requireAiConsent, sheet };
}

/** Settings → Privacy & data → AI replies: "Allowed" or "Off". */
export function useAiConsentLabel() {
  const s = useT().aiConsent;
  return isAiConsentValid(useAiConsent()) ? s.allowed : s.notAllowed;
}

/**
 * Settings → Privacy & data → AI replies: the same disclosure, the current choice (and since when),
 * and the switch: allow, or stop sending to OpenAI (withdrawing is as easy as agreeing).
 */
export function AiConsentSettingsSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const language = useLanguage();
  const s = tr.aiConsent;
  const record = useAiConsent();
  const on = isAiConsentValid(record);
  const since = on && record ? new Date(record.at).toLocaleDateString(language, { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  return (
    <BottomSheet visible={visible} onClose={onClose} closeLabel={tr.common.close}>
      {() => (
        <View>
          <Text style={{ fontFamily: Fonts.displayBold, fontSize: ob.s(23), color: t.ink, textAlign: 'center' }}>{s.settingsRow}</Text>
          <Text style={{ marginTop: ob.space.xs, marginBottom: ob.space.md, fontFamily: Fonts.body, fontSize: ob.s(14.5), lineHeight: ob.s(20), color: t.inkMuted, textAlign: 'center' }}>
            {s.settingsSubtitle}
          </Text>
          <AiDisclosure compact />
          <Text
            accessibilityLiveRegion="polite"
            style={{ marginTop: ob.space.sm, fontFamily: Fonts.bodySemi, fontSize: ob.caption.size, color: on ? t.accent : t.inkMuted, textAlign: 'center' }}>
            {on ? s.allowedSince(since) : s.offNote}
          </Text>
          <AiPrivacyLink />
          {on ? (
            <SecondaryButton label={s.turnOff} style={{ marginTop: ob.space.xs }} onPress={() => setAiConsent(false)} />
          ) : (
            <PrimaryButton label={s.turnOn} style={{ marginTop: ob.space.xs }} onPress={() => setAiConsent(true)} />
          )}
        </View>
      )}
    </BottomSheet>
  );
}
