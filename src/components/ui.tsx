import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps, ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, TextInput, View, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Display, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { Mo, type MoPose } from './mo';
import { ThemedText } from './themed-text';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export function Screen({
  children,
  scroll = true,
  padded = true,
  underHeader = false,
}: {
  children: ReactNode;
  scroll?: boolean;
  padded?: boolean;
  /** screen sits below a stack header, so skip the top safe-area inset */
  underHeader?: boolean;
}) {
  const t = useTheme();
  const inner = padded ? { padding: Spacing.three, gap: Spacing.three } : undefined;
  return (
    <SafeAreaView edges={underHeader ? ['left', 'right'] : ['top', 'left', 'right']} style={{ flex: 1, backgroundColor: t.background }}>
      {scroll ? (
        <ScrollView contentContainerStyle={[inner, { paddingBottom: Spacing.six }]} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, inner]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

export function Title({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <View style={{ gap: 2 }}>
      <ThemedText style={styles.title}>{children}</ThemedText>
      {sub ? (
        <ThemedText type="small" themeColor="textSecondary">
          {sub}
        </ThemedText>
      ) : null}
    </View>
  );
}

export function Button({
  label,
  onPress,
  icon,
  variant = 'primary',
  loading,
  disabled,
  style,
}: {
  label: string;
  onPress?: () => void;
  icon?: IconName;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  loading?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
}) {
  const t = useTheme();
  const bg =
    variant === 'primary' ? t.accent : variant === 'secondary' ? t.backgroundElement : 'transparent';
  const fg = variant === 'primary' ? t.accentText : variant === 'danger' ? '#B3261E' : t.text;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.8 : 1 },
        variant === 'ghost' && { paddingHorizontal: Spacing.two },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={18} color={fg} /> : null}
          <ThemedText style={{ color: fg, fontWeight: '700' }}>{label}</ThemedText>
        </>
      )}
    </Pressable>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  icon,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: IconName;
}) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={[
        styles.chip,
        {
          backgroundColor: selected ? t.accent : t.backgroundElement,
          borderColor: selected ? t.accent : t.border,
        },
      ]}>
      {icon ? <Ionicons name={icon} size={14} color={selected ? t.accentText : t.text} /> : null}
      <ThemedText type="small" style={{ color: selected ? t.accentText : t.text }}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

export function Card({ children, style, onPress }: { children: ReactNode; style?: ViewStyle; onPress?: () => void }) {
  const t = useTheme();
  const base = [styles.card, { backgroundColor: t.backgroundElement, borderColor: t.border }, style];
  if (!onPress) return <View style={base}>{children}</View>;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [base, pressed && { opacity: 0.85 }]}>
      {children}
    </Pressable>
  );
}

export function Badge({ label, tone = 'neutral' }: { label: string; tone?: 'neutral' | 'good' | 'accent' }) {
  const t = useTheme();
  const color = tone === 'good' ? t.success : tone === 'accent' ? t.accentInk : t.textSecondary;
  return (
    <View style={[styles.badge, { borderColor: color }]}>
      <ThemedText style={{ color, fontSize: 11, lineHeight: 14, fontWeight: '700' }}>{label}</ThemedText>
    </View>
  );
}

export function Section({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <View style={{ gap: Spacing.two }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <ThemedText type="smallBold" themeColor="textSecondary" style={{ textTransform: 'uppercase', letterSpacing: 0.6 }}>
          {title}
        </ThemedText>
        {right}
      </View>
      {children}
    </View>
  );
}

export function Row({ children, wrap, gap = Spacing.two }: { children: ReactNode; wrap?: boolean; gap?: number }) {
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap, flexWrap: wrap ? 'wrap' : 'nowrap' }}>{children}</View>;
}

export function Empty({
  icon,
  mo,
  title,
  body,
  action,
}: {
  icon?: IconName;
  /** show Mo in this pose instead of an icon */
  mo?: MoPose;
  title: string;
  body?: string;
  action?: ReactNode;
}) {
  const t = useTheme();
  return (
    <View style={styles.empty}>
      {mo ? <Mo pose={mo} size={130} motion="bob" decorative /> : icon ? <Ionicons name={icon} size={40} color={t.textSecondary} /> : null}
      <ThemedText type="smallBold" style={{ fontSize: 17, textAlign: 'center' }}>
        {title}
      </ThemedText>
      {body ? (
        <ThemedText type="small" themeColor="textSecondary" style={{ textAlign: 'center' }}>
          {body}
        </ThemedText>
      ) : null}
      {action}
    </View>
  );
}

export function Stars({ value, onChange, size = 22 }: { value: number | null; onChange?: (n: number) => void; size?: number }) {
  const t = useTheme();
  return (
    <Row gap={2}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Pressable key={n} onPress={onChange ? () => onChange(n) : undefined} hitSlop={4} disabled={!onChange}>
          <Ionicons name={(value ?? 0) >= n ? 'star' : 'star-outline'} size={size} color={t.accentInk} />
        </Pressable>
      ))}
    </Row>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 34, lineHeight: 40, fontFamily: Display.extraBold },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    paddingVertical: 12,
    paddingHorizontal: Spacing.three,
    borderRadius: 14,
    minHeight: 48,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
  },
  card: { borderRadius: 16, borderWidth: 1, padding: Spacing.three, gap: Spacing.two },
  badge: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1 },
  empty: { alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.six, paddingHorizontal: Spacing.four },
});

export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string; icon?: IconName }[];
  onChange: (v: T) => void;
}) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', backgroundColor: t.backgroundElement, borderRadius: 14, padding: 4, gap: 4 }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            style={{
              flex: 1,
              flexDirection: 'row',
              gap: 6,
              alignItems: 'center',
              justifyContent: 'center',
              paddingVertical: 10,
              borderRadius: 10,
              backgroundColor: on ? t.background : 'transparent',
            }}>
            {o.icon ? <Ionicons name={o.icon} size={16} color={on ? t.accentInk : t.textSecondary} /> : null}
            <ThemedText type="smallBold" style={{ color: on ? t.text : t.textSecondary }}>
              {o.label}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

export const KIND_OPTIONS = [
  { value: 'food' as const, label: 'Food', icon: 'restaurant' as IconName },
  { value: 'fun' as const, label: 'Fun', icon: 'sparkles' as IconName },
];

/** Standard text input. */
export function Field({ style, multiline, ...props }: ComponentProps<typeof TextInput>) {
  const t = useTheme();
  return (
    <TextInput
      placeholderTextColor={t.textSecondary}
      multiline={multiline}
      {...props}
      style={[
        {
          borderWidth: 1,
          borderColor: t.border,
          backgroundColor: t.backgroundElement,
          color: t.text,
          borderRadius: 14,
          paddingHorizontal: Spacing.three,
          paddingVertical: 12,
          fontSize: 16,
        },
        multiline && { minHeight: 120, textAlignVertical: 'top' },
        style,
      ]}
    />
  );
}

/** Google requires credit when its data is shown without a Google map. */
export function GoogleCredit({ extra }: { extra?: { name: string; uri: string }[] }) {
  const t = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: 2, paddingVertical: 4 }} accessibilityLabel="Place data from Google Maps">
      <ThemedText type="small" style={{ color: t.textSecondary, fontSize: 12 }}>
        Place info from <ThemedText type="small" style={{ fontWeight: '700', fontSize: 12, color: t.textSecondary }}>Google Maps</ThemedText>
        {extra?.length ? ` · ${extra.map((e) => e.name).filter(Boolean).join(', ')}` : ''}
      </ThemedText>
    </View>
  );
}
