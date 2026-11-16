import { Image } from 'expo-image';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { memo } from 'react';
import { View, type ImageStyle } from 'react-native';

import type { Strings } from '@/i18n/en';
import { useT } from '@/i18n';
import { emojiUri, ik, markUri, mascotUri, peekMascotUri } from '@/lib/imagekit';
import { Fonts, ONBOARDING_MOODS, tracking, type MoodId } from '@/theme';

import { personaFor, type Answers } from './recap';
import { Text } from '@/components/AppText';

/**
 * The user's Flittry card (persona screen): a collectible made from their answers, in four styles
 * per mascot (design/cards-masctos/<mood>-cards-preview.png):
 *  - soft: pastel background, white arched panel (the default, used on the ring)
 *  - cosmic: night sky, glowing dark glass panel
 *  - sticker: a stack of paper cards, the mascot peeking over with its paws
 *  - bubbles: iridescent bubbles, frosted glass panel
 * Backgrounds: design/cards-masctos/<mood>-bg-imgs.png, cut by scripts/cut-card-bgs.py.
 * Colors are fixed (not themed) on purpose: the card looks the same in light and dark mode and in
 * the shared image. Every size is relative to the card width, so it can be drawn at any size.
 */

export type CardStyle = 'soft' | 'cosmic' | 'sticker' | 'bubbles';
export const CARD_STYLES: CardStyle[] = ['soft', 'cosmic', 'sticker', 'bubbles'];

export type CardData = {
  name: string;
  mood: MoodId;
  persona: string;
  number: string;
  /** Default mascot name, shown in the pill. */
  mascotName: string;
  texts: string;
  hardest: string;
  /** Written by the AI for this user (onboarding recap); else the mascot's own tagline. */
  tagline?: string;
  /** 0–100. */
  stats: { label: string; value: number; icon: SymbolViewProps['name'] }[];
};

/** One mascot's card, made from the answers. */
export function cardFor(a: Answers, m: MoodId, tr: Strings): CardData {
  const c = tr.card;
  return {
    name: a.name,
    mood: m,
    persona: c.personas[personaFor(a).persona],
    mascotName: tr.moods[m],
    number: `#${String(Math.max(a.name.length, 1) * 137).padStart(3, '0')}`,
    texts: c.list(a.style.vibe === 'chaotic' ? c.bold : c.sweet, a.style.length === 'short' ? c.short : c.long, a.style.emojis ? c.emojiHeavy : c.noEmojis),
    hardest: a.hardest[0] ? tr.hardest.tiles[a.hardest[0]].label : '—',
    stats: [
      { label: c.flirt, value: a.hardest.includes('flirt') ? 38 : 88, icon: 'sparkle' },
      { label: c.chaos, value: a.style.vibe === 'chaotic' ? 84 : 38, icon: 'bolt.fill' },
      { label: c.emoji, value: a.style.emojis ? 81 : 20, icon: 'face.smiling' },
      { label: c.replySpeed, value: a.tricky === 'ghost' ? 22 : a.tricky === 'fast' ? 98 : 60, icon: 'wifi' },
    ],
  };
}

/**
 * A card per mascot. `ai`: what the AI wrote for this user with the recap (a personal persona title,
 * a tagline per card), if anything; else the cards' own text.
 */
export function cardsFor(a: Answers, tr: Strings, ai?: { personaTitle?: string; taglines?: Record<MoodId, string> } | null): Record<MoodId, CardData> {
  return Object.fromEntries(
    ONBOARDING_MOODS.map((m) => {
      const card = cardFor(a, m, tr);
      return [m, { ...card, persona: ai?.personaTitle?.trim() || card.persona, tagline: ai?.taglines?.[m] }];
    }),
  ) as Record<MoodId, CardData>;
}

type Look = {
  accent: string;
  accentEnd: string;
  /** Deep text color on light styles. */
  ink: string;
  /** Pill icon. */
  icon: SymbolViewProps['name'];
};

