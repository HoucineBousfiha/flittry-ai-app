import * as Haptics from 'expo-haptics';
import * as Sharing from 'expo-sharing';
import { SymbolView } from 'expo-symbols';
import { useRef, useState, type ComponentRef } from 'react';
import { Modal, Pressable, Text, View, useWindowDimensions } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';

import { Fonts, useTheme } from '@/theme';

import { PrimaryButton } from './Buttons';
import { CARD_STYLES, PersonaCard, type CardData, type CardStyle } from './PersonaCard';
import { useOB } from './tokens';
import { Subtitle, Title } from './Typography';

const STYLE_NAMES: Record<CardStyle, string> = { soft: 'Soft', cosmic: 'Cosmic', sticker: 'Sticker', bubbles: 'Bubbles' };

/**
 * Share picker: the user's card in its four styles; they pick one and it is shared as an image.
 * The picked card is also drawn full size behind the sheet (hidden by it): that copy is the one
 * captured, so the shared image is sharp.
 */
export function ShareCardSheet({ data, visible, onClose }: { data: CardData; visible: boolean; onClose: () => void }) {
  const t = useTheme();
  const ob = useOB();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const [picked, setPicked] = useState<CardStyle>('soft');
  const [sharing, setSharing] = useState(false);
  const shot = useRef<ComponentRef<typeof View>>(null);

  // Fit the 2×2 grid in both directions: around each card there is a selection ring (padding +
  // border) and a label; above the grid the close button, title and subtitle; below it the button.
  const { height: screenH } = useWindowDimensions();
  const gap = ob.s(12);
  const ring = ob.s(6) * 2 + 5;
  const label = ob.s(22);
  const chrome = insets.top + insets.bottom + ob.space.sm * 2 + ob.s(36) + ob.title.line + ob.space.xs + ob.subtitle.line + ob.button.height + ob.space.lg * 2;
  const byWidth = (ob.content - gap) / 2 - ring;
  const byHeight = ((screenH - chrome - gap) / 2 - ring - label) / 1.52;
  const cardW = Math.floor(Math.min(byWidth, byHeight));

  const pick = (s: CardStyle) => {
    setPicked(s);
    Haptics.selectionAsync().catch(() => {});
  };

  const share = async () => {
    if (!shot.current || sharing) return;
    setSharing(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    try {
      const uri = await captureRef(shot as Parameters<typeof captureRef>[0], { format: 'png', quality: 1, result: 'tmpfile' });
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png' });
    } catch {
      // Share sheet closed or capture failed: nothing to do.
    } finally {
      setSharing(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <View style={{ flex: 1 }}>
        {/* Full-size copy of the picked card, for the image (covered by the sheet) */}
        <View ref={shot} collapsable={false} style={{ position: 'absolute', left: 0, top: 0, padding: ob.s(24) }}>
          <PersonaCard data={data} width={ob.s(330)} variant={picked} />
        </View>

        <View style={{ flex: 1, backgroundColor: t.surfacePage, paddingTop: insets.top + ob.space.sm, paddingBottom: insets.bottom + ob.space.sm, paddingHorizontal: ob.gutter }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={12} onPress={onClose} style={{ alignSelf: 'flex-end', width: ob.s(36), height: ob.s(36), borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: t.row }}>
            <SymbolView name="xmark" size={ob.s(15)} tintColor={t.ink} weight="bold" />
          </Pressable>

          <Title>Pick your card</Title>
          <Subtitle style={{ marginTop: ob.space.xs }}>Four looks, one you. Share your favorite.</Subtitle>

          <View style={{ flex: 1, justifyContent: 'center' }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: gap, rowGap: gap }}>
              {CARD_STYLES.map((s, i) => {
                const on = s === picked;
                return (
                  <Animated.View key={s} entering={reduceMotion ? undefined : FadeInDown.delay(80 * i).duration(300)}>
                    <Pressable
                      accessibilityRole="radio"
                      accessibilityLabel={`${STYLE_NAMES[s]} card`}
                      accessibilityState={{ selected: on }}
                      onPress={() => pick(s)}
                      style={({ pressed }) => ({ alignItems: 'center', transform: [{ scale: pressed ? 0.97 : 1 }] })}>
                      <View style={{ padding: ob.s(6), borderRadius: ob.s(26), borderWidth: 2.5, borderColor: on ? t.accent : 'transparent' }}>
                        <PersonaCard data={data} width={cardW} variant={s} shadow={false} />
                      </View>
                      {on && (
                        <View style={{ position: 'absolute', top: -ob.s(4), right: -ob.s(4), borderRadius: 999, backgroundColor: t.surfacePage }}>
                          <SymbolView name="checkmark.circle.fill" size={ob.s(26)} tintColor={t.accent} />
                        </View>
                      )}
                      <Text style={{ marginTop: ob.s(4), fontFamily: Fonts.bodyBold, fontSize: ob.caption.size, color: on ? t.accent : t.inkMuted }}>{STYLE_NAMES[s]}</Text>
                    </Pressable>
                  </Animated.View>
                );
              })}
            </View>
          </View>

          <PrimaryButton label={sharing ? '…' : 'Share this card'} onPress={share} />
        </View>
      </View>
    </Modal>
  );
}
