import Ionicons from '@expo/vector-icons/Ionicons';
import * as Clipboard from 'expo-clipboard';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, Share, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, Empty, Field, Row, Screen, Section } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { addFriend, blockUser, friendDeepLink, listFriends, myFriendCode, removeFriend, respondFriend, type Friend } from '@/lib/social';

export default function Friends() {
  const t = useTheme();
  const [code, setCode] = useState<string | null>(null);
  const [friends, setFriends] = useState<Friend[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    myFriendCode().then(setCode).catch(() => {});
    listFriends().then(setFriends).catch((e) => Alert.alert('Could not load friends', String(e)));
  }, []);
  useFocusEffect(load);

  async function add() {
    setBusy(true);
    try {
      const res = await addFriend(input);
      setInput('');
      Alert.alert(res === 'accepted' ? 'You’re friends!' : res === 'already' ? 'Already friends' : 'Request sent', res === 'sent' ? 'They’ll get a notification.' : undefined);
      load();
    } catch (e) {
      Alert.alert('Could not add', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const act = async (fn: () => Promise<void>) => {
    try {
      await fn();
      load();
    } catch (e) {
      Alert.alert('Something went wrong', String(e));
    }
  };

  function manage(f: Friend) {
    const name = f.display_name || 'this person';
    Alert.alert(name, undefined, [
      { text: 'Remove friend', onPress: () => act(() => removeFriend(f.user_id)) },
      {
        text: 'Block',
        style: 'destructive',
        onPress: () =>
          Alert.alert(`Block ${name}?`, 'They won’t be able to add you or invite you.', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Block', style: 'destructive', onPress: () => act(() => blockUser(f.user_id)) },
          ]),
      },
      { text: 'Report', onPress: () => router.push({ pathname: '/report', params: { type: 'user', id: f.user_id, name } }) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }

  const incoming = friends.filter((f) => f.status === 'pending' && f.incoming);
  const outgoing = friends.filter((f) => f.status === 'pending' && !f.incoming);
  const accepted = friends.filter((f) => f.status === 'accepted');

  return (
    <Screen underHeader>
      <Card>
        <ThemedText type="small" themeColor="textSecondary">
          Your friend code
        </ThemedText>
        <Row>
          <ThemedText style={{ flex: 1, fontSize: 28, lineHeight: 34, fontWeight: '800', letterSpacing: 3 }}>{code ?? '········'}</ThemedText>
          <Pressable hitSlop={8} disabled={!code} onPress={() => code && Clipboard.setStringAsync(code)} accessibilityLabel="Copy code">
            <Ionicons name="copy-outline" size={22} color={t.accentInk} />
          </Pressable>
          <Pressable
            hitSlop={8}
            disabled={!code}
            onPress={() => code && Share.share({ message: `Add me on Eeny Meeny so we can plan stuff! My friend code is ${code}\n${friendDeepLink(code)}` })}
            accessibilityLabel="Share code">
            <Ionicons name="share-outline" size={22} color={t.accentInk} />
          </Pressable>
        </Row>
      </Card>

      <Section title="Add a friend">
        <Row>
          <Field style={{ flex: 1, letterSpacing: 2 }} value={input} onChangeText={setInput} placeholder="Their friend code" autoCapitalize="characters" maxLength={8} />
          <Button label="Add" onPress={add} loading={busy} disabled={input.trim().length < 8} />
        </Row>
      </Section>

      {incoming.length ? (
        <Section title={`Requests (${incoming.length})`}>
          {incoming.map((f) => (
            <Card key={f.user_id}>
              <Row>
                <ThemedText type="smallBold" style={{ flex: 1 }}>
                  {f.display_name || 'Someone'}
                </ThemedText>
                <Button label="Decline" variant="ghost" onPress={() => act(() => respondFriend(f.user_id, false))} />
                <Button label="Accept" onPress={() => act(() => respondFriend(f.user_id, true))} />
              </Row>
            </Card>
          ))}
        </Section>
      ) : null}

      <Section title={`Friends (${accepted.length})`}>
        {accepted.length ? (
          accepted.map((f) => (
            <Card key={f.user_id} onPress={() => manage(f)}>
              <Row>
                <Ionicons name="person-circle" size={28} color={t.accentInk} />
                <ThemedText type="smallBold" style={{ flex: 1 }}>
                  {f.display_name || 'Someone'}
                </ThemedText>
                <Ionicons name="ellipsis-horizontal" size={18} color={t.textSecondary} />
              </Row>
            </Card>
          ))
        ) : (
          <Empty mo="shrugging" title="No friends yet" body="Share your code, or add theirs. Then you can invite each other to dates and hangouts." />
        )}
      </Section>

      {outgoing.length ? (
        <Section title="Waiting on them">
          {outgoing.map((f) => (
            <Row key={f.user_id}>
              <ThemedText style={{ flex: 1 }}>{f.display_name || 'Someone'}</ThemedText>
              <Button label="Cancel" variant="ghost" onPress={() => act(() => removeFriend(f.user_id))} />
            </Row>
          ))}
        </Section>
      ) : null}
      <View />
    </Screen>
  );
}