const LOOK: Record<MoodId, Look> = {
  sweet: { accent: '#F0479A', accentEnd: '#FF8CC6', ink: '#4B1A5E', icon: 'heart.fill' },
  playful: { accent: '#1DB45C', accentEnd: '#5EE08F', ink: '#0F3A24', icon: 'sparkles' },
  sassy: { accent: '#F0365F', accentEnd: '#FF7A93', ink: '#4A0E1E', icon: 'flame.fill' },
  chill: { accent: '#2F7CF0', accentEnd: '#5FB2FF', ink: '#0E2F66', icon: 'snowflake' },
  confident: { accent: '#6236E8', accentEnd: '#9A72FF', ink: '#24106A', icon: 'crown.fill' },
};

/** The 3D marks in the mood's color (scripts/tint-marks.py); the originals are already purple. */
const tinted = (name: string, mood: MoodId) => markUri(mood === 'confident' ? name : `${name}-${mood}`);

/** A mark on the card, in card units (the card is 262 wide). `white` turns it into a glowing white shape. */
type Deco = { uri: string; size: number; left?: number; right?: number; top: number; rotate?: number; white?: boolean };

/** The marks around the mascot, per style and mascot, following the card designs. */
function decos(style: CardStyle, mood: MoodId): Deco[] {
  const heart = tinted('heart', mood);
  const crown = markUri('crown');
  const stars: Deco[] = [
    { uri: markUri('sparkle'), size: 18, left: 34, top: 112, white: true },
    { uri: markUri('sparkle'), size: 14, right: 46, top: 40, white: true },
    { uri: markUri('sparkle'), size: 11, right: 26, top: 150, white: true },
  ];
  if (style === 'soft') {
    return {
      sassy: [
        { uri: tinted('burst', mood), size: 40, left: 26, top: 46, rotate: -10 },
        { uri: markUri('heart-pink'), size: 36, left: 18, top: 116, rotate: -12 },
        { uri: tinted('sparkle', mood), size: 26, right: 34, top: 112 },
      ],
      sweet: [
        { uri: tinted('burst', mood), size: 36, left: 30, top: 46, rotate: -10 },
        { uri: markUri('heart-pink'), size: 38, left: 16, top: 110, rotate: -14 },
        { uri: markUri('hearts-duo'), size: 44, right: 18, top: 70, rotate: 10 },
      ],
      playful: [
        { uri: tinted('burst', mood), size: 40, left: 24, top: 52, rotate: -10 },
        { uri: heart, size: 36, left: 16, top: 120, rotate: -12 },
        { uri: tinted('sparkle', mood), size: 26, right: 30, top: 118 },
      ],
      chill: [
        { uri: tinted('burst', mood), size: 40, left: 22, top: 50, rotate: -10 },
        { uri: markUri('zzz'), size: 48, right: 18, top: 44 },
        { uri: tinted('sparkles', mood), size: 30, left: 24, top: 126 },
      ],
      confident: [
        { uri: markUri('burst'), size: 40, left: 26, top: 50, rotate: -10 },
        { uri: markUri('star-violet'), size: 30, right: 30, top: 58, rotate: 12 },
        { uri: markUri('sparkle'), size: 22, right: 40, top: 126 },
      ],
    }[mood];
  }
  if (style === 'cosmic') {
    return [
      ...stars,
      ...{
        sassy: [
          { uri: crown, size: 44, left: 109, top: 18 },
          { uri: markUri('heart-pink'), size: 34, left: 22, top: 70, rotate: -12 },
        ],
        sweet: [
          { uri: markUri('heart-pink'), size: 36, left: 20, top: 92, rotate: -14 },
          { uri: markUri('heart-pink'), size: 30, right: 26, top: 30, rotate: 12 },
          { uri: markUri('heart-small'), size: 22, right: 22, top: 130 },
        ],
        playful: [
          { uri: crown, size: 44, left: 109, top: 18 },
          { uri: heart, size: 34, left: 22, top: 74, rotate: -12 },
        ],
        chill: [{ uri: markUri('zzz'), size: 44, right: 22, top: 50 }],
        confident: [
          { uri: crown, size: 44, left: 109, top: 18 },
          { uri: markUri('star-violet'), size: 30, left: 24, top: 74, rotate: -12 },
        ],
      }[mood],
    ];
  }
  if (style === 'sticker') {
    return {
      sassy: [
        { uri: markUri('heart-pink'), size: 26, left: 32, top: 82, rotate: -16 },
        { uri: markUri('heart-pink'), size: 22, right: 34, top: 92, rotate: 14 },
      ],
      sweet: [
        { uri: markUri('heart-pink'), size: 30, left: 30, top: 74, rotate: -16 },
        { uri: markUri('heart-small'), size: 24, right: 32, top: 84, rotate: 14 },
      ],
      playful: [
        { uri: heart, size: 28, left: 30, top: 80, rotate: -16 },
        { uri: heart, size: 22, right: 34, top: 92, rotate: 14 },
      ],
      chill: [{ uri: markUri('zzz'), size: 44, right: 24, top: 56 }],
      confident: [
        { uri: markUri('star-violet'), size: 26, right: 32, top: 84, rotate: 12 },
      ],
    }[mood];
  }
  // bubbles
  return {
    sassy: [
      { uri: markUri('bubble-heart'), size: 40, left: 20, top: 64 },
      { uri: markUri('star-gold'), size: 32, right: 26, top: 48, rotate: 10 },
      { uri: markUri('bubble-dots'), size: 40, right: 16, top: 112 },
    ],
    sweet: [
      { uri: markUri('heart-pink'), size: 36, left: 20, top: 70, rotate: -12 },
      { uri: markUri('heart-small'), size: 24, left: 34, top: 124 },
      { uri: markUri('bubble-heart'), size: 40, right: 18, top: 60 },
    ],
    playful: [
      { uri: heart, size: 36, left: 20, top: 64, rotate: -12 },
      { uri: markUri('star-gold'), size: 32, right: 26, top: 48, rotate: 10 },
      { uri: markUri('bubble-dots'), size: 40, right: 16, top: 112 },
    ],
    chill: [
      { uri: markUri('zzz'), size: 44, right: 22, top: 50 },
      { uri: markUri('bubble-dots'), size: 38, left: 18, top: 92 },
    ],
    confident: [
      { uri: crown, size: 40, right: 24, top: 44, rotate: 14 },
      { uri: markUri('star-gold'), size: 28, left: 30, top: 72, rotate: -10 },
    ],
  }[mood];
}

