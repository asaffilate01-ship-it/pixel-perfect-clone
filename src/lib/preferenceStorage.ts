export const GUEST_PREFERENCE_KEY = "fz.quizPrefs";
export function preferenceStorageKey(userId: string | null) {
  return userId ? `${GUEST_PREFERENCE_KEY}.account.${userId}` : GUEST_PREFERENCE_KEY;
}

export type PreferenceSave = "account" | "device" | "session";
export function preferenceSaveStatus(localStored: boolean, accountStored: boolean): PreferenceSave {
  return accountStored ? "account" : localStored ? "device" : "session";
}

/** An earlier remote response cannot overwrite a preference edited in the meantime. */
export function canApplyRemotePreference(loadRevision: number, currentRevision: number, cancelled: boolean) {
  return !cancelled && loadRevision === currentRevision;
}
