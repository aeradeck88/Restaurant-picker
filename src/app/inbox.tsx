import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Badge, Card, Empty, Row, Screen, Section } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { listNotices, markAllRead, myInvites, type Invite, type Notice, type RSVP } from '@/lib/social';
import { useInbox } from '@/providers/inbox';

const ICON: Record<string, 'person-add' | 'people' | 'mail' | 'checkmark-circle' | 'calendar'> = {
  friend_request: 'person-add',
  friend_accepted: 'people',
  invite: 'mail',
  rsvp: 'checkmark-circle',
  invite_update: 'calendar',
  group: 'people',
};

const ago = (iso: string) => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  return m < 1 ? 'now' : m < 60 ? `${m}m` : m < 1440 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`;
};

export default function Inbox() {
  const t = useTheme();
  const inbox = useInbox();
  const [notices, setNotices] = useState<Notice[]>([]);
  const [invites, setInvites] = useState<(Invite & { mine: boolean; myStatus: RSVP | null })[]>([]);

  useFocusEffect(
    useCallback(() => {
      listNotices().then(setNotices).catch(() => {});
      myInvites().then(setInvites).catch(() => {});
      markAllRead().then(inbox.refresh).catch(() => {});
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  const upcoming = invites.filter((i) => i.status !== 'cancelled' && (!i.starts_at || new Date(i.starts_at).getTime() > Date.now() - 6 * 3600_000));

  return (
    <Screen underHeader>
      {upcoming.length ? (
        <Section title="Plans">
          {upcoming.map((i) => (
            <Card key={i.id} onPress={() => router.push({ pathname: '/invite/[id]', params: { id: i.id } })}>
              <Row>
                <View style={{ flex: 1 }}>
                  <ThemedText type="smallBold" numberOfLines={1}>
                    {i.title}
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {i.starts_at ? new Date(i.starts_at).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'No time set'}
                    {i.mine ? ' · you invited' : ''}
                  </ThemedText>
                </View>
                {i.status === 'locked' ? (
                  <Badge label="It’s on" tone="good" />
                ) : i.myStatus === 'invited' ? (
                  <Badge label="Answer" tone="accent" />
                ) : i.myStatus ? (
                  <Badge label={i.myStatus === 'in' ? 'You’re in' : i.myStatus === 'out' ? 'Can’t go' : 'Swap asked'} />
                ) : null}
              </Row>
            </Card>
          ))}
        </Section>
      ) : null}

      <Section title="Notifications">
        {notices.length ? (
          notices.map((n) => (
            <Card key={n.id} onPress={n.data?.url ? () => router.push(n.data.url as '/inbox') : undefined}>
              <Row gap={12}>
                <Ionicons name={ICON[n.type] ?? 'notifications'} size={22} color={n.read_at ? t.textSecondary : t.accentInk} />
                <View style={{ flex: 1 }}>
                  <ThemedText type={n.read_at ? 'small' : 'smallBold'}>{n.title}</ThemedText>
                  {n.body ? (
                    <ThemedText type="small" themeColor="textSecondary">
                      {n.body}
                    </ThemedText>
                  ) : null}
                </View>
                <ThemedText type="small" themeColor="textSecondary">
                  {ago(n.created_at)}
                </ThemedText>
              </Row>
            </Card>
          ))
        ) : (
          <Empty mo="sleeping" title="All quiet" body="Friend requests, invites and group votes show up here." />
        )}
      </Section>
    </Screen>
  );
}