/** Colors of the text and surfaces for one style. */
function skin(style: CardStyle, l: Look) {
  const dark = style === 'cosmic';
  return {
    dark,
    brand: dark || style === 'bubbles' ? '#FFFFFF' : l.ink,
    title: dark ? '#FFFFFF' : l.ink,
    body: dark ? 'rgba(255,255,255,0.88)' : l.ink,
    kicker: dark ? l.accentEnd : l.accent,
    track: dark ? 'rgba(255,255,255,0.16)' : `${l.accent}22`,
    panel: { soft: 'rgba(255,255,255,0.9)', cosmic: 'rgba(24,12,74,0.55)', sticker: '#FFFDF9', bubbles: 'rgba(255,255,255,0.62)' }[style],
    info: { soft: `${l.accent}14`, cosmic: 'rgba(255,255,255,0.12)', sticker: '#FFF1B8', bubbles: 'rgba(255,255,255,0.55)' }[style],
  };
}

/** `shadow={false}` for cards drawn many times at once (the ring), where shadows cost too much. */
export const PersonaCard = memo(function PersonaCard({
  data,
  width,
  variant = 'soft',
  shadow = true,
}: {
  data: CardData;
  width: number;
  variant?: CardStyle;
  shadow?: boolean;
}) {
  const tr = useT();
  const u = width / 262; // card unit
  const px = (n: number) => n * u;
  const l = LOOK[data.mood];
  const words = tr.card.looks[data.mood];
  const k = skin(variant, l);
  const height = width * 1.52;
  const sticker = variant === 'sticker';
  const panelTop = px(sticker ? 186 : 176);
  const radius = px(sticker ? 18 : 28);
  const arc = width * 2.4; // the panel's top is a slice of this big circle

  return (
    <View style={{ width, height }}>
      {/* Sticker: paper cards stacked behind */}
      {sticker && (
        <>
          <View style={{ position: 'absolute', inset: 0, borderRadius: radius, backgroundColor: '#FFF6FA', transform: [{ rotate: '-4deg' }, { translateX: -px(6) }], boxShadow: '0 4px 10px rgba(60,20,90,0.12)' }} />
          <View style={{ position: 'absolute', inset: 0, borderRadius: radius, backgroundColor: '#FDEFF6', transform: [{ rotate: '3deg' }, { translateX: px(5) }], boxShadow: '0 4px 10px rgba(60,20,90,0.12)' }} />
        </>
      )}

      <View
        style={{
          width,
          height,
          borderRadius: radius,
          overflow: 'hidden',
          backgroundColor: k.dark ? '#1A0F45' : '#FBF8FF',
          borderWidth: px(1.5),
          borderColor: k.dark ? `${l.accentEnd}AA` : 'rgba(255,255,255,0.95)',
          boxShadow: shadow ? `0 ${px(14)}px ${px(32)}px ${k.dark ? 'rgba(20,8,60,0.45)' : `${l.accent}40`}` : undefined,
        }}>
        <Image source={{ uri: ik(`/flittry/cards/${data.mood}-${variant}.jpg`, { px: 720 }) }} style={{ position: 'absolute', inset: 0 }} contentFit="cover" cachePolicy="memory-disk" />

        {/* Top row */}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: px(16), paddingTop: px(14) }}>
          <Text style={{ fontFamily: Fonts.displayBold, fontSize: px(17), color: k.brand, textShadowColor: k.brand === '#FFFFFF' ? 'rgba(40,10,80,0.25)' : 'transparent', textShadowRadius: px(4) }}>Flittry</Text>
          {sticker ? (
            <View style={{ paddingHorizontal: px(8), paddingVertical: px(2), backgroundColor: '#FBE39A', borderRadius: px(3), transform: [{ rotate: '3deg' }] }}>
              <Text style={{ fontFamily: Fonts.bodyBold, fontSize: px(12), color: l.ink }}>{data.number}</Text>
            </View>
          ) : (
            <Text style={{ fontFamily: Fonts.bodyBold, fontSize: px(12.5), color: k.brand, opacity: 0.85 }}>{data.number}</Text>
          )}
        </View>

        {/* Glow behind the mascot */}
        <View
          style={{
            position: 'absolute',
            left: px(41),
            top: px(30),
            width: px(180),
            height: px(160),
            borderRadius: 999,
            backgroundImage: `radial-gradient(circle, ${k.dark ? `${l.accentEnd}66` : 'rgba(255,255,255,0.7)'} 0%, rgba(255,255,255,0) 68%)`,
          }}
        />

        {/* Mascot: peeking over the paper on the sticker style, whole on the others */}
        {sticker ? (
          <Image
            source={{ uri: peekMascotUri(data.mood) }}
            style={{ position: 'absolute', left: px(46), top: panelTop - px(98), width: px(170), height: px(104) }}
            contentFit="contain"
            contentPosition="bottom"
            cachePolicy="memory-disk"
          />
        ) : (
          <>
            {/* Back half of the orbit ring, behind the mascot */}
            {ORBIT[variant]?.includes(data.mood) && <Orbit px={px} color={k.dark ? l.accentEnd : '#FFFFFF'} half="back" />}
            {variant === 'soft' && data.mood === 'chill' && <Clouds px={px} />}
            <Image
              source={{ uri: mascotUri(data.mood, { expression: EXPRESSION[variant][data.mood] }) }}
              style={{ position: 'absolute', left: px(61), top: px(36), width: px(140), height: px(140) }}
              contentFit="contain"
              cachePolicy="memory-disk"
            />
            {ORBIT[variant]?.includes(data.mood) && <Orbit px={px} color={k.dark ? l.accentEnd : '#FFFFFF'} half="front" />}
          </>
        )}

        {variant === 'cosmic' && <Planet px={px} color={l.accentEnd} />}
        {variant === 'bubbles' && <Orbs px={px} />}
        {variant === 'sticker' && <Doodles px={px} color={l.accent} />}

        {decos(variant, data.mood).map((d, i) => (
          <Mark key={`${variant}-${data.mood}-${i}`} d={d} px={px} />
        ))}

        {/* Speech bubble (soft style) */}
        {variant === 'soft' && words.line && (
          <View
            style={{
              position: 'absolute',
              right: px(12),
              top: px(40),
              paddingHorizontal: px(10),
              paddingVertical: px(6),
              borderRadius: px(14),
              borderBottomLeftRadius: px(4),
              backgroundColor: '#FFFFFF',
              transform: [{ rotate: '6deg' }],
              boxShadow: `0 ${px(3)}px ${px(8)}px ${l.accent}33`,
            }}>
            <Text style={{ fontFamily: Fonts.bodyBold, fontSize: px(11.5), color: l.ink }}>{words.line}</Text>
          </View>
        )}

        {/* Panel: an arch on most styles, a sheet of paper on the sticker style */}
        {sticker ? (
          <View
            style={{
              position: 'absolute',
              left: px(10),
              right: px(10),
              top: panelTop,
              bottom: px(10),
              borderRadius: px(14),
              backgroundColor: k.panel,
              transform: [{ rotate: '-1.2deg' }],
              boxShadow: `0 ${px(4)}px ${px(12)}px rgba(60,20,90,0.15)`,
            }}
          />
        ) : (
          <View
            style={{
              position: 'absolute',
              left: (width - arc) / 2,
              top: panelTop,
              width: arc,
              height: arc,
              borderRadius: arc / 2,
              backgroundColor: k.panel,
              borderWidth: k.dark ? px(1.5) : 0,
              borderColor: `${l.accentEnd}CC`,
              boxShadow: k.dark ? `0 -${px(4)}px ${px(18)}px ${l.accentEnd}88` : undefined,
            }}
          />
        )}

        {/* Mascot pill, on the panel's edge */}
        <View
          style={{
            position: 'absolute',
            alignSelf: 'center',
            top: panelTop - px(15),
            height: px(30),
            paddingHorizontal: px(14),
            flexDirection: 'row',
            alignItems: 'center',
            gap: px(5),
            borderRadius: 999,
            backgroundImage: k.dark ? undefined : `linear-gradient(90deg, ${l.accent} 0%, ${l.accentEnd} 100%)`,
            backgroundColor: k.dark ? 'rgba(40,20,100,0.85)' : undefined,
            borderWidth: k.dark ? px(1.2) : 0,
            borderColor: `${l.accentEnd}CC`,
            boxShadow: `0 ${px(4)}px ${px(12)}px ${l.accent}55`,
          }}>
          <SymbolView name={l.icon} size={px(13)} tintColor="#FFE07A" />
          <Text style={{ fontFamily: Fonts.bodyBold, fontSize: px(13.5), color: '#FFFFFF' }}>{data.mascotName}</Text>
        </View>

        {/* Body */}
        <View
          style={{
            position: 'absolute',
            left: px(sticker ? 22 : 18),
            right: px(sticker ? 22 : 18),
            top: panelTop + px(22),
            bottom: px(sticker ? 20 : 14),
            justifyContent: 'space-between',
            transform: [{ rotate: sticker ? '-1.2deg' : '0deg' }],
          }}>
          <View>
            <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: Fonts.bodyBold, fontSize: px(11), letterSpacing: tracking(px(1.5)), color: k.kicker, textAlign: 'center' }}>
              {data.name ? tr.card.kicker(data.name) : tr.card.kickerYou}
            </Text>
            <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: Fonts.displayBold, fontSize: px(22), color: k.title, textAlign: 'center' }}>
              {data.persona}
            </Text>
            <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: Fonts.bodySemi, fontSize: px(12), color: k.dark ? k.body : l.accent, textAlign: 'center' }}>
              {data.tagline ?? words.tagline}
            </Text>
          </View>

          {/* Stats */}
          <View style={{ gap: px(4) }}>
            {data.stats.map((s) => (
              <View key={s.label} style={{ flexDirection: 'row', alignItems: 'center', gap: px(8) }}>
                <SymbolView name={s.icon} size={px(13)} tintColor={k.dark ? l.accentEnd : l.accent} />
                <Text style={{ width: px(74), fontFamily: Fonts.bodySemi, fontSize: px(12), color: k.body }}>{s.label}</Text>
                <View style={{ flex: 1, height: px(7), borderRadius: 999, backgroundColor: k.track, overflow: 'hidden' }}>
                  <View style={{ width: `${s.value}%`, height: '100%', borderRadius: 999, backgroundImage: `linear-gradient(90deg, ${l.accent} 0%, ${l.accentEnd} 100%)` }} />
                </View>
                <Text style={{ width: px(22), fontFamily: Fonts.bodyBold, fontSize: px(12), color: k.body, textAlign: 'right' }}>{s.value}</Text>
              </View>
            ))}
          </View>

          {/* Texts / weak spot */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: px(10),
              paddingHorizontal: px(12),
              paddingVertical: px(7),
              borderRadius: px(16),
              backgroundColor: k.info,
              borderWidth: px(1),
              borderColor: k.dark ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.9)',
            }}>
            {/* The 3D lightning bolt */}
            <Image source={{ uri: emojiUri('sassy') }} style={{ width: px(24), height: px(24) }} contentFit="contain" cachePolicy="memory-disk" />
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={{ fontFamily: Fonts.body, fontSize: px(11.5), color: k.body }}>
                <Text style={{ fontFamily: Fonts.bodyBold }}>{tr.card.texts}</Text>
                {data.texts}
              </Text>
              <Text numberOfLines={1} style={{ fontFamily: Fonts.body, fontSize: px(11.5), color: k.body }}>
                <Text style={{ fontFamily: Fonts.bodyBold }}>{tr.card.weakSpot}</Text>
                {data.hardest}
              </Text>
            </View>
          </View>
        </View>
      </View>
    </View>
  );
});

