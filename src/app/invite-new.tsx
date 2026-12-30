import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { PlaceLine, PlanSummary } from '@/components/plan-summary';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Empty, Field, Row, Screen, Section } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { peekInviteDraft } from '@/lib/draft';
import type { SharedPlan } from '@/lib/groups';
import { checkName } from '@/lib/moderation';
import { createInvite, listFriends, type Friend } from '@/lib/social';
import type { Restaurant } from '@/lib/types';

/** Compose an invite from whatever screen set the draft (a date plan, a place, an event). */
export default function NewInvite() {
  const t = useTheme();
  const draft = peekInviteDraft();
  const [friends, setFriends] = useState<Friend[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [title, setTitle] = useState(draft?.title ?? '');
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    listFriends()
      .then((f) => setFriends(f.filter((x) => x.status === 'accepted')))
      .catch(() => setFriends([]));
  }, []);

  if (!draft) return <Empty mo="shrugging" title="Nothing to invite to" body="Start from a date plan or a place." />;
  const p = draft.payload as { plan?: SharedPlan; place?: Restaurant; placeKind?: 'food' | 'fun' };

  async function send() {
    const bad = checkName(title, 'Title');
    if (bad) return Alert.alert(bad);
    setSending(true);
    try {
      const id = await createInvite({ title: title.trim(), kind: draft!.kind, payload: draft!.payload, startsAt: draft!.startsAt, note, friendIds: picked });
      router.replace({ pathname: '/invite/[id]', params: { id } });
    } catch (e) {
      Alert.alert('Could not send', e instanceof Error ? e.message : String(e));
    } finally {
      setSending(false);
    }
  }

  return (
    <Screen underHeader>
      <Card>{p.plan ? <PlanSummary plan={p.plan} /> : p.place ? <PlaceLine place={p.place} kind={p.placeKind ?? 'food'} /> : null}</Card>
      <Field value={title} onChangeText={setTitle} placeholder="What’s the plan?" maxLength={60} />
      <Field value={note} onChangeText={setNote} placeholder="Add a message (optional)" maxLength={300} />

      <Section title={`Invite${picked.length ? ` (${picked.length})` : ''}`}>
        {friends === null ? null : friends.length ? (
          friends.map((f) => {
            const on = picked.includes(f.user_id);
            return (
              <Pressable key={f.user_id} onPress={() => setPicked((cur) => (on ? cur.filter((x) => x !== f.user_id) : [...cur, f.user_id]))} accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
                <Row>
                  <Ionicons name={on ? 'checkbox' : 'square-outline'} size={24} color={on ? t.accentInk : t.textSecondary} />
                  <ThemedText style={{ flex: 1, paddingVertical: 6 }}>{f.display_name || 'Someone'}</ThemedText>
                </Row>
              </Pressable>
            );
          })
        ) : (
          <Empty mo="shrugging" title="Add friends first" action={<Button label="Find friends" variant="secondary" onPress={() => router.replace('/friends')} />} />
        )}
      </Section>

      <Button label="Send invite" icon="send" onPress={send} loading={sending} disabled={!picked.length || !title.trim()} />
      <View />
    </Screen>
  );
}
