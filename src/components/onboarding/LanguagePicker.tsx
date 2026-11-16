import * as Haptics from 'expo-haptics';
import { SymbolView } from 'expo-symbols';
import { useRef, useState, type ComponentRef } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { APP_LANGUAGES, needsRestart, setLanguage, useLanguage, useT, type AppLanguage } from '@/i18n';
import { Fonts, useTheme } from '@/theme';

import { CheckBadge } from './Surfaces';
import { useOB } from './tokens';
import { Text } from '@/components/AppText';

/** Lets the closing menu finish fading before a restart. */
const RESTART_DELAY_MS = 300;

/** The language pill on screen 1, with its menu of app languages. */
export function LanguagePicker() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const current = useLanguage();
  const pill = useRef<ComponentRef<typeof View>>(null);
  /** Where the menu starts on the screen; null while it's closed. */
  const [menuTop, setMenuTop] = useState<number | null>(null);
  const currentName = APP_LANGUAGES.find((l) => l.code === current)?.native;

  const open = () => pill.current?.measureInWindow((_x, y, _w, h) => setMenuTop(y + h + ob.space.sm));
  const close = () => setMenuTop(null);

  const choose = (code: AppLanguage) => {
    close();
    if (code === current) return;
    Haptics.selectionAsync().catch(() => {});
    setTimeout(() => setLanguage(code), needsRestart(code) ? RESTART_DELAY_MS : 0);
  };

  return (
    <>
      <Pressable
        ref={pill}
        accessibilityRole="button"
        accessibilityLabel={tr.getStarted.languageA11y(currentName ?? '')}
        accessibilityHint={tr.getStarted.chooseLanguage}
        onPress={open}
        style={{
          alignSelf: 'center',
          height: ob.s(40),
          paddingHorizontal: ob.s(18),
          borderRadius: 999,
          flexDirection: 'row',
          alignItems: 'center',
          gap: ob.space.sm,
          backgroundColor: t.glass,
          borderWidth: 1.5,
          borderColor: t.glassBorder,
          boxShadow: t.rowShadow,
        }}>
        <SymbolView name="globe" size={ob.s(18)} tintColor={t.ink} />
        <Text style={{ fontFamily: Fonts.bodySemi, fontSize: ob.subtitle.size, color: t.ink }}>{currentName}</Text>
        <SymbolView name="chevron.down" size={ob.s(11)} tintColor={t.ink} weight="semibold" />
      </Pressable>

      <Modal visible={menuTop !== null} transparent animationType="fade" onRequestClose={close}>
        <Pressable accessibilityRole="button" accessibilityLabel={tr.common.close} onPress={close} style={StyleSheet.absoluteFill} />
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel={tr.getStarted.chooseLanguage}
          style={{
            position: 'absolute',
            top: menuTop ?? 0,
            alignSelf: 'center',
            width: ob.s(230),
            paddingVertical: ob.s(4),
            paddingHorizontal: ob.s(16),
            borderRadius: ob.s(20),
            backgroundColor: t.surfaceRaised,
            borderWidth: 1.5,
            borderColor: t.glassBorder,
            boxShadow: t.glassShadow,
          }}>
          {APP_LANGUAGES.map((language, i) => {
            const selected = language.code === current;
            return (
              <Pressable
                key={language.code}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={language.native}
                onPress={() => choose(language.code)}
                style={({ pressed }) => ({
                  height: ob.s(52),
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  opacity: pressed ? 0.6 : 1,
                  borderTopWidth: i ? 1 : 0,
                  borderTopColor: t.divider,
                })}>
                <Text style={{ fontFamily: selected ? Fonts.bodyBold : Fonts.bodySemi, fontSize: ob.row.label, color: t.ink }}>{language.native}</Text>
                {selected && <CheckBadge size={ob.s(22)} />}
              </Pressable>
            );
          })}
        </View>
      </Modal>
    </>
  );
}
