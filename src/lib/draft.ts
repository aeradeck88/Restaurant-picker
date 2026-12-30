import type { InviteKind } from './social';

/** Hand an invite draft from any screen to the invite composer without stuffing it into the URL. */
export type InviteDraft = { kind: InviteKind; title: string; payload: object; startsAt: Date | null };
let draft: InviteDraft | null = null;
export const setInviteDraft = (d: InviteDraft) => (draft = d);
export const peekInviteDraft = () => draft;
