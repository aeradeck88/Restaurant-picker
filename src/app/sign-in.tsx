import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, TextInput, View } from 'react-native';

import { Mo } from '@/components/mo';
import { ThemedText } from '@/components/themed-text';
import { Button, Screen } from '@/components/ui';
import { Display, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { supabase, supabaseConfigured } from '@/lib/supabase';

// Email one-time code sign-in: no passwords, no deep links needed.
export default function SignIn() {
  const t = useTheme();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const input = [styles.input, { backgroundColor: t.backgroundElement, color: t.text, borderColor: t.border }];

  async function sendCode() {
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true } });
    setBusy(false);
    if (error) setError(error.message);
    else setSent(true);
  }

  async function verify() {
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' });
    setBusy(false);
    if (error) setError(error.message);
  }

  return (
    <Screen scroll={false}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.wrap}>
        <View style={{ gap: Spacing.one }}>
          <Mo pose="pointing" size={170} motion="bob" style={{ alignSelf: 'flex-start' }} />
          <ThemedText style={styles.title}>Eeny Meeny</ThemedText>
          <ThemedText themeColor="textSecondary">Where to eat, what to do, and date night, picked for you.</ThemedText>
        </View>

        {!supabaseConfigured ? (
          <ThemedText style={{ color: t.accentInk }}>
            Supabase isn’t configured. Copy .env.example to .env and fill in your project URL and publishable key.
          </ThemedText>
        ) : !sent ? (
          <View style={{ gap: Spacing.two }}>
            <TextInput
              style={input}
              placeholder="you@email.com"
              placeholderTextColor={t.textSecondary}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
              onSubmitEditing={sendCode}
            />
            <Button label="Email me a code" icon="mail" onPress={sendCode} loading={busy} disabled={!email.includes('@')} />
          </View>
        ) : (
          <View style={{ gap: Spacing.two }}>
            <ThemedText type="small" themeColor="textSecondary">
              Enter the code sent to {email}.
            </ThemedText>
            <TextInput
              style={[input, { letterSpacing: 6, fontSize: 22, textAlign: 'center' }]}
              placeholder="123456"
              placeholderTextColor={t.textSecondary}
              keyboardType="number-pad"
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              maxLength={8}
              value={code}
              onChangeText={setCode}
              onSubmitEditing={verify}
            />
            <Button label="Sign in" onPress={verify} loading={busy} disabled={code.length < 6} />
            <Button label="Use a different email" variant="ghost" onPress={() => setSent(false)} />
          </View>
        )}

        {error ? <ThemedText style={{ color: '#D93A2B' }}>{error}</ThemedText> : null}
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'center', gap: Spacing.five, maxWidth: 480, width: '100%', alignSelf: 'center' },
  title: { fontSize: 44, lineHeight: 48, fontFamily: Display.extraBold },
  input: { borderWidth: 1, borderRadius: 14, paddingHorizontal: Spacing.three, paddingVertical: 14, fontSize: 17 },
});
