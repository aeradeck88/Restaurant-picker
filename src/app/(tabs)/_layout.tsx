import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';

import { useTheme } from '@/hooks/use-theme';
import type { IconName } from '@/components/ui';
import { useInbox } from '@/providers/inbox';

const TABS: { name: string; title: string; icon: IconName; iconActive: IconName }[] = [
  { name: 'index', title: 'Explore', icon: 'compass-outline', iconActive: 'compass' },
  { name: 'pick', title: 'Pick', icon: 'shuffle-outline', iconActive: 'shuffle' },
  { name: 'date', title: 'Date', icon: 'heart-outline', iconActive: 'heart' },
  { name: 'groups', title: 'Friends', icon: 'people-outline', iconActive: 'people' },
  { name: 'profile', title: 'Me', icon: 'person-circle-outline', iconActive: 'person-circle' },
];

export default function TabLayout() {
  const t = useTheme();
  const { unread } = useInbox();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: t.accentInk,
        tabBarInactiveTintColor: t.textSecondary,
        tabBarStyle: { backgroundColor: t.background, borderTopColor: t.border },
      }}>
      {TABS.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: tab.title,
            tabBarBadge: tab.name === 'groups' && unread ? (unread > 9 ? '9+' : unread) : undefined,
            tabBarBadgeStyle: { backgroundColor: t.accent, color: t.accentText },
            tabBarIcon: ({ color, focused, size }) => (
              <Ionicons name={focused ? tab.iconActive : tab.icon} color={color as string} size={size} />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
