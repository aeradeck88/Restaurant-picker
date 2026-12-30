import Ionicons from '@expo/vector-icons/Ionicons';
import * as Linking from 'expo-linking';
import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, Chip, Field, Row, Screen, Section } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { APP_VERSION, LINKS, SUPPORT_EMAIL } from '@/lib/config';
import { sendFeedback, type FeedbackKind } from '@/lib/feedback';
import { useAuth } from '@/providers/auth';

const FAQ: { q: string; a: string }[] = [
  {
    q: 'How does Mo pick?',
    a: 'Surprise me is pure luck. Somewhere new skips places in your history. Old reliable picks from places you rated 4★+ or favorited. New, but my style scores places you haven’t tried by how close they are to what you’ve liked (and your taste quiz).',
  },
  {
    q: 'Where do places and events come from?',
    a: 'Restaurants and things to do come from Google Maps. Concerts, games and shows come from Ticketmaster. Hours, ratings and prices are theirs, so they can be out of date. Tap “Something wrong?” on a place to tell us.',
  },
  {
    q: 'Why do some prices have a “~”?',
    a: 'That’s an estimate. When Google has a real price range we show it; otherwise we use typical prices for that kind of place.',
  },
  {
    q: 'What are the DoorDash and dietary tags?',
    a: 'Other Eeny Meeny users vote yes or no on a place’s page. They’re community answers, not official info, so double-check allergies with the restaurant.',
  },
  {
    q: 'How do groups work?',
    a: 'Create a group, share the 6-letter code, and everyone who joins can vote on a shortlist or get a random pick. You can also send a date plan to a group to approve or swap.',
  },
  {
    q: 'Do you track my location?',
    a: 'Your location is only used for the search you’re running. We don’t save where you are. Places you log go into your private history so Mo can learn your taste.',
  },
  {
    q: 'Does Eeny Meeny make money from links?',
    a: 'Some ordering and ticket links (like DoorDash, Uber Eats, Fandango and tours) may earn us a small commission. It never costs you extra, and it never changes what Mo picks.',
  },
  {
    q: 'Why is there an ad?',
    a: 'The free version shows one small banner to keep the lights on. Eeny Meeny Plus removes it.',
  },
  {
    q: 'How do I delete my account?',
    a: 'Me → Delete account. It removes your profile, history, favorites, votes and groups you created, right away.',
  },
];

const KINDS: { id: FeedbackKind; label: string }[] = [
  { id: 'question', label: 'Question' },
  { id: 'comment', label: 'Comment' },
  { id: 'concern', label: 'Concern' },
  { id: 'bug', label: 'Bug' },
];

export default function Help() {
  const t = useTheme();
  const { session } = useAuth();
  const [open, setOpen] = useState<number | null>(null);
  const [kind, setKind] = useState<FeedbackKind>('question');
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState(session?.user.email ?? '');
  const [sending, setSending] = useState(false);

  async function send() {
    setSending(true);
    try {
      await sendFeedback({ kind, message, contactEmail: email });
      setMessage('');
      Alert.alert('Thanks!', kind === 'question' || kind === 'concern' ? 'We’ll get back to you by email.' : 'Mo appreciates it.');
    } catch (e) {
      Alert.alert('Could not send', `${String(e)}\n\nYou can also email ${SUPPORT_EMAIL}.`);
    } finally {
      setSending(false);
    }
  }

  return (
    <Screen underHeader>
      <Section title="FAQ">
        {FAQ.map((f, i) => (
          <Card key={f.q} onPress={() => setOpen(open === i ? null : i)}>
            <Row>
              <ThemedText type="smallBold" style={{ flex: 1 }}>
                {f.q}
              </ThemedText>
              <Ionicons name={open === i ? 'chevron-up' : 'chevron-down'} size={18} color={t.textSecondary} />
            </Row>
            {open === i ? <ThemedText themeColor="textSecondary">{f.a}</ThemedText> : null}
          </Card>
        ))}
      </Section>

      <Section title="Questions, comments & concerns">
        <Row wrap gap={6}>
          {KINDS.map((k) => (
            <Chip key={k.id} label={k.label} selected={kind === k.id} onPress={() => setKind(k.id)} />
          ))}
        </Row>
        <Field
          multiline
          value={message}
          onChangeText={setMessage}
          maxLength={4000}
          placeholder={kind === 'bug' ? 'What happened, and what did you expect?' : 'What’s on your mind?'}
        />
        <Field value={email} onChangeText={setEmail} placeholder="Email for a reply (optional)" keyboardType="email-address" autoCapitalize="none" />
        <Button label="Send" icon="send" onPress={send} loading={sending} disabled={message.trim().length < 3} />
        <ThemedText type="small" themeColor="textSecondary">
          Or email {SUPPORT_EMAIL}. We include your app version and phone model so we can fix bugs faster.
        </ThemedText>
      </Section>

      <Section title="Legal">
        <LinkRow label="Privacy policy" url={LINKS.privacy} />
        <LinkRow label="Terms of use" url={LINKS.terms} />
        <LinkRow label="Google Maps terms" url="https://maps.google.com/help/terms_maps/" />
        <LinkRow label="Google privacy policy" url="https://policies.google.com/privacy" />
      </Section>

      <ThemedText type="small" themeColor="textSecondary" style={{ textAlign: 'center' }}>
        Eeny Meeny {APP_VERSION} · made by The Squirrel’s Nest
      </ThemedText>
    </Screen>
  );
}

function LinkRow({ label, url }: { label: string; url: string }) {
  const t = useTheme();
  return (
    <Pressable onPress={() => Linking.openURL(url)} accessibilityRole="link">
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8 }}>
        <ThemedText style={{ flex: 1 }}>{label}</ThemedText>
        <Ionicons name="open-outline" size={18} color={t.textSecondary} />
      </View>
    </Pressable>
  );
}
