import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  Copy,
  FileText,
  Loader2,
  MessageSquare,
  Sparkles,
  AlertCircle,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import {
  createUserConnection,
  createUserFollowup,
  createUserInteraction,
  createUserMeeting,
  fetchUserConnection,
  fetchUserMeeting,
  updateUserMeeting,
} from "@/services/dataServices";
import {
  generateFollowUpDraft,
  generateMeetingBrief,
  type MeetingFollowUp,
  type MeetingPrepBrief,
} from "@/services/meetingPrepService";

export const Route = createFileRoute("/_authenticated/prep")({
  validateSearch: (search: Record<string, unknown>) => ({
    meetingId: typeof search["meetingId"] === "string" ? search["meetingId"] : undefined,
    connectionId: typeof search["connectionId"] === "string" ? search["connectionId"] : undefined,
    tab: search["tab"] === "followup" ? ("followup" as const) : ("brief" as const),
  }),
  head: () => ({
    meta: [
      { title: "Call Prep & Follow-Up — ColdConnect" },
      {
        name: "description",
        content: "Prepare a focused 1-page coffee chat brief and draft a crisp post-call follow-up.",
      },
    ],
  }),
  component: PrepPage,
});

const GOAL_OPTIONS = [
  "Explore their role & day-to-day",
  "Alumni advice & career path",
  "Learn what skills matter most",
  "Ask a specific question",
  "Build toward a referral later",
];

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="inline-flex items-center gap-1.5 rounded-xl border border-surface-variant bg-surface-container-lowest px-3 py-1.5 text-xs font-medium text-on-surface hover:border-primary hover:text-primary transition-colors"
    >
      {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
      {copied ? "Copied" : label}
    </button>
  );
}

function PrepPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const userId = user?.uid;

  const [tab, setTab] = useState<"brief" | "followup">(search.tab === "followup" ? "followup" : "brief");
  const [loadingExisting, setLoadingExisting] = useState(false);

  // Brief inputs
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [company, setCompany] = useState("");
  const [linkedinUrl, setLinkedinUrl] = useState("");
  const [bioText, setBioText] = useState("");
  const [goal, setGoal] = useState<string>(GOAL_OPTIONS[0] ?? "Explore their role & day-to-day");
  const [scheduledAt, setScheduledAt] = useState("");

  // Brief output
  const [brief, setBrief] = useState<MeetingPrepBrief | null>(null);
  const [briefWarning, setBriefWarning] = useState<string | null>(null);
  const [briefError, setBriefError] = useState<string | null>(null);
  const [generatingBrief, setGeneratingBrief] = useState(false);
  const [savingCall, setSavingCall] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // Follow-up inputs & output
  const [roughNotes, setRoughNotes] = useState("");
  const [followUp, setFollowUp] = useState<MeetingFollowUp | null>(null);
  const [followUpDraftEdit, setFollowUpDraftEdit] = useState("");
  const [followUpSubjectEdit, setFollowUpSubjectEdit] = useState("");
  const [followUpWarning, setFollowUpWarning] = useState<string | null>(null);
  const [followUpError, setFollowUpError] = useState<string | null>(null);
  const [generatingFollowUp, setGeneratingFollowUp] = useState(false);
  const [savingFollowUp, setSavingFollowUp] = useState(false);
  const [reminderDate, setReminderDate] = useState("");

  // Existing IDs
  const [meetingId, setMeetingId] = useState<string | undefined>(search.meetingId);
  const [connectionId, setConnectionId] = useState<string | undefined>(search.connectionId);

  useEffect(() => {
    setTab(search.tab === "followup" ? "followup" : "brief");
  }, [search.tab]);

  useEffect(() => {
    if (!userId || (!search.meetingId && !search.connectionId)) return;
    let active = true;
    setLoadingExisting(true);

    Promise.all([
      search.meetingId ? fetchUserMeeting(userId, search.meetingId) : Promise.resolve(null),
      search.connectionId ? fetchUserConnection(userId, search.connectionId) : Promise.resolve(null),
    ])
      .then(([meeting, conn]) => {
        if (!active) return;
        if (meeting) {
          setMeetingId(meeting.id);
          setName((prev) => prev || meeting.connectionName || meeting.title || "");
          setRole((prev) => prev || meeting.connectionRole || "");
          setCompany((prev) => prev || meeting.connectionCompany || "");
          setGoal((prev) => meeting.purpose || prev);
          if (meeting.scheduledAt) {
            const d = new Date(meeting.scheduledAt);
            if (Number.isFinite(d.valueOf())) {
              setScheduledAt(d.toISOString().slice(0, 16));
            }
          }
          if (meeting.connectionId) setConnectionId(meeting.connectionId);
        }
        if (conn) {
          setConnectionId(conn.id);
          setName((prev) => prev || conn.name || "");
          setRole((prev) => prev || conn.role || "");
          setCompany((prev) => prev || conn.company || "");
          setLinkedinUrl((prev) => prev || conn.linkedinURL || conn.linkedinUrl || "");
          setBioText((prev) => prev || (typeof conn.notes === "string" ? conn.notes : ""));
          if (typeof conn.meetingPurpose === "string" && conn.meetingPurpose.trim()) {
            setGoal(conn.meetingPurpose);
          }
        }
      })
      .finally(() => {
        if (active) setLoadingExisting(false);
      });

    return () => {
      active = false;
    };
  }, [userId, search.meetingId, search.connectionId]);

  const userSummary = [profile?.fullName, profile?.headline, profile?.about]
    .filter(Boolean)
    .join(" — ")
    .slice(0, 320);

  async function handleGenerateBrief(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setBriefError("Add the person's name to generate a brief.");
      return;
    }
    setBriefError(null);
    setBriefWarning(null);
    setSavedNotice(null);
    setGeneratingBrief(true);
    try {
      const result = await generateMeetingBrief({
        name: name.trim(),
        role: role.trim(),
        company: company.trim(),
        linkedinUrl: linkedinUrl.trim(),
        bioText: bioText.trim(),
        goal,
        userSummary,
      });
      setBrief(result.brief);
      if (result.warning) setBriefWarning(result.warning);
    } catch (err) {
      setBriefError(
        err instanceof Error ? err.message : "Could not generate brief. Try again.",
      );
    } finally {
      setGeneratingBrief(false);
    }
  }

  async function handleSaveCall() {
    if (!userId || !name.trim()) return;
    setSavingCall(true);
    setBriefError(null);
    setSavedNotice(null);
    try {
      let targetConnId = connectionId;
      if (!targetConnId) {
        const created = await createUserConnection(userId, {
          name: name.trim(),
          ...(role.trim() ? { role: role.trim() } : {}),
          ...(company.trim() ? { company: company.trim() } : {}),
          ...(linkedinUrl.trim() ? { linkedinURL: linkedinUrl.trim() } : {}),
          ...(bioText.trim() ? { notes: bioText.trim() } : {}),
          meetingPurpose: goal,
          relationshipStatus: "new",
          researchStatus: bioText.trim() ? "completed" : "not_started",
        });
        targetConnId = created.id;
        setConnectionId(targetConnId);
      }

      const isoDate = scheduledAt
        ? new Date(scheduledAt).toISOString()
        : new Date(Date.now() + 86_400_000).toISOString();

      if (meetingId) {
        await updateUserMeeting(userId, meetingId, {
          connectionId: targetConnId,
          connectionName: name.trim(),
          ...(role.trim() ? { connectionRole: role.trim() } : {}),
          ...(company.trim() ? { connectionCompany: company.trim() } : {}),
          title: `Coffee chat with ${name.trim()}`,
          scheduledAt: isoDate,
          purpose: goal,
          preparationScore: brief ? 100 : 50,
          notes: brief
            ? `${brief.introScript}\n\nQuestions:\n${brief.questions.map((q) => `- ${q.question}`).join("\n")}`
            : bioText.trim(),
        });
      } else {
        const newMeetingId = await createUserMeeting(userId, {
          connectionId: targetConnId,
          connectionName: name.trim(),
          ...(role.trim() ? { connectionRole: role.trim() } : {}),
          ...(company.trim() ? { connectionCompany: company.trim() } : {}),
          title: `Coffee chat with ${name.trim()}`,
          scheduledAt: isoDate,
          purpose: goal,
          status: "upcoming",
          preparationScore: brief ? 100 : 50,
          notes: brief
            ? `${brief.introScript}\n\nQuestions:\n${brief.questions.map((q) => `- ${q.question}`).join("\n")}`
            : bioText.trim(),
        });
        setMeetingId(newMeetingId);
      }
      setSavedNotice("Saved to Today. You're ready for the call.");
    } catch (err) {
      setBriefError(err instanceof Error ? err.message : "Could not save this call.");
    } finally {
      setSavingCall(false);
    }
  }

  async function handleGenerateFollowUp(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setFollowUpError("Add the person's name first (on the Before the call tab or above).");
      return;
    }
    if (!roughNotes.trim()) {
      setFollowUpError("Jot down 2–3 quick notes from the call so the draft stays specific.");
      return;
    }
    setFollowUpError(null);
    setFollowUpWarning(null);
    setSavedNotice(null);
    setGeneratingFollowUp(true);
    try {
      const result = await generateFollowUpDraft({
        contactName: name.trim(),
        goal,
        roughNotes: roughNotes.trim(),
        userName: profile?.fullName || user?.displayName || "",
        userRole: profile?.headline || "",
      });
      setFollowUp(result.followUp);
      setFollowUpSubjectEdit(result.followUp.subjectLine);
      setFollowUpDraftEdit(result.followUp.followUpDraft);
      if (result.warning) setFollowUpWarning(result.warning);
    } catch (err) {
      setFollowUpError(
        err instanceof Error ? err.message : "Could not draft follow-up. Try again.",
      );
    } finally {
      setGeneratingFollowUp(false);
    }
  }

  async function handleSaveFollowUp() {
    if (!userId || !name.trim()) return;
    setSavingFollowUp(true);
    setFollowUpError(null);
    try {
      let targetConnId = connectionId;
      if (!targetConnId) {
        const created = await createUserConnection(userId, {
          name: name.trim(),
          ...(role.trim() ? { role: role.trim() } : {}),
          ...(company.trim() ? { company: company.trim() } : {}),
          ...(linkedinUrl.trim() ? { linkedinURL: linkedinUrl.trim() } : {}),
          meetingPurpose: goal,
          relationshipStatus: "met",
        });
        targetConnId = created.id;
        setConnectionId(targetConnId);
      }

      if (meetingId) {
        await updateUserMeeting(userId, meetingId, {
          status: "completed",
          notes: roughNotes.trim(),
        });
      }

      await createUserInteraction(userId, {
        connectionId: targetConnId,
        type: "meeting",
        channel: "Coffee chat",
        notes: roughNotes.trim(),
        occurredAt: new Date().toISOString(),
      });

      await createUserFollowup(userId, {
        connectionId: targetConnId,
        channel: "email",
        message: followUpDraftEdit.trim() || roughNotes.trim(),
        status: "draft",
        scheduledAt: reminderDate
          ? new Date(reminderDate).toISOString()
          : new Date().toISOString(),
      });

      setSavedNotice("Follow-up and call takeaways saved.");
      setTimeout(() => navigate({ to: "/" }), 900);
    } catch (err) {
      setFollowUpError(err instanceof Error ? err.message : "Could not save follow-up.");
    } finally {
      setSavingFollowUp(false);
    }
  }

  const inputClass =
    "w-full rounded-xl bg-surface-container-lowest border border-surface-variant px-3.5 py-2.5 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:border-primary transition-colors";

  return (
    <main className="w-full max-w-4xl mx-auto px-container-padding py-8 pb-24 flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm text-on-surface-variant hover:text-primary transition-colors"
          >
            <ArrowLeft size={16} aria-hidden="true" /> Today
          </Link>
          <span className="text-outline">/</span>
          <h1 className="font-display text-headline-md font-bold text-on-surface">
            {name.trim() ? name.trim() : "New call"}
          </h1>
        </div>

        <div className="inline-flex rounded-xl border border-surface-variant bg-surface-container-low p-1">
          <button
            type="button"
            onClick={() => setTab("brief")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors ${
              tab === "brief"
                ? "bg-primary-container text-white"
                : "text-on-surface-variant hover:text-on-surface"
            }`}
          >
            <FileText size={15} aria-hidden="true" /> Before the call
          </button>
          <button
            type="button"
            onClick={() => setTab("followup")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors ${
              tab === "followup"
                ? "bg-primary-container text-white"
                : "text-on-surface-variant hover:text-on-surface"
            }`}
          >
            <MessageSquare size={15} aria-hidden="true" /> After the call
          </button>
        </div>
      </div>

      {loadingExisting && (
        <p className="text-sm text-on-surface-variant flex items-center gap-2">
          <Loader2 size={15} className="animate-spin" aria-hidden="true" /> Loading call details…
        </p>
      )}

      {savedNotice && (
        <div
          role="status"
          className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300 flex items-center gap-2"
        >
          <Check size={16} aria-hidden="true" /> {savedNotice}
        </div>
      )}

      {tab === "brief" ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleGenerateBrief}
            className="lg:col-span-5 rounded-2xl border border-surface-variant bg-surface-container-lowest p-5 flex flex-col gap-4"
          >
            <h2 className="font-headline-sm text-lg font-semibold text-on-surface">
              Who are you meeting?
            </h2>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="prep-name" className="text-xs font-medium text-on-surface-variant">
                Full name *
              </label>
              <input
                id="prep-name"
                className={inputClass}
                required
                placeholder="e.g., Priya Nair"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="prep-role" className="text-xs font-medium text-on-surface-variant">
                  Role
                </label>
                <input
                  id="prep-role"
                  className={inputClass}
                  placeholder="Product Manager"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="prep-company"
                  className="text-xs font-medium text-on-surface-variant"
                >
                  Company
                </label>
                <input
                  id="prep-company"
                  className={inputClass}
                  placeholder="Stripe"
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="prep-goal" className="text-xs font-medium text-on-surface-variant">
                Call goal
              </label>
              <select
                id="prep-goal"
                className={inputClass}
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
              >
                {GOAL_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="prep-bio" className="text-xs font-medium text-on-surface-variant">
                Paste LinkedIn About / bio (best results, instant)
              </label>
              <textarea
                id="prep-bio"
                rows={4}
                className={inputClass}
                placeholder="Copy-paste their LinkedIn About section, headline, or any article snippet. Never fails, zero scraping wait."
                value={bioText}
                onChange={(e) => setBioText(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="prep-linkedin"
                className="text-xs font-medium text-on-surface-variant"
              >
                LinkedIn URL (optional)
              </label>
              <input
                id="prep-linkedin"
                type="url"
                className={inputClass}
                placeholder="https://linkedin.com/in/..."
                value={linkedinUrl}
                onChange={(e) => setLinkedinUrl(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="prep-date" className="text-xs font-medium text-on-surface-variant">
                Call date & time (optional)
              </label>
              <input
                id="prep-date"
                type="datetime-local"
                className={inputClass}
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
              />
            </div>

            {briefError && (
              <p
                role="alert"
                className="rounded-xl bg-error/10 px-3 py-2 text-xs text-error flex items-start gap-2"
              >
                <AlertCircle size={15} className="shrink-0 mt-0.5" aria-hidden="true" />
                {briefError}
              </p>
            )}

            <div className="flex flex-col gap-2 pt-1">
              <button
                type="submit"
                disabled={generatingBrief}
                className="w-full h-11 rounded-xl bg-primary-container text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-60 transition-opacity"
              >
                {generatingBrief ? (
                  <>
                    <Loader2 size={16} className="animate-spin" aria-hidden="true" /> Building
                    brief…
                  </>
                ) : (
                  <>
                    <Sparkles size={16} aria-hidden="true" /> Generate 1-page brief
                  </>
                )}
              </button>
              <button
                type="button"
                disabled={savingCall || !name.trim()}
                onClick={handleSaveCall}
                className="w-full h-10 rounded-xl border border-surface-variant text-sm font-medium text-on-surface hover:border-primary hover:text-primary disabled:opacity-50 inline-flex items-center justify-center gap-2 transition-colors"
              >
                <CalendarDays size={15} aria-hidden="true" />
                {savingCall ? "Saving…" : "Save call to Today"}
              </button>
            </div>
          </form>

          <section className="lg:col-span-7 flex flex-col gap-4">
            {briefWarning && (
              <p className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-300">
                {briefWarning}
              </p>
            )}

            {!brief ? (
              <div className="rounded-2xl border border-dashed border-surface-variant bg-surface-container-low p-10 text-center flex flex-col items-center gap-3">
                <FileText size={28} className="text-outline" aria-hidden="true" />
                <h2 className="text-base font-semibold text-on-surface">
                  Your 1-page prep brief appears here
                </h2>
                <p className="text-sm text-on-surface-variant max-w-md">
                  Get a verified snapshot, a 2-sentence intro tailored to your goal, 5 sharp
                  questions, and what not to ask—in under 60 seconds.
                </p>
              </div>
            ) : (
              <>
                <div className="rounded-2xl border border-surface-variant bg-surface-container-lowest p-5 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold uppercase tracking-wider text-outline">
                      1. Snapshot
                    </h2>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        brief.snapshot.contextQuality === "rich"
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          : brief.snapshot.contextQuality === "partial"
                            ? "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                            : "bg-surface-container-high text-on-surface-variant"
                      }`}
                    >
                      {brief.snapshot.contextQuality === "rich"
                        ? "Grounded in bio"
                        : brief.snapshot.contextQuality === "partial"
                          ? "Partial context"
                          : "Needs bio paste"}
                    </span>
                  </div>
                  <p className="text-sm leading-relaxed text-on-surface">
                    {brief.snapshot.summary}
                  </p>
                  {brief.snapshot.verifiedContext.length > 0 && (
                    <ul className="list-disc pl-5 text-xs text-on-surface-variant space-y-1">
                      {brief.snapshot.verifiedContext.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  )}
                  {brief.needsMoreContext && (
                    <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-500/10 rounded-lg px-3 py-2">
                      Tip: paste their LinkedIn “About” text on the left and regenerate for sharper,
                      person-specific questions.
                    </p>
                  )}
                </div>

                <div className="rounded-2xl border border-surface-variant bg-surface-container-lowest p-5 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold uppercase tracking-wider text-outline">
                      2. Your 2-sentence intro
                    </h2>
                    <CopyButton text={brief.introScript} label="Copy intro" />
                  </div>
                  <p className="text-sm leading-relaxed text-on-surface">{brief.introScript}</p>
                </div>

                <div className="rounded-2xl border border-surface-variant bg-surface-container-lowest p-5 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold uppercase tracking-wider text-outline">
                      3. 5 smart questions
                    </h2>
                    <CopyButton
                      text={brief.questions.map((q, i) => `${i + 1}. ${q.question}`).join("\n")}
                      label="Copy questions"
                    />
                  </div>
                  <ol className="flex flex-col gap-3">
                    {brief.questions.map((q, idx) => (
                      <li
                        key={idx}
                        className="rounded-xl bg-surface-container-low px-4 py-3 flex flex-col gap-1"
                      >
                        <p className="text-sm font-medium text-on-surface">
                          {idx + 1}. {q.question}
                        </p>
                        {q.why && <p className="text-xs text-on-surface-variant">{q.why}</p>}
                      </li>
                    ))}
                  </ol>
                </div>

                {brief.watchOuts.length > 0 && (
                  <div className="rounded-2xl border border-surface-variant bg-surface-container-lowest p-5 flex flex-col gap-2">
                    <h2 className="text-sm font-semibold uppercase tracking-wider text-outline">
                      4. Watch-outs
                    </h2>
                    <ul className="list-disc pl-5 text-sm text-on-surface-variant space-y-1">
                      {brief.watchOuts.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleGenerateFollowUp}
            className="lg:col-span-5 rounded-2xl border border-surface-variant bg-surface-container-lowest p-5 flex flex-col gap-4"
          >
            <h2 className="font-headline-sm text-lg font-semibold text-on-surface">
              How did the call go?
            </h2>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="fu-name" className="text-xs font-medium text-on-surface-variant">
                Person name *
              </label>
              <input
                id="fu-name"
                className={inputClass}
                required
                placeholder="e.g., Priya Nair"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="fu-notes" className="text-xs font-medium text-on-surface-variant">
                2–3 rough notes from the call *
              </label>
              <textarea
                id="fu-notes"
                rows={6}
                required
                className={inputClass}
                placeholder={
                  "- Said SQL + experimentation mattered most when moving into PM\n- Recommended reading Reforge's retention essay\n- Open to reviewing my portfolio in 2 weeks"
                }
                value={roughNotes}
                onChange={(e) => setRoughNotes(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="fu-reminder" className="text-xs font-medium text-on-surface-variant">
                Next-step reminder date (optional)
              </label>
              <input
                id="fu-reminder"
                type="date"
                className={inputClass}
                value={reminderDate}
                onChange={(e) => setReminderDate(e.target.value)}
              />
            </div>

            {followUpError && (
              <p
                role="alert"
                className="rounded-xl bg-error/10 px-3 py-2 text-xs text-error flex items-start gap-2"
              >
                <AlertCircle size={15} className="shrink-0 mt-0.5" aria-hidden="true" />
                {followUpError}
              </p>
            )}

            <button
              type="submit"
              disabled={generatingFollowUp}
              className="w-full h-11 rounded-xl bg-primary-container text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-60 transition-opacity"
            >
              {generatingFollowUp ? (
                <>
                  <Loader2 size={16} className="animate-spin" aria-hidden="true" /> Drafting…
                </>
              ) : (
                <>
                  <Sparkles size={16} aria-hidden="true" /> Draft follow-up
                </>
              )}
            </button>
          </form>

          <section className="lg:col-span-7 flex flex-col gap-4">
            {followUpWarning && (
              <p className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-300">
                {followUpWarning}
              </p>
            )}

            {!followUp ? (
              <div className="rounded-2xl border border-dashed border-surface-variant bg-surface-container-low p-10 text-center flex flex-col items-center gap-3">
                <MessageSquare size={28} className="text-outline" aria-hidden="true" />
                <h2 className="text-base font-semibold text-on-surface">
                  Your follow-up draft appears here
                </h2>
                <p className="text-sm text-on-surface-variant max-w-md">
                  Turn rough bullet notes into a short, human thank-you email, key takeaways, and
                  one clear next step—ready to send in 30 seconds.
                </p>
              </div>
            ) : (
              <>
                <div className="rounded-2xl border border-surface-variant bg-surface-container-lowest p-5 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold uppercase tracking-wider text-outline">
                      Ready-to-send follow-up
                    </h2>
                    <CopyButton
                      text={`Subject: ${followUpSubjectEdit}\n\n${followUpDraftEdit}`}
                      label="Copy draft"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="fu-subject"
                      className="text-xs font-medium text-on-surface-variant"
                    >
                      Subject
                    </label>
                    <input
                      id="fu-subject"
                      className={inputClass}
                      value={followUpSubjectEdit}
                      onChange={(e) => setFollowUpSubjectEdit(e.target.value)}
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="fu-body" className="text-xs font-medium text-on-surface-variant">
                      Message (editable)
                    </label>
                    <textarea
                      id="fu-body"
                      rows={6}
                      className={inputClass}
                      value={followUpDraftEdit}
                      onChange={(e) => setFollowUpDraftEdit(e.target.value)}
                    />
                  </div>
                </div>

                <div className="rounded-2xl border border-surface-variant bg-surface-container-lowest p-5 flex flex-col gap-3">
                  <h2 className="text-sm font-semibold uppercase tracking-wider text-outline">
                    Saved takeaways
                  </h2>
                  <ul className="list-disc pl-5 text-sm text-on-surface space-y-1">
                    {followUp.takeaways.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                  {followUp.suggestedNextStep && (
                    <p className="rounded-xl bg-surface-container-low px-3.5 py-2.5 text-sm text-on-surface">
                      <strong>Next step:</strong> {followUp.suggestedNextStep}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  disabled={savingFollowUp}
                  onClick={handleSaveFollowUp}
                  className="w-full h-11 rounded-xl bg-primary-container text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-60 transition-opacity"
                >
                  <Check size={16} aria-hidden="true" />
                  {savingFollowUp ? "Saving…" : "Save follow-up & mark call done"}
                </button>
              </>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
