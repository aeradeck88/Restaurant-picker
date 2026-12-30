import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Chip, Field, Row, Screen, Section } from '@/components/ui';
import { sendFeedback } from '@/lib/feedback';

type Target = 'place' | 'group' | 'user';

const REASONS: Record<Target, string[]> = {
  place: ['Permanently closed', 'Wrong hours', 'Wrong price', 'Wrong category', 'Not a real place', 'Tags are wrong', 'Other'],
  group: ['Offensive name', 'Spam', 'Harassment', 'Other'],
  user: ['Offensive name', 'Harassment', 'Spam', 'Other'],
};

/** Report a place, group or person. Opened with ?type=place&id=…&name=… */
export default function Report() {
  const { type = 'place', id, name } = useLocalSearchParams<{ type?: Target; id: string; name?: string }>();
  const [reason, setReason] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  async function send() {
    if (!reason) return;
    setSending(true);
    try {
      await sendFeedback({ kind: type, reason, message, targetId: id, targetName: name });
      Alert.alert('Thanks for flagging it', type === 'place' ? 'We’ll take a look.' : 'We review reports within 24 hours.');
      router.back();
    } catch (e) {
      Alert.alert('Could not send', String(e));
    } finally {
      setSending(false);
    }
  }

  return (
    <Screen underHeader>
      <ThemedText type="smallBold" style={{ fontSize: 18 }}>
        {type === 'place' ? 'Something wrong with' : 'Report'} {name ?? 'this'}
      </ThemedText>
      <Section title="What’s wrong?">
        <Row wrap gap={6}>
          {REASONS[type].map((r) => (
            <Chip key={r} label={r} selected={reason === r} onPress={() => setReason(r)} />
          ))}
        </Row>
      </Section>
      <Field multiline value={message} onChangeText={setMessage} maxLength={2000} placeholder="Anything else we should know? (optional)" />
      <Button label="Send report" icon="flag" onPress={send} loading={sending} disabled={!reason} />
    </Screen>
  );
}
