import Ionicons from '@expo/vector-icons/Ionicons';
import * as Clipboard from 'expo-clipboard';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, Share, View } from 'react-native';

import { Mo } from '@/components/mo';
import { ThemedText } from '@/components/themed-text';
import { Badge, Button, Card, Empty, KIND_OPTIONS, Row, Screen, Section, Segmented } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { activityInfo } from '@/lib/activities';
import { kindOf, logVisit } from '@/lib/api';
import { costLabel } from '@/lib/cost';
import { cuisineLabel, mainCuisine, priceLabel } from '@/lib/cuisines';
import {
  castVote,
  decideSession,
  getGroup,
  groupMembers,
  latestSession,
  leaveGroup,
  pickWinner,
  sessionVotes,
  startSession,
  subscribeGroup,
  tally,
  type Group,
  type Member,
  type Session,
  type Vote,
} from '@/lib/groups';
import { remember } from '@/lib/place-cache';
import type { Kind, Restaurant } from '@/lib/types';
import { useAuth } from '@/providers/auth';
import { useData, useKind } from '@/providers/data';

/** Activities carry a group id; restaurants don't. */
const kindOfPlace = (r: Restaurant): Kind => (r.group ? 'fun' : kindOf(r.types, r.primaryType));
const metaOf = (r: Restaurant) =>
  kindOfPlace(r) === 'fun'
    ? [activityInfo(r).label, costLabel(r, 'fun')]
    : [cuisineLabel(mainCuisine(r.types, r.primaryType)), priceLabel(r.priceLevel)];

const CANDIDATES = 8;

function sample<T>(arr: T[], n: number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, n);
}

