import * as Haptics from 'expo-haptics';
import { Pressable, Text, View } from 'react-native';

import { Mascot } from '@/components/onboarding/Mascot';
import { CheckBadge } from '@/components/onboarding/Surfaces';
import { useOB } from '@/components/onboarding/tokens';
import { useT } from '@/i18n';
import { setAppearanceMode, useAppearanceMode, type AppearanceMode } from '@/lib/appearance';
import { Fonts, THEMES, useTheme, type MoodId, type Theme } from '@/theme';

const MODES: AppearanceMode[] = ['light', 'dark', 'device'];
const ASPECT = 1.38;

/** The three looks, each shown as a small version of the app. */
export function AppearancePicker({ mood }: { mood: MoodId }) {
  const ob = useOB();
  const tr = useT();
  const current = useAppearanceMode();
  const gap = ob.space.md;
  const width = Math.floor((ob.content - gap * 2) / 3);

  return (
    <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap }}>
      {MODES.map((mode) => (
        <Tile
          key={mode}
          mode={mode}
          mood={mood}
          width={width}
          label={tr.settings.appearanceModes[mode]}
          selected={mode === current}
        />
      ))}
    </View>
  );
}

function Tile({ mode, mood, width, label, selected }: { mode: AppearanceMode; mood: MoodId; width: number; label: string; selected: boolean }) {
  const t = useTheme();
  const ob = useOB();
  const border = 2.5;
  const inner = width - border * 2;
  const height = inner * ASPECT;
  const radius = ob.s(16);

  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={() => {
        if (selected) return;
        Haptics.selectionAsync().catch(() => {});
        setAppearanceMode(mode);
      }}
      style={({ pressed }) => ({ width, alignItems: 'center', transform: [{ scale: pressed ? 0.97 : 1 }] })}>
      <View style={{ borderRadius: radius + border, borderWidth: border, borderColor: selected ? t.accent : 'transparent' }}>
        <View style={{ width: inner, height, borderRadius: radius, overflow: 'hidden', borderWidth: 1, borderColor: t.rowBorder }}>
          <MiniApp theme={THEMES[mode === 'dark' ? 'dark' : 'light']} mood={mood} width={inner} height={height} />
          {mode === 'device' && (
            // The dark half: the same screen, cut off down the middle.
            <View style={{ position: 'absolute', top: 0, bottom: 0, right: 0, width: inner / 2, overflow: 'hidden' }}>
              <View style={{ position: 'absolute', top: 0, right: 0 }}>
                <MiniApp theme={THEMES.dark} mood={mood} width={inner} height={height} />
              </View>
            </View>
          )}
        </View>
        {selected && (
          <View style={{ position: 'absolute', top: ob.s(5), right: ob.s(5) }}>
            <CheckBadge size={ob.s(20)} />
          </View>
        )}
      </View>
      <Text numberOfLines={1} adjustsFontSizeToFit style={{ marginTop: ob.space.xs, fontFamily: selected ? Fonts.bodyBold : Fonts.bodySemi, fontSize: ob.caption.size + 1, color: selected ? t.accent : t.inkMuted }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** A tiny drawing of the app in one theme: mascot, title, two rows and the main button. */
function MiniApp({ theme, mood, width, height }: { theme: Theme; mood: MoodId; width: number; height: number }) {
  const u = width / 100;
  const bar = (w: number, color: string, h = 5) => <View style={{ width: w * u, height: h * u, borderRadius: 999, backgroundColor: color }} />;
  const row = (w: number) => (
    <View style={{ width: 80 * u, height: 16 * u, paddingHorizontal: 6 * u, flexDirection: 'row', alignItems: 'center', gap: 5 * u, borderRadius: 6 * u, backgroundColor: theme.row, borderWidth: 0.5, borderColor: theme.rowBorder }}>
      <View style={{ width: 6 * u, height: 6 * u, borderRadius: 999, backgroundColor: theme.accent }} />
      {bar(w, theme.inkMuted, 3.5)}
    </View>
  );

  return (
    <View style={{ width, height, alignItems: 'center', justifyContent: 'space-evenly', backgroundColor: theme.surfacePage }}>
      <Mascot mood={mood} set="hero" size={32 * u} glow={false} />
      {bar(46, theme.ink)}
      <View style={{ gap: 4 * u }}>
        {row(42)}
        {row(30)}
      </View>
      <View style={{ width: 62 * u, height: 12 * u, borderRadius: 999, backgroundImage: theme.primaryGradient }} />
    </View>
  );
}
