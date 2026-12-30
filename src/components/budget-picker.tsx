import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { Pressable, TextInput } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import type { Party } from '@/lib/types';
import { ThemedText } from './themed-text';
import { Chip, Row } from './ui';

const PRESETS = [40, 60, 100, 150, 250];

/** "$X for N people" control. budget null = no limit. */
export function BudgetPicker({ value, onChange }: { value: Party; onChange: (p: Party) => void }) {
  const t = useTheme();
  const [custom, setCustom] = useState(value.budget != null && !PRESETS.includes(value.budget) ? String(value.budget) : '');
  useEffect(() => {
    if (value.budget == null || PRESETS.includes(value.budget)) setCustom('');
  }, [value.budget]);

  const people = (n: number) => onChange({ ...value, people: Math.min(Math.max(n, 1), 20) });

  return (
    <>
      <Row>
        <ThemedText style={{ flex: 1 }}>People</ThemedText>
        <Pressable onPress={() => people(value.people - 1)} hitSlop={8} accessibilityLabel="Fewer people">
          <Ionicons name="remove-circle-outline" size={28} color={t.accentInk} />
        </Pressable>
        <ThemedText type="smallBold" style={{ fontSize: 18, minWidth: 28, textAlign: 'center' }}>
          {value.people}
        </ThemedText>
        <Pressable onPress={() => people(value.people + 1)} hitSlop={8} accessibilityLabel="More people">
          <Ionicons name="add-circle-outline" size={28} color={t.accentInk} />
        </Pressable>
      </Row>
      <Row wrap gap={6}>
        <Chip label="No limit" selected={value.budget == null} onPress={() => onChange({ ...value, budget: null })} />
        {PRESETS.map((b) => (
          <Chip key={b} label={`$${b}`} selected={value.budget === b} onPress={() => onChange({ ...value, budget: b })} />
        ))}
        <TextInput
          value={custom}
          onChangeText={(s) => {
            const digits = s.replace(/[^0-9]/g, '');
            setCustom(digits);
            if (digits) onChange({ ...value, budget: Number(digits) });
          }}
          placeholder="$ other"
          placeholderTextColor={t.textSecondary}
          keyboardType="number-pad"
          style={{
            minWidth: 80,
            borderWidth: 1,
            borderColor: custom ? t.accent : t.border,
            backgroundColor: t.backgroundElement,
            color: t.text,
            borderRadius: 999,
            paddingHorizontal: 12,
            paddingVertical: 6,
            fontSize: 14,
          }}
        />
      </Row>
      {value.budget != null ? (
        <ThemedText type="small" themeColor="textSecondary">
          ${value.budget} total for {value.people} = about ${Math.floor(value.budget / value.people)} each. Costs are estimates.
        </ThemedText>
      ) : null}
    </>
  );
}
