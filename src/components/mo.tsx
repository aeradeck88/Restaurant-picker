import { Image } from 'expo-image';
import { useEffect } from 'react';
import { AccessibilityInfo, type ImageStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';

/** Mo, the Eeny Meeny squirrel. Sticker-outlined art in assets/images/mo/. */
const POSES = {
  pointing: require('@/assets/images/mo/pointing.webp'),
  spinning: require('@/assets/images/mo/spinning.webp'),
  celebrating: require('@/assets/images/mo/celebrating.webp'),
  sleeping: require('@/assets/images/mo/sleeping.webp'),
  shrugging: require('@/assets/images/mo/shrugging.webp'),
  tickets: require('@/assets/images/mo/tickets.webp'),
} as const;

/** width / height of each pose, so a size can be given as one number */
const RATIO: Record<MoPose, number> = {
  pointing: 1510 / 1207,
  spinning: 1378 / 1096,
  celebrating: 1429 / 1135,
  sleeping: 1314 / 1093,
  shrugging: 1387 / 1195,
  tickets: 1546 / 1219,
};

const LABEL: Record<MoPose, string> = {
  pointing: 'Mo the squirrel pointing with an acorn',
  spinning: 'Mo spinning an acorn on one finger',
  celebrating: 'Mo jumping and cheering',
  sleeping: 'Mo curled up asleep',
  shrugging: 'Mo shrugging',
  tickets: 'Mo holding two tickets',
};

export type MoPose = keyof typeof POSES;

/**
 * Mo in a pose. `size` is the height in points.
 * `motion`: "bob" for a gentle idle float, "wobble" while picking, "pop" for a one-time landing.
 */
export function Mo({
  pose,
  size = 140,
  motion,
  decorative,
  style,
}: {
  pose: MoPose;
  size?: number;
  motion?: 'bob' | 'wobble' | 'pop';
  decorative?: boolean;
  style?: ImageStyle;
}) {
  const y = useSharedValue(0);
  const rot = useSharedValue(0);
  const scale = useSharedValue(motion === 'pop' ? 0.6 : 1);

  useEffect(() => {
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (cancelled) return;
      if (reduce) {
        scale.value = 1;
        return;
      }
      if (motion === 'bob') y.value = withRepeat(withTiming(-6, { duration: 1400, easing: Easing.inOut(Easing.quad) }), -1, true);
      if (motion === 'wobble')
        rot.value = withRepeat(withSequence(withTiming(-8, { duration: 120 }), withTiming(8, { duration: 120 })), -1, true);
      if (motion === 'pop') scale.value = withSpring(1, { damping: 9, stiffness: 180 });
    });
    return () => {
      cancelled = true;
    };
  }, [motion, rot, scale, y]);

  const anim = useAnimatedStyle(() => ({
    transform: [{ translateY: y.value }, { rotate: `${rot.value}deg` }, { scale: scale.value }],
  }));

  return (
    <Animated.View style={[{ alignSelf: 'center' }, anim]}>
      <Image
        source={POSES[pose]}
        style={[{ height: size, width: size * RATIO[pose] }, style]}
        contentFit="contain"
        accessible={!decorative}
        accessibilityLabel={decorative ? undefined : LABEL[pose]}
        accessibilityElementsHidden={decorative}
        importantForAccessibility={decorative ? 'no-hide-descendants' : 'auto'}
      />
    </Animated.View>
  );
}
