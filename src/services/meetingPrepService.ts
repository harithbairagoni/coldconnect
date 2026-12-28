import { auth } from "@/lib/firebase";

export interface MeetingPrepBrief {
  snapshot: {
    summary: string;
    verifiedContext: string[];
    contextQuality: "rich" | "partial" | "minimal";
  };
  introScript: string;
  questions: Array<{ question: string; why: string }>;
  watchOuts: string[];
  needsMoreContext: boolean;
}

export interface MeetingFollowUp {
  subjectLine: string;
  followUpDraft: string;
  takeaways: string[];
  suggestedNextStep: string;
}

export async function generateMeetingBrief(params: {
  name: string;
  role?: string;
  company?: string;
  linkedinUrl?: string;
  bioText?: string;
  goal: string;
  userSummary?: string;
}): Promise<{ brief: MeetingPrepBrief; source: "ai" | "template"; warning?: string }> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error("Please sign in to generate a prep brief.");

  const response = await fetch("/api/meeting-prep/brief", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(params),
    signal: AbortSignal.timeout(25_000),
  });

  const data = (await response.json()) as {
    success?: boolean;
    brief?: MeetingPrepBrief;
    source?: "ai" | "template";
    warning?: string;
    error?: string;
  };

  if (!response.ok || !data.success || !data.brief) {
    throw new Error(data.error || "Could not generate your prep brief. Please try again.");
  }

  return {
    brief: data.brief,
    source: data.source || "ai",
    ...(data.warning ? { warning: data.warning } : {}),
  };
}

export async function generateFollowUpDraft(params: {
  contactName: string;
  goal?: string;
  roughNotes: string;
  userName?: string;
  userRole?: string;
}): Promise<{ followUp: MeetingFollowUp; source: "ai" | "template"; warning?: string }> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error("Please sign in to draft a follow-up.");

  const response = await fetch("/api/meeting-prep/followup", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(params),
    signal: AbortSignal.timeout(25_000),
  });

  const data = (await response.json()) as {
    success?: boolean;
    followUp?: MeetingFollowUp;
    source?: "ai" | "template";
    warning?: string;
    error?: string;
  };

  if (!response.ok || !data.success || !data.followUp) {
    throw new Error(data.error || "Could not draft your follow-up. Please try again.");
  }

  return {
    followUp: data.followUp,
    source: data.source || "ai",
    ...(data.warning ? { warning: data.warning } : {}),
  };
}
