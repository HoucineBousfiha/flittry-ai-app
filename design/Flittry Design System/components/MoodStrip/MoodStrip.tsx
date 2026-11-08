import { Image, Pressable, StyleSheet, View, useColorScheme } from 'react-native';
import { Colors, Moods, MoodId, Radius, Shadows, Spacing } from '../../tokens/theme';

type Props = {
  selected: MoodId;
  onSelect: (mood: MoodId) => void;
};

/**
 * The row of five moods above the keys. Order is fixed: Sweet, Playful, Sassy, Chill, Confident (Sassy, the default, in the center).
 * Selection is shown by size and lift, never by color alone.
 */
export function MoodStrip({ selected, onSelect }: Props) {
  const c = Colors[useColorScheme() ?? 'light'];

  return (
    <View
      accessibilityRole="radiogroup"
      style={[styles.bar, { backgroundColor: c.surfaceRaised }, Shadows.keyRest]}>
      {Moods.map((m) => {
        const on = m.id === selected;
        return (
          <Pressable
            key={m.id}
            accessibilityRole="radio"
            accessibilityLabel={m.label}
            accessibilityState={{ selected: on }}
            onPress={() => onSelect(m.id)}
            style={
              on && {
                transform: [{ translateY: -8 }],
                shadowColor: m.color,
                shadowOffset: { width: 0, height: 8 },
                shadowOpacity: 0.55,
                shadowRadius: 6,
              }
            }>
            <Image source={m.image} style={on ? styles.on : styles.off} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'flex-end',
    gap: Spacing.s4,
    padding: Spacing.s4,
    borderRadius: Radius.pill,
    alignSelf: 'center',
    maxWidth: 440,
  },
  off: { width: 44, height: 44 },
  on: { width: 72, height: 72 },
});
