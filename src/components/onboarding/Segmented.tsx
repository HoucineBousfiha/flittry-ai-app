import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { DIR } from '@/i18n';
import { Fonts, useTheme } from '@/theme';

import { useOB } from './tokens';
import { Text } from '@/components/AppText';

type Props = { options: readonly string[]; value: number; onChange: (index: number) => void; disabled?: boolean };

/** A row of options with a violet pill that slides to the picked one. */
export function Segmented({ options, value, onChange, disabled }: Props) {
  const t = useTheme();
  const ob = useOB();
  const reduceMotion = useReducedMotion();
  const [width, setWidth] = useState(0);
  const x = useSharedValue(value);
  const pad = ob.s(4);
  const h = ob.s(50);
  const slot = (width - pad * 2) / options.length;

  useEffect(() => {
    x.value = reduceMotion ? value : withTiming(value, { duration: 220, easing: Easing.out(Easing.cubic) });
  }, [value, x, reduceMotion]);
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: slot * x.value * DIR }] }));

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityState={{ disabled: !!disabled }}
      pointerEvents={disabled ? 'none' : 'auto'}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{
        height: h,
        borderRadius: 999,
        padding: pad,
        flexDirection: 'row',
        opacity: disabled ? 0.45 : 1,
        backgroundColor: t.row,
        borderWidth: 1.2,
        borderColor: t.rowBorder,
        boxShadow: t.rowShadow,
      }}>
      {width > 0 && (
        <Animated.View
          style={[
            {
              position: 'absolute',
              left: pad,
              top: pad,
              width: slot,
              height: h - pad * 2 - 2.4,
              borderRadius: 999,
              backgroundImage: t.primaryGradient,
              boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.3), 0 4px 12px rgba(91,57,227,0.3)',
            },
            pill,
          ]}
        />
      )}
      {options.map((label, i) => {
        const on = value === i;
        return (
          <Pressable
            key={label}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            accessibilityLabel={label}
            onPress={() => onChange(i)}
            style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <Text numberOfLines={1} adjustsFontSizeToFit style={{ paddingHorizontal: ob.s(6), fontFamily: Fonts.bodyBold, fontSize: ob.row.label, color: on ? t.onPrimary : t.ink }}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
