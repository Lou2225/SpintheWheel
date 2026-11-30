import { del, get, set } from "idb-keyval";

const DRAFT_KEY_PREFIX = "stw_entry_draft:";
/** 24-hour TTL for offline form drafts (`GEMINI.md` §4 #13) */
export const OFFLINE_DRAFT_TTL_MS = 24 * 60 * 60 * 1000;

export interface OfflineEntryDraft {
  inviteCode: string;
  displayName: string;
  gcashNumber: string;
  guardianName?: string;
  consentGiven: boolean;
  savedAtMs: number;
}

/**
 * Checks whether a stored offline draft has expired according to the 24-hour TTL rule.
 */
export function isOfflineDraftExpired(savedAtMs: number, nowMs = Date.now()): boolean {
  return nowMs - savedAtMs >= OFFLINE_DRAFT_TTL_MS;
}

/**
 * Saves an offline guest entry draft in IndexedDB keyed by invite code.
 */
export async function saveOfflineEntryDraft(
  draft: Omit<OfflineEntryDraft, "savedAtMs">,
): Promise<void> {
  const record: OfflineEntryDraft = {
    ...draft,
    savedAtMs: Date.now(),
  };
  await set(`${DRAFT_KEY_PREFIX}${draft.inviteCode}`, record);
}

/**
 * Loads an offline guest entry draft from IndexedDB, automatically purging it
 * if the 24-hour TTL has elapsed (`GEMINI.md` §4 #13).
 */
export async function loadOfflineEntryDraft(inviteCode: string): Promise<OfflineEntryDraft | null> {
  const key = `${DRAFT_KEY_PREFIX}${inviteCode}`;
  const draft = await get<OfflineEntryDraft>(key);
  if (!draft) {
    return null;
  }
  if (isOfflineDraftExpired(draft.savedAtMs)) {
    await del(key);
    return null;
  }
  return draft;
}

/**
 * Immediately deletes a guest's offline entry draft from IndexedDB
 * (called upon successful submission or when the user taps "Clear my saved details").
 */
export async function clearOfflineEntryDraft(inviteCode: string): Promise<void> {
  await del(`${DRAFT_KEY_PREFIX}${inviteCode}`);
}