export default function GroupScreen() {
  const t = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { userId } = useAuth();
  const d = useData();
  const [kind, setKind] = useState<Kind>('food');
  const k = useKind(kind);
  const [group, setGroup] = useState<Group | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [session, setSession] = useState<Session | null>(null);
  const [votes, setVotes] = useState<Vote[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [g, m, s] = await Promise.all([getGroup(id), groupMembers(id), latestSession(id)]);
    setGroup(g);
    setMembers(m);
    setSession(s);
    setVotes(s ? await sessionVotes(s.id) : []);
  }, [id]);

  useEffect(() => {
    load().catch((e) => Alert.alert('Could not load group', String(e)));
  }, [load]);

  // live updates while the screen is open
  useEffect(() => subscribeGroup(id, session?.id ?? null, () => void load().catch(() => {})), [id, session?.id, load]);

  const myVotes = useMemo(() => new Map(votes.filter((v) => v.user_id === userId).map((v) => [v.place_id, v.vote])), [votes, userId]);
  const votedUsers = useMemo(() => {
    if (!session) return new Set<string>();
    const n = session.candidates.length;
    const per = new Map<string, number>();
    for (const v of votes) per.set(v.user_id, (per.get(v.user_id) ?? 0) + 1);
    return new Set([...per].filter(([, c]) => c >= n).map(([u]) => u));
  }, [votes, session]);

  async function start(mode: 'vote' | 'random') {
    if (!k.filtered.length) {
      Alert.alert('Search first', `Load ${kind === 'food' ? 'restaurants' : 'things to do'} on Explore. Your current filters decide the options.`);
      return;
    }
    setBusy(true);
    try {
      if (mode === 'random') {
        const s = await startSession(id, []);
        const r = k.filtered[Math.floor(Math.random() * k.filtered.length)];
        await decideSession(s.id, { ...r, reason: 'Random pick for the group' });
      } else {
        await startSession(id, sample(k.filtered, CANDIDATES));
      }
      await load();
    } catch (e) {
      Alert.alert('Could not start', String(e));
    } finally {
      setBusy(false);
    }
  }

  async function vote(placeId: string, v: 1 | -1) {
    if (!session) return;
    setVotes((cur) => [...cur.filter((x) => !(x.user_id === userId && x.place_id === placeId)), { session_id: session.id, user_id: userId!, place_id: placeId, vote: v }]);
    try {
      await castVote(session.id, placeId, v);
    } catch (e) {
      Alert.alert('Vote failed', String(e));
      load();
    }
  }

  async function decide() {
    if (!session) return;
    const w = pickWinner(session.candidates, votes);
    if (!w) return;
    setBusy(true);
    try {
      await decideSession(session.id, w);
      await load();
    } finally {
      setBusy(false);
    }
  }

  function openPlace(r: Restaurant) {
    remember(r);
    router.push({ pathname: '/place/[id]', params: { id: r.id, kind: kindOfPlace(r) } });
  }

  if (!group) return <Empty icon="hourglass-outline" title="Loading…" />;

  const voting = session?.status === 'voting';
  const winner = session?.status === 'decided' ? session.winner : null;

  return (
    <>
      <Stack.Screen options={{ title: group.name }} />
      <Screen underHeader>
        <Card>
          <Row>
            <View style={{ flex: 1 }}>
              <ThemedText type="small" themeColor="textSecondary">
                Invite code
              </ThemedText>
              <ThemedText style={{ fontSize: 28, lineHeight: 34, fontWeight: '800', letterSpacing: 4 }}>{group.invite_code}</ThemedText>
            </View>
            <Pressable hitSlop={8} onPress={() => Clipboard.setStringAsync(group.invite_code)} accessibilityLabel="Copy code">
              <Ionicons name="copy-outline" size={22} color={t.accentInk} />
            </Pressable>
            <Pressable
              hitSlop={8}
              onPress={() => Share.share({ message: `Join my "${group.name}" group in Eeny Meeny with code ${group.invite_code}` })}
              accessibilityLabel="Share code">
              <Ionicons name="share-outline" size={22} color={t.accentInk} />
            </Pressable>
          </Row>
        </Card>

        <Section title={`Members (${members.length})`}>
          <Row wrap gap={6}>
            {members.map((m) => (
              <Badge
                key={m.user_id}
                label={`${m.display_name || 'Someone'}${m.user_id === userId ? ' (you)' : ''}${voting && votedUsers.has(m.user_id) ? ' ✓' : ''}`}
                tone={voting && votedUsers.has(m.user_id) ? 'good' : 'neutral'}
              />
            ))}
          </Row>
        </Section>

        {winner ? (
          <Card style={{ borderColor: t.accent, borderWidth: 2, gap: Spacing.three }}>
            <Mo pose="celebrating" size={100} motion="pop" decorative />
            <View style={{ gap: 4 }}>
              <ThemedText type="small" style={{ color: t.accentInk, fontWeight: '700' }}>
                {winner.reason ?? 'The group picked'}
              </ThemedText>
              <ThemedText style={{ fontSize: 26, lineHeight: 32, fontWeight: '800' }}>{winner.name}</ThemedText>
              <ThemedText themeColor="textSecondary">
                {metaOf(winner).filter(Boolean).join(' · ')}
              </ThemedText>
            </View>
            <Row>
              <Button
                label="We went"
                icon="checkmark-circle"
                style={{ flex: 1 }}
                onPress={() =>
                  logVisit(winner, null, kindOfPlace(winner))
                    .then(d.refreshHistory)
                    .then(() => Alert.alert('Logged', 'Added to your history.'))
                }
              />
              <Button label="Details" variant="secondary" onPress={() => openPlace(winner)} />
            </Row>
          </Card>
        ) : null}

        {voting && session ? (
          <Section title="Vote" right={<ThemedText type="small" themeColor="textSecondary">{votedUsers.size}/{members.length} done</ThemedText>}>
            {tally(session.candidates, votes).map(({ restaurant: r, yes, no }) => {
              const mine = myVotes.get(r.id);
              return (
                <Card key={r.id}>
                  <Row>
                    <Pressable style={{ flex: 1 }} onPress={() => openPlace(r)}>
                      <ThemedText type="smallBold" numberOfLines={1}>
                        {r.name}
                      </ThemedText>
                      <ThemedText type="small" themeColor="textSecondary">
                        {[...metaOf(r), r.rating ? `${r.rating.toFixed(1)}★` : null]
                          .filter(Boolean)
                          .join(' · ')}{' '}
                        · 👍 {yes} 👎 {no}
                      </ThemedText>
                    </Pressable>
                    <Pressable hitSlop={6} onPress={() => vote(r.id, -1)} accessibilityLabel="No">
                      <Ionicons name={mine === -1 ? 'thumbs-down' : 'thumbs-down-outline'} size={26} color={mine === -1 ? t.text : t.textSecondary} />
                    </Pressable>
                    <Pressable hitSlop={6} onPress={() => vote(r.id, 1)} accessibilityLabel="Yes">
                      <Ionicons name={mine === 1 ? 'thumbs-up' : 'thumbs-up-outline'} size={26} color={mine === 1 ? t.accentInk : t.textSecondary} />
                    </Pressable>
                  </Row>
                </Card>
              );
            })}
            <Button label="Decide now" icon="trophy" onPress={decide} loading={busy} />
          </Section>
        ) : (
          <Section title="Pick together">
            <Segmented value={kind} options={KIND_OPTIONS} onChange={setKind} />
            <ThemedText type="small" themeColor="textSecondary">
              Uses your current Explore results and filters ({k.filtered.length} places).
            </ThemedText>
            <Button label={`Start a vote (${Math.min(CANDIDATES, k.filtered.length)} options)`} icon="people" onPress={() => start('vote')} loading={busy} />
            <Button label="Just pick one at random" icon="dice" variant="secondary" onPress={() => start('random')} disabled={busy} />
          </Section>
        )}

        <Button
          label="Leave group"
          variant="danger"
          onPress={() =>
            Alert.alert('Leave group?', group.name, [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Leave', style: 'destructive', onPress: () => leaveGroup(id).then(() => router.back()) },
            ])
          }
        />
      </Screen>
    </>
  );
}
