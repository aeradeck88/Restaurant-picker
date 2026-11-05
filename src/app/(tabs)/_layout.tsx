import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';

import { useTheme } from '@/hooks/use-theme';
import type { IconName } from '@/components/ui';

const TABS: { name: string; title: string; icon: IconName; iconActive: IconName }[] = [
  { name: 'index', title: 'Explore', icon: 'compass-outline', iconActive: 'compass' },
  { name: 'pick', title: 'Pick', icon: 'shuffle-outline', iconActive: 'shuffle' },
  { name: 'groups', title: 'Groups', icon: 'people-outline', iconActive: 'people' },
  { name: 'history', title: 'History', icon: 'time-outline', iconActive: 'time' },
  { name: 'profile', title: 'Me', icon: 'person-circle-outline', iconActive: 'person-circle' },
];

export default function TabLayout() {
  const t = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: t.accent,
        tabBarInactiveTintColor: t.textSecondary,
        tabBarStyle: { backgroundColor: t.background, borderTopColor: t.border },
      }}>
      {TABS.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: tab.title,
            tabBarIcon: ({ color, focused, size }) => (
              <Ionicons name={focused ? tab.iconActive : tab.icon} color={color as string} size={size} />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
