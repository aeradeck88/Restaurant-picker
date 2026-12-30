/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://unistyl.es/), etc.
 */


import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#24160D',
    background: '#FEF6E6',
    backgroundElement: '#F8E9D3',
    backgroundSelected: '#F0DCC0',
    textSecondary: '#6E5646',
    /** acorn orange: fills (buttons, selected chips, borders) */
    accent: '#EA6C26',
    /** text/icons sitting on an accent fill */
    accentText: '#24160D',
    /** darker orange for text and icons on plain backgrounds (meets 4.5:1) */
    accentInk: '#A84612',
    border: '#EBD5B8',
    success: '#2E7D4F',
  },
  dark: {
    text: '#F7ECE0',
    background: '#1C1410',
    backgroundElement: '#2A1E17',
    backgroundSelected: '#3A2A20',
    textSecondary: '#C2AE9C',
    accent: '#FF8A47',
    accentText: '#1C1410',
    accentInk: '#FF9A5C',
    border: '#45342A',
    success: '#4CC38A',
  },
} as const;

/** Mo's palette, for illustrations and brand moments. */
export const Brand = {
  acorn: '#EA6C26',
  fur: '#B0521A',
  cream: '#FEF6E6',
  bark: '#471A06',
} as const;

/** Headline font (Baloo 2). Body stays the system font. */
export const Display = {
  bold: 'Baloo2_700Bold',
  extraBold: 'Baloo2_800ExtraBold',
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
