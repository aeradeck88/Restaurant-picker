import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider } from 'expo-router';
import { Baloo2_700Bold } from '@expo-google-fonts/baloo-2/700Bold';
import { Baloo2_800ExtraBold } from '@expo-google-fonts/baloo-2/800ExtraBold';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';
import { useColorScheme, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { OfflineBanner } from '@/components/offline-banner';
import { Colors } from '@/constants/theme';
import { onNotificationTap } from '@/lib/notify';
import { AuthProvider, useAuth } from '@/providers/auth';
import { DataProvider, useData } from '@/providers/data';
import { InboxProvider } from '@/providers/inbox';
import { PlusProvider } from '@/providers/plus';

SplashScreen.preventAutoHideAsync();

function RootStack() {
  const { session, loading: authLoading } = useAuth();
  const [fontsLoaded, fontError] = useFonts({ Baloo2_700Bold, Baloo2_800ExtraBold });
  const loading = authLoading || (!fontsLoaded && !fontError);
  const scheme = useColorScheme();
  const c = Colors[scheme === 'dark' ? 'dark' : 'light'];

  useEffect(() => {
    if (!loading) SplashScreen.hideAsync();
  }, [loading]);

  if (loading) return null;

  return (
    <View style={{ flex: 1 }}>
    <OfflineBanner />
    <FirstRun />
    <Stack
      screenOptions={{
        headerShadowVisible: false,
        headerStyle: { backgroundColor: c.background },
        headerTintColor: c.text,
        headerTitleStyle: { fontFamily: fontsLoaded ? 'Baloo2_700Bold' : undefined, fontSize: 20 },
        contentStyle: { backgroundColor: c.background },
      }}>
      <Stack.Protected guard={!!session}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="filters" options={{ presentation: 'modal', title: 'Filters' }} />
        <Stack.Screen name="place/[id]" options={{ title: '' }} />
        <Stack.Screen name="group/[id]" options={{ title: 'Group' }} />
        <Stack.Screen name="history" options={{ title: 'History' }} />
        <Stack.Screen name="map" options={{ title: 'Map' }} />
        <Stack.Screen name="help" options={{ title: 'Help & feedback' }} />
        <Stack.Screen name="report" options={{ presentation: 'modal', title: 'Report' }} />
        <Stack.Screen name="taste" options={{ presentation: 'modal', title: 'Your taste', gestureEnabled: false }} />
        <Stack.Screen name="plus" options={{ presentation: 'modal', title: 'Eeny Meeny Plus' }} />
        <Stack.Screen name="friends" options={{ title: 'Friends' }} />
        <Stack.Screen name="friend/[code]" options={{ title: 'Add friend' }} />
        <Stack.Screen name="inbox" options={{ title: 'Inbox' }} />
        <Stack.Screen name="invite/[id]" options={{ title: 'Invite' }} />
        <Stack.Screen name="invite-new" options={{ presentation: 'modal', title: 'Invite friends' }} />
      </Stack.Protected>
      <Stack.Protected guard={!session}>
        <Stack.Screen name="sign-in" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
    </View>
  );
}

/** First sign-in: the taste quiz. Also routes taps on "How was it?" reminders. */
function FirstRun() {
  const { session } = useAuth();
  const d = useData();
  const asked = useRef(false);
  useEffect(() => {
    if (session && d.profileLoaded && d.profile && !d.profile.onboarded && !asked.current) {
      asked.current = true;
      setTimeout(() => router.push('/taste'), 300);
    }
  }, [session, d.profileLoaded, d.profile]);
  useEffect(() => onNotificationTap((url) => session && router.push(url as '/inbox')), [session]);
  return null;
}

export default function RootLayout() {
  const scheme = useColorScheme();
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const c = Colors[scheme === 'dark' ? 'dark' : 'light'];
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider value={{ ...base, colors: { ...base.colors, primary: c.accent, background: c.background, card: c.background } }}>
          <AuthProvider>
            <PlusProvider>
              <DataProvider>
                <InboxProvider>
                  <RootStack />
                  <StatusBar style="auto" />
                </InboxProvider>
              </DataProvider>
            </PlusProvider>
          </AuthProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
