import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';

import { Mo } from '@/components/mo';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Row, Screen } from '@/components/ui';
import { Display } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { PLUS } from '@/lib/config';
import { usePlus } from '@/providers/plus';

const PERKS: { icon: 'eye-off' | 'people' | 'calendar' | 'heart'; title: string; body: string }[] = [
  { icon: 'eye-off', title: 'No ads', body: 'Not one banner, anywhere.' },
  { icon: 'people', title: 'Unlimited groups', body: `Free accounts can be in ${PLUS.freeGroupLimit}. Plus has no cap.` },
  { icon: 'calendar', title: 'Events a month out', body: `See concerts, games and shows ${PLUS.plusEventDays} days ahead instead of ${PLUS.freeEventDays}.` },
  { icon: 'heart', title: 'Keep Mo fed', body: 'You’re helping a tiny shop keep the app going.' },
];

export default function PlusScreen() {
  const t = useTheme();
  const p = usePlus();
  const [busy, setBusy] = useState<string | null>(null);

  async function buy(id: string) {
    const o = p.options.find((x) => x.id === id);
    if (!o) return;
    setBusy(id);
    try {
      if (await p.buy(o)) {
        Alert.alert('You’re Plus!', 'Thanks for supporting Eeny Meeny.');
        router.back();
      }
    } catch (e) {
      Alert.alert('Purchase failed', String(e));
    } finally {
      setBusy(null);
    }
  }

  async function restore() {
    setBusy('restore');
    try {
      const ok = await p.restore();
      Alert.alert(ok ? 'Restored' : 'Nothing to restore', ok ? 'Plus is back on.' : 'No Plus purchase found for this store account.');
    } catch (e) {
      Alert.alert('Restore failed', String(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Screen underHeader>
      <View style={{ alignItems: 'center', gap: 4 }}>
        <Mo pose="celebrating" size={110} motion="pop" decorative />
        <ThemedText style={{ fontFamily: Display.extraBold, fontSize: 28, lineHeight: 34 }}>Eeny Meeny Plus</ThemedText>
      </View>
      {PERKS.map((k) => (
        <Row key={k.title} gap={12}>
          <Ionicons name={k.icon} size={22} color={t.accentInk} />
          <View style={{ flex: 1 }}>
            <ThemedText type="smallBold">{k.title}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {k.body}
            </ThemedText>
          </View>
        </Row>
      ))}

      {p.isPlus ? (
        <Card>
          <ThemedText type="smallBold">You have Plus. Thank you!</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Manage or cancel it in your Google Play or App Store subscriptions.
          </ThemedText>
        </Card>
      ) : p.available ? (
        <>
          {p.options.map((o) => (
            <Button key={o.id} label={`${o.price}${o.period ? ` / ${o.period}` : ''}`} onPress={() => buy(o.id)} loading={busy === o.id} disabled={!!busy} />
          ))}
          <Button label="Restore purchase" variant="ghost" onPress={restore} loading={busy === 'restore'} />
          <ThemedText type="small" themeColor="textSecondary" style={{ textAlign: 'center' }}>
            Renews automatically until you cancel in your store account. Cancel any time.
          </ThemedText>
        </>
      ) : (
        <Card>
          <ThemedText type="smallBold">Coming soon</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Plus isn’t available in this version yet.
          </ThemedText>
        </Card>
      )}
    </Screen>
  );
}
