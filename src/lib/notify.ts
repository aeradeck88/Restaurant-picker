import { Platform } from 'react-native';

import Constants from 'expo-constants';

import { IS_EXPO_GO } from './config';
import { savePushToken } from './social';

// expo-notifications warns in Expo Go on Android; load it only when it's usable.
type N = typeof import('expo-notifications');
let mod: N | null | undefined;
function notifications(): N | null {
  if (mod !== undefined) return mod;
  try {
    mod = Platform.OS === 'web' || (IS_EXPO_GO && Platform.OS === 'android') ? null : (require('expo-notifications') as N);
    mod?.setNotificationHandler({
      handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
    });
  } catch {
    mod = null;
  }
  return mod;
}

/** "How was it?" the next morning at 10. Silently does nothing if notifications are off. */
export async function remindToRate(places: { name: string }[], when?: Date) {
  const n = notifications();
  if (!n || !places.length) return;
  const perm = await n.getPermissionsAsync();
  const ok = perm.granted || (perm.canAskAgain && (await n.requestPermissionsAsync()).granted);
  if (!ok) return;
  if (Platform.OS === 'android') {
    await n.setNotificationChannelAsync('ratings', { name: 'Rating reminders', importance: n.AndroidImportance.DEFAULT });
  }
  const at = when ?? new Date();
  const fire = new Date(at);
  fire.setDate(fire.getDate() + 1);
  fire.setHours(10, 0, 0, 0);
  const names = places.map((p) => p.name).join(' and ');
  await n.scheduleNotificationAsync({
    content: {
      title: 'How was it?',
      body: `Rate ${names} so Mo gets better at picking for you.`,
      data: { url: '/history' },
    },
    trigger: { type: n.SchedulableTriggerInputTypes.DATE, date: fire, channelId: 'ratings' },
  });
}

/** Open the screen a tapped notification points to. */
export function onNotificationTap(go: (url: string) => void): () => void {
  const n = notifications();
  if (!n) return () => {};
  const sub = n.addNotificationResponseReceivedListener((r) => {
    const url = r.notification.request.content.data?.url;
    if (typeof url === 'string') go(url);
  });
  return () => sub.remove();
}

/**
 * Register this phone for push alerts (friend requests, invites, votes).
 * Needs a real build with an EAS project id; quietly skips in Expo Go.
 */
export async function registerForPush() {
  const n = notifications();
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!n || IS_EXPO_GO || !projectId) return;
  const perm = await n.getPermissionsAsync();
  const ok = perm.granted || (perm.canAskAgain && (await n.requestPermissionsAsync()).granted);
  if (!ok) return;
  if (Platform.OS === 'android') {
    await n.setNotificationChannelAsync('social', { name: 'Friends & invites', importance: n.AndroidImportance.HIGH });
  }
  const { data } = await n.getExpoPushTokenAsync({ projectId });
  await savePushToken(data, Platform.OS);
}