/**
 * Mascot face per style (design/mascots/expressions/<mood>-<n>.png), following the card designs.
 * The sticker style uses the peeking mascot with paws instead.
 */
const EXPRESSION: Record<CardStyle, Record<MoodId, number>> = {
  soft: { sweet: 3, playful: 3, sassy: 1, chill: 1, confident: 4 },
  cosmic: { sweet: 6, playful: 5, sassy: 2, chill: 3, confident: 2 },
  bubbles: { sweet: 5, playful: 6, sassy: 3, chill: 4, confident: 3 },
  sticker: { sweet: 2, playful: 4, sassy: 1, chill: 1, confident: 1 },
};

/** Moods whose mascot wears a glossy orbit ring, per style (like a little planet). */
const ORBIT: Partial<Record<CardStyle, MoodId[]>> = {
  soft: ['sweet', 'playful', 'sassy', 'confident'],
  cosmic: ['sweet', 'playful', 'sassy', 'chill', 'confident'],
};

/**
 * A glossy ring around the mascot, drawn in two halves: the back half goes behind the mascot,
 * the front half (clipped to the lower half) in front of it.
 */
function Orbit({ px, color, half }: { px: (n: number) => number; color: string; half: 'back' | 'front' }) {
  const w = px(200);
  const h = px(48);
  const cx = px(131);
  const cy = px(140);
  const ring = (
    <View
      style={{
        width: w,
        height: h,
        borderRadius: 999,
        borderWidth: px(5),
        borderColor: `${color}E6`,
        boxShadow: `0 0 ${px(10)}px ${color}88`,
        transform: [{ rotate: '-10deg' }],
      }}
    />
  );
  if (half === 'back') return <View style={{ position: 'absolute', left: cx - w / 2, top: cy - h / 2 }}>{ring}</View>;
  // Front half: only the part below the ring's middle line shows over the mascot.
  return (
    <View style={{ position: 'absolute', left: cx - w / 2 - px(10), top: cy, width: w + px(20), height: h, overflow: 'hidden' }}>
      <View style={{ position: 'absolute', left: px(10), top: -h / 2 }}>{ring}</View>
    </View>
  );
}

