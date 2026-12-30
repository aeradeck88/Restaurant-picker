import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, View } from 'react-native';

import { PlaceLine, PlanSummary } from '@/components/plan-summary';
import { ThemedText } from '@/components/themed-text';
import { Badge, Button, Card, Empty, Field, Row, Screen, Section } from '@/components/ui';
import { Display, Spacing } from '@/constants/theme';
import type { SharedPlan } from '@/lib/groups';
import { getInvite, rsvp, updateInvite, type Invite, type InviteMember, type RSVP } from '@/lib/social';
import { supabase } from '@/lib/supabase';
import type { Restaurant } from '@/lib/types';
import { useAuth } from '@/providers/auth';

const LABEL: Record<RSVP, string> = { invited: 'No answer yet', in: 'In', out: 'Can’t make it', swap: 'Wants a swap' };

export default function InviteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { userId } = useAuth();
  const [invite, setInvite] = useState<Invite | null>(null);
  const [members, setMembers] = useState<InviteMember[]>([]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    getInvite(id)
      .then(({ invite, members }) => {
        setInvite(invite);
        setMembers(members);
      })
      .catch((e) => Alert.alert('Could not load invite', String(e)));
  }, [id]);

  useEffect(() => {
    load();
    const ch = supabase
      .channel(`invite-${id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'invite_members', filter: `invite_id=eq.${id}` }, load)
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [id, load]);

  if (!invite) return <Empty icon="hourglass-outline" title="Loading…" />;

  const mine = invite.created_by === userId;
  const me = members.find((m) => m.user_id === userId);
  const p = invite.payload as { plan?: SharedPlan; place?: Restaurant; placeKind?: 'food' | 'fun'; ownerName?: string };
  const counts = { in: members.filter((m) => m.status === 'in').length, waiting: members.filter((m) => m.status === 'invited').length };

  async function answer(a: Exclude<RSVP, 'invited'>) {
    setBusy(a);
    try {
      await rsvp(id, a, note);
      setNote('');
      load();
    } catch (e) {
      Alert.alert('Could not answer', String(e));
    } finally {
      setBusy(null);
    }
  }

  async function setStatus(s: Invite['status']) {
    setBusy(s);
    try {
      await updateInvite(id, s);
      load();
    } catch (e) {
      Alert.alert('Could not update', String(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Screen underHeader>
      <View style={{ gap: 4 }}>
        <ThemedText style={{ fontFamily: Display.extraBold, fontSize: 26, lineHeight: 32 }}>{invite.title}</ThemedText>
        <ThemedText themeColor="textSecondary">
          {mine ? 'You sent this' : `From ${p.ownerName || 'a friend'}`}
          {invite.starts_at
            ? ` · ${new Date(invite.starts_at).toLocaleString([], { weekday: 'long', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`
            : ''}
        </ThemedText>
        <Row wrap gap={6}>
          {invite.status === 'locked' ? <Badge label="It’s on" tone="good" /> : invite.status === 'cancelled' ? <Badge label="Cancelled" /> : <Badge label="Planning" tone="accent" />}
          <Badge label={`${counts.in} in · ${counts.waiting} waiting`} />
        </Row>
      </View>

      {invite.note ? (
        <Card>
          <ThemedText>“{invite.note}”</ThemedText>
        </Card>
      ) : null}

      <Card>
        {p.plan ? <PlanSummary plan={p.plan} /> : p.place ? <PlaceLine place={p.place} kind={p.placeKind ?? 'food'} /> : <ThemedText>Details to come.</ThemedText>}
      </Card>

      {me && invite.status !== 'cancelled' ? (
        <Section title={`Your answer: ${LABEL[me.status]}`}>
          <Field value={note} onChangeText={setNote} placeholder="Add a note (optional), e.g. “can we do 8 instead?”" maxLength={300} />
          <Row>
            <Button label="I’m in" icon="checkmark-circle" style={{ flex: 1 }} onPress={() => answer('in')} loading={busy === 'in'} />
            <Button label="Can’t" variant="secondary" style={{ flex: 1 }} onPress={() => answer('out')} loading={busy === 'out'} />
          </Row>
          {p.plan ? <Button label="Suggest a swap" icon="shuffle" variant="secondary" onPress={() => answer('swap')} loading={busy === 'swap'} /> : null}
        </Section>
      ) : null}

      <Section title="Who’s coming">
        {members.map((m) => (
          <Row key={m.user_id}>
            <View style={{ flex: 1 }}>
              <ThemedText>{m.display_name || 'Someone'}</ThemedText>
              {m.note ? (
                <ThemedText type="small" themeColor="textSecondary">
                  “{m.note}”
                </ThemedText>
              ) : null}
            </View>
            <Badge label={LABEL[m.status]} tone={m.status === 'in' ? 'good' : m.status === 'swap' ? 'accent' : 'neutral'} />
          </Row>
        ))}
      </Section>

      {mine && invite.status === 'open' ? (
        <View style={{ gap: Spacing.two }}>
          <Button label="Lock it in" icon="lock-closed" onPress={() => setStatus('locked')} loading={busy === 'locked'} />
          {p.plan && members.some((m) => m.status === 'swap') ? (
            <Button label="Rework it in Date" icon="heart" variant="secondary" onPress={() => router.navigate('/date')} />
          ) : null}
          <Button
            label="Cancel plan"
            variant="danger"
            onPress={() =>
              Alert.alert('Cancel this plan?', 'Everyone invited gets a notification.', [
                { text: 'Keep it', style: 'cancel' },
                { text: 'Cancel plan', style: 'destructive', onPress: () => setStatus('cancelled') },
              ])
            }
          />
        </View>
      ) : null}
      <View style={{ height: Spacing.four }} />
    </Screen>
  );
}
