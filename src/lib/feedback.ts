import * as Device from 'expo-device';
import { Platform } from 'react-native';

import { APP_VERSION } from './config';
import { supabase } from './supabase';

export type FeedbackKind = 'question' | 'comment' | 'concern' | 'bug' | 'place' | 'group' | 'user';

/** Saves to the feedback table (view it in Supabase → Table Editor → feedback). */
export async function sendFeedback(f: {
  kind: FeedbackKind;
  message: string;
  reason?: string;
  targetId?: string;
  targetName?: string;
  contactEmail?: string;
}) {
  const { error } = await supabase.from('feedback').insert({
    kind: f.kind,
    message: f.message.trim().slice(0, 4000),
    reason: f.reason ?? null,
    target_id: f.targetId ?? null,
    target_name: f.targetName ?? null,
    contact_email: f.contactEmail?.trim() || null,
    app_version: APP_VERSION,
    device: `${Platform.OS} ${Platform.Version} · ${Device.modelName ?? 'unknown'}`,
  });
  if (error) throw error;
}
