import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Badge, Button, Card, Empty, Row, Screen, Section, Title } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { PLUS } from '@/lib/config';
import { createGroup, joinGroup, myGroups, type Group } from '@/lib/groups';
import { checkName } from '@/lib/moderation';
import { useInbox } from '@/providers/inbox';
import { usePlus } from '@/providers/plus';

export default function Groups() {
  const t = useTheme();
  const [groups, setGroups] = useState<Group[]>([]);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'create' | 'join' | null>(null);
  const { unread } = useInbox();
  const plus = usePlus();
  // the free cap only applies once Plus can actually be bought
  const atLimit = plus.available && !plus.isPlus && groups.length >= PLUS.freeGroupLimit;
  const limitAlert = () =>
    Alert.alert(`Free accounts get ${PLUS.freeGroupLimit} groups`, 'Leave one, or go Plus for unlimited groups.', [
      { text: 'Not now', style: 'cancel' },
      { text: 'See Plus', onPress: () => router.push('/plus') },
    ]);

  const load = useCallback(() => {
    myGroups().then(setGroups).catch(() => {});
  }, []);
  useFocusEffect(load);

  const input = {
    flex: 1,
    borderWidth: 1,
    borderColor: t.border,
    backgroundColor: t.backgroundElement,
    color: t.text,
    borderRadius: 14,
    paddingHorizontal: Spacing.three,
    paddingVertical: 12,
    fontSize: 16,
  } as const;

  async function create() {
    if (atLimit) return limitAlert();
    const bad = checkName(name, 'Group name');
    if (bad) return Alert.alert(bad);
    setBusy('create');
    try {
      const g = await createGroup(name.trim());
      setName('');
      router.push({ pathname: '/group/[id]', params: { id: g.id } });
    } catch (e) {
      Alert.alert('Could not create group', String(e));
    } finally {
      setBusy(null);
    }
  }

  async function join() {
    if (atLimit) return limitAlert();
    setBusy('join');
    try {
      const id = await joinGroup(code);
      setCode('');
      router.push({ pathname: '/group/[id]', params: { id } });
    } catch (e) {
      Alert.alert('Could not join', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Screen>
      <Title sub="Friends, invites and groups that vote together.">Friends</Title>

      <Row>
        <View style={{ flex: 1 }}>
          <Card onPress={() => router.push('/inbox')}>
            <Row>
              <Ionicons name="notifications" size={22} color={t.accentInk} />
              <ThemedText type="smallBold" style={{ flex: 1 }}>
                Inbox
              </ThemedText>
              {unread ? <Badge label={String(unread)} tone="accent" /> : null}
            </Row>
          </Card>
        </View>
        <View style={{ flex: 1 }}>
          <Card onPress={() => router.push('/friends')}>
            <Row>
              <Ionicons name="person-add" size={22} color={t.accentInk} />
              <ThemedText type="smallBold" style={{ flex: 1 }}>
                Friends
              </ThemedText>
            </Row>
          </Card>
        </View>
      </Row>

      <ThemedText type="smallBold" style={{ fontSize: 18 }}>
        Groups
      </ThemedText>

      {groups.length ? (
        groups.map((g) => (
          <Card key={g.id} onPress={() => router.push({ pathname: '/group/[id]', params: { id: g.id } })}>
            <ThemedText type="smallBold" style={{ fontSize: 16 }}>
              {g.name}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Code {g.invite_code}
            </ThemedText>
          </Card>
        ))
      ) : (
        <Empty mo="shrugging" title="No groups yet" body="Create one and share the code, or join with a friend’s code." />
      )}

      <Section title="New group">
        <Row>
          <TextInput style={input} placeholder="Date night, Work lunch…" placeholderTextColor={t.textSecondary} value={name} onChangeText={setName} maxLength={40} />
          <Button label="Create" onPress={create} loading={busy === 'create'} disabled={!name.trim()} />
        </Row>
      </Section>

      <Section title="Join with a code">
        <Row>
          <TextInput
            style={[input, { letterSpacing: 3 }]}
            placeholder="ABC123"
            placeholderTextColor={t.textSecondary}
            autoCapitalize="characters"
            maxLength={6}
            value={code}
            onChangeText={setCode}
          />
          <Button label="Join" variant="secondary" onPress={join} loading={busy === 'join'} disabled={code.trim().length < 6} />
        </Row>
      </Section>
      <View />
    </Screen>
  );
}
