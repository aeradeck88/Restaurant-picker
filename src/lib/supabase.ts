import 'react-native-url-polyfill/auto';
import 'expo-sqlite/localStorage/install';

import { createClient } from '@supabase/supabase-js';

// Publishable values: safe to ship in the app (row level security protects the data).
// .env (EXPO_PUBLIC_*) overrides these, e.g. to point at a staging project.
const url = process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://zgvficdornerygvpqxdw.supabase.co';
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_RcEnRYU-1yhL_0EE6zrZsQ_kgcDsFqA';

export const supabaseConfigured = Boolean(url && key);

export const supabase = createClient(url, key, {
  auth: {
    storage: localStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});
