import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { Button, Empty } from '@/components/ui';
import { addFriend } from '@/lib/social';

/** Opened from a shared link: eenymeeny://friend/CODE */
export default function AddFromLink() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    addFriend(code)
      .then((r) => setMsg(r === 'accepted' ? 'You’re friends now!' : r === 'already' ? 'You’re already friends.' : 'Friend request sent.'))
      .catch((e) => setMsg(e instanceof Error ? e.message : String(e)));
  }, [code]);
  return (
    <Empty
      mo={msg ? 'celebrating' : 'spinning'}
      title={msg ?? 'Adding…'}
      action={msg ? <Button label="See friends" onPress={() => router.replace('/friends')} /> : undefined}
    />
  );
}
