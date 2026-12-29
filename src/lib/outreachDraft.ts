function draftKey(userId: string, connectionId: string) {
  return `coldconnect:outreach-draft:${userId}:${connectionId}`;
}

export function readOutreachDraft(userId: string, connectionId: string) {
  try {
    return sessionStorage.getItem(draftKey(userId, connectionId));
  } catch {
    return null;
  }
}

export function saveOutreachDraft(userId: string, connectionId: string, draft: string) {
  try {
    sessionStorage.setItem(draftKey(userId, connectionId), draft);
  } catch {
    // The composer remains editable when browser storage is unavailable.
  }
}
