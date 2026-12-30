import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { registerForPush } from '@/lib/notify';
import { subscribeInbox, unreadCount } from '@/lib/social';
import { useAuth } from './auth';

const Ctx = createContext<{ unread: number; refresh: () => void }>({ unread: 0, refresh: () => {} });

/** Unread inbox count (live), and push registration once signed in. */
export function InboxProvider({ children }: { children: ReactNode }) {
  const { userId } = useAuth();
  const [unread, setUnread] = useState(0);
  const refresh = useCallback(() => {
    if (userId) unreadCount().then(setUnread).catch(() => {});
  }, [userId]);

  useEffect(() => {
    if (!userId) return setUnread(0);
    refresh();
    registerForPush().catch(() => {});
    const off = subscribeInbox(userId, refresh);
    const app = AppState.addEventListener('change', (s) => s === 'active' && refresh());
    return () => {
      off();
      app.remove();
    };
  }, [userId, refresh]);

  return <Ctx.Provider value={{ unread, refresh }}>{children}</Ctx.Provider>;
}

export const useInbox = () => useContext(Ctx);