/** A small ringed planet in the night sky (cosmic style). */
function Planet({ px, color }: { px: (n: number) => number; color: string }) {
  const r = px(26);
  return (
    <View style={{ position: 'absolute', right: px(20), top: px(66), width: r * 1.9, height: r, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-18deg' }] }}>
      <View style={{ width: r, height: r, borderRadius: r, backgroundImage: `radial-gradient(circle at 35% 30%, #FFFFFF 0%, ${color} 45%, #3B1C9E 100%)`, boxShadow: `0 0 ${px(10)}px ${color}AA` }} />
      <View style={{ position: 'absolute', width: r * 1.9, height: r * 0.42, borderRadius: 999, borderWidth: px(2.5), borderColor: `${color}DD` }} />
    </View>
  );
}

/** Glassy floating bubbles (bubbles style). */
function Orbs({ px }: { px: (n: number) => number }) {
  const orb = (left: number, top: number, size: number, tint: string) => (
    <View
      key={`${left}-${top}`}
      style={{
        position: 'absolute',
        left: px(left),
        top: px(top),
        width: px(size),
        height: px(size),
        borderRadius: 999,
        backgroundImage: `radial-gradient(circle at 30% 28%, rgba(255,255,255,0.95) 0%, rgba(255,255,255,0.25) 22%, ${tint} 70%, rgba(255,255,255,0.5) 100%)`,
        borderWidth: px(1),
        borderColor: 'rgba(255,255,255,0.7)',
      }}
    />
  );
  return (
    <>
      {orb(14, 120, 30, 'rgba(190,120,255,0.35)')}
      {orb(212, 136, 22, 'rgba(120,200,255,0.35)')}
      {orb(194, 18, 16, 'rgba(255,150,220,0.35)')}
    </>
  );
}

/** Hand-drawn doodles around the peeking mascot (sticker style). */
function Doodles({ px, color }: { px: (n: number) => number; color: string }) {
  return (
    <>
      <View style={{ position: 'absolute', left: px(26), top: px(118), transform: [{ rotate: '-18deg' }] }}>
        <SymbolView name="heart" size={px(26)} tintColor={color} weight="bold" />
      </View>
      <View style={{ position: 'absolute', right: px(28), top: px(124), transform: [{ rotate: '14deg' }] }}>
        <SymbolView name="sparkle" size={px(20)} tintColor={color} weight="bold" />
      </View>
      <View style={{ position: 'absolute', left: px(56), top: px(66), transform: [{ rotate: '-30deg' }] }}>
        <SymbolView name="scribble" size={px(22)} tintColor={`${color}AA`} weight="bold" />
      </View>
    </>
  );
}

/** Soft cloud puffs under the mascot (chill, soft style). */
function Clouds({ px }: { px: (n: number) => number }) {
  const puff = (left: number, top: number, size: number) => (
    <View key={`${left}-${top}`} style={{ position: 'absolute', left: px(left), top: px(top), width: px(size), height: px(size), borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.85)', boxShadow: `0 ${px(2)}px ${px(8)}px rgba(80,140,220,0.2)` }} />
  );
  return (
    <>
      {puff(40, 140, 46)}
      {puff(70, 128, 58)}
      {puff(150, 132, 52)}
      {puff(186, 146, 40)}
    </>
  );
}

/** The images of the soft card of every mascot (the ring), to preload. */
export function ringCardUris(): string[] {
  const moods: MoodId[] = ['sweet', 'playful', 'sassy', 'chill', 'confident'];
  return moods.flatMap((m) => [
    ik(`/flittry/cards/${m}-soft.jpg`, { px: 720 }),
    mascotUri(m, { expression: EXPRESSION.soft[m] }),
    ...decos('soft', m).map((d) => d.uri),
  ]);
}

/** One decoration image on the card. */
function Mark({ d, px }: { d: Deco; px: (n: number) => number }) {
  const style: ImageStyle = {
    position: 'absolute',
    top: px(d.top),
    left: d.left !== undefined ? px(d.left) : undefined,
    right: d.right !== undefined ? px(d.right) : undefined,
    width: px(d.size),
    height: px(d.size),
    // Always an array: React Native crashes if an image's transform goes from set to unset.
    transform: [{ rotate: `${d.rotate ?? 0}deg` }],
  };
  return (
    <Image
      source={{ uri: d.uri }}
      style={[style, d.white ? { boxShadow: `0 0 ${px(8)}px rgba(255,255,255,0.9)` } : null]}
      tintColor={d.white ? '#FFFFFF' : undefined}
      contentFit="contain"
      cachePolicy="memory-disk"
    />
  );
}
