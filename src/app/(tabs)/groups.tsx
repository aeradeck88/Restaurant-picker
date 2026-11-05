import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, Empty, Row, Screen, Section, Title } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { createGroup, joinGroup, myGroups, type Group } from '@/lib/groups';

export default function Groups() {
  const t = useTheme();
  const [groups, setGroups] = useState<Group[]>([]);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'create' | 'join' | null>(null);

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
      <Title sub="Link up with friends and vote on where to go.">Groups</Title>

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
        <Empty icon="people-outline" title="No groups yet" body="Create one and share the code, or join with a friend’s code." />
      )}

      <Section title="New group">
        <Row>
          <TextInput style={input} placeholder="Date night, Work lunch…" placeholderTextColor={t.textSecondary} value={name} onChangeText={setName} />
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
