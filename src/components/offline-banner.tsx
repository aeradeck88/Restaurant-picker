import Ionicons from '@expo/vector-icons/Ionicons';
import { useNetworkState } from 'expo-network';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Brand } from '@/constants/theme';
import { ThemedText } from './themed-text';

/** Thin bar across the top when the phone has no internet. */
export function OfflineBanner() {
  const net = useNetworkState();
  const insets = useSafeAreaInsets();
  const offline = net.isConnected === false || net.isInternetReachable === false;
  if (!offline) return null;
  return (
    <View
      accessibilityLiveRegion="polite"
      style={{ backgroundColor: Brand.bark, paddingTop: insets.top + 4, paddingBottom: 6, paddingHorizontal: 16, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name="cloud-offline-outline" size={16} color={Brand.cream} />
      <ThemedText type="small" style={{ color: Brand.cream }}>
        You’re offline. Searches will work again once you reconnect.
      </ThemedText>
    </View>
  );
}
