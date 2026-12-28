import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  MessageSquare,
  Plus,
  Trash2,
  Users,
} from "lucide-react";
import { useEffect, useState } from "react";
import { RemoveMeetingDialog } from "@/components/RemoveMeetingDialog";
import { useAuth } from "@/contexts/AuthContext";
import {
  fetchUserConnections,
  fetchUserFollowups,
  fetchUserMeetings,
  removeMeeting,
} from "@/services/dataServices";
import type { Connection, Followup, Meeting } from "@/types/models";

export const Route = createFileRoute("/_authenticated/")({
  head: () => ({
    meta: [
      { title: "Today — ColdConnect" },
      {
        name: "description",
        content: "Prepare for upcoming coffee chats and send crisp follow-ups after every call.",
      },
    ],
  }),
  component: HomePage,
});

const meetingDate = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

function HomePage() {
  const { user } = useAuth();
  const userId = user?.uid;
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [followups, setFollowups] = useState<Followup[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [reload, setReload] = useState(0);
  const [pendingRemoval, setPendingRemoval] = useState<Meeting | null>(null);
  const [isRemoving, setIsRemoving] = useState(false);
  const [removeError, setRemoveError] = useState("");

  useEffect(() => {
    if (!userId) return;
    let active = true;
    setStatus("loading");
    Promise.all([
      fetchUserMeetings(userId),
      fetchUserConnections(userId),
      fetchUserFollowups(userId),
    ])
      .then(([nextMeetings, nextConnections, nextFollowups]) => {
        if (!active) return;
        setMeetings(nextMeetings);
        setConnections(nextConnections);
        setFollowups(nextFollowups);
        setStatus("ready");
      })
      .catch(() => {
        if (active) setStatus("error");
      });
    return () => {
      active = false;
    };
  }, [userId, reload]);

  const upcoming = meetings.filter(
    ({ status }) => status === "upcoming" || status === "in_progress",
  );
  const needsFollowUp = meetings.filter(
    (m) => m.status === "completed" && !followups.some((f) => f.connectionId === m.connectionId),
  );
  const draftFollowUps = followups.filter((f) => f.status === "draft");

  async function handleRemoveMeeting() {
    if (!pendingRemoval?.id) return;
    setIsRemoving(true);
    setRemoveError("");
    try {
      await removeMeeting(pendingRemoval.id);
      setMeetings((items) => items.filter(({ id }) => id !== pendingRemoval.id));
      setPendingRemoval(null);
    } catch {
      setPendingRemoval(null);
      setRemoveError("Couldn’t remove the meeting. Try again.");
    } finally {
      setIsRemoving(false);
    }
  }

  return (
    <main className="cc-dashboard">
      <div className="cc-dashboard-top">
        <h1>Today</h1>
        <Link
          to="/prep"
          search={{ meetingId: undefined, connectionId: undefined, tab: "brief" }}
          className="cc-button cc-button-electric"
        >
          <Plus aria-hidden="true" size={18} /> <span>New call</span>
        </Link>
      </div>

      <section className="cc-hero mb-6" aria-labelledby="cc-hero-title">
        <div className="cc-hero-art" aria-hidden="true" />
        <div className="cc-hero-content">
          <p className="cc-overline">Coffee chat prep & follow-up</p>
          <h2 id="cc-hero-title">
            Show up prepared.
            <br />
            Follow up fast<span>.</span>
          </h2>
          <p className="cc-hero-description">
            Paste a bio or LinkedIn URL to get a grounded 1-page brief before your call—then turn
            2–3 rough notes into a crisp thank-you afterward.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/prep"
              search={{ meetingId: undefined, connectionId: undefined, tab: "brief" }}
              className="cc-button cc-button-electric"
            >
              <Plus aria-hidden="true" size={18} /> Prep a call
              <ArrowUpRight aria-hidden="true" size={17} />
            </Link>
            <Link
              to="/prep"
              search={{ meetingId: undefined, connectionId: undefined, tab: "followup" }}
              className="cc-button cc-button-outline"
            >
              <MessageSquare aria-hidden="true" size={16} /> Draft a follow-up
            </Link>
          </div>
        </div>
      </section>

      {status === "error" && (
        <div className="cc-dashboard-error" role="alert">
          Couldn’t load your calls.
          <button type="button" onClick={() => setReload((value) => value + 1)}>
            Retry
          </button>
        </div>
      )}

      <div className="cc-work-grid">
        <section className="cc-work-panel" aria-labelledby="cc-meetings-title">
          <div className="cc-panel-heading">
            <h2 id="cc-meetings-title">
              <CalendarDays aria-hidden="true" size={20} /> Upcoming calls
            </h2>
            <Link
              to="/prep"
              search={{ meetingId: undefined, connectionId: undefined, tab: "brief" }}
              className="cc-panel-link"
            >
              <Plus aria-hidden="true" size={15} /> Add call
            </Link>
          </div>
          {removeError && (
            <p className="cc-dashboard-error" role="alert">
              {removeError}
            </p>
          )}
          {status === "loading" ? (
            <p className="cc-empty" role="status">
              Loading calls…
            </p>
          ) : upcoming.length ? (
            <ul className="cc-work-list">
              {upcoming.map((meeting) => {
                const person = connections.find(({ id }) => id === meeting.connectionId);
                const date = meeting.scheduledAt ? new Date(meeting.scheduledAt) : null;
                return (
                  <li key={meeting.id}>
                    <Link
                      to="/prep"
                      search={{
                        meetingId: meeting.id,
                        connectionId: meeting.connectionId,
                        tab: "brief",
                      }}
                      className="cc-work-row"
                    >
                      <CalendarDays className="cc-row-icon" aria-hidden="true" size={18} />
                      <span>
                        <strong>
                          {meeting.connectionName || person?.name || meeting.title || "Call"}
                        </strong>
                        <small>
                          {date && Number.isFinite(date.valueOf())
                            ? meetingDate.format(date)
                            : "Time TBD"}
                          {meeting.purpose ? ` · ${meeting.purpose}` : ""}
                        </small>
                      </span>
                      <ArrowUpRight aria-hidden="true" size={17} />
                    </Link>
                    <button
                      type="button"
                      className="cc-icon-button"
                      aria-label="Remove call"
                      onClick={() => setPendingRemoval(meeting)}
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            status === "ready" && (
              <div className="cc-empty">
                <p>No upcoming calls yet.</p>
                <Link
                  to="/prep"
                  search={{ meetingId: undefined, connectionId: undefined, tab: "brief" }}
                  className="cc-panel-link"
                >
                  <Plus aria-hidden="true" size={16} /> Prepare your first call
                </Link>
              </div>
            )
          )}
        </section>

        <section className="cc-work-panel" aria-labelledby="cc-followups-title">
          <div className="cc-panel-heading">
            <h2 id="cc-followups-title">
              <MessageSquare aria-hidden="true" size={20} /> Follow-ups
            </h2>
            <Link
              to="/person"
              search={{ id: undefined, connectionId: undefined }}
              className="cc-panel-link"
            >
              <Users aria-hidden="true" size={15} /> People <ArrowRight aria-hidden="true" size={14} />
            </Link>
          </div>
          {status === "loading" ? (
            <p className="cc-empty" role="status">
              Loading follow-ups…
            </p>
          ) : needsFollowUp.length || draftFollowUps.length ? (
            <ul className="cc-work-list">
              {needsFollowUp.map((meeting) => (
                <li key={`pending-${meeting.id}`}>
                  <Link
                    to="/prep"
                    search={{
                      meetingId: meeting.id,
                      connectionId: meeting.connectionId,
                      tab: "followup",
                    }}
                    className="cc-work-row"
                  >
                    <MessageSquare className="cc-row-icon" aria-hidden="true" size={18} />
                    <span>
                      <strong>{meeting.connectionName || meeting.title || "Recent call"}</strong>
                      <small>Needs follow-up draft</small>
                    </span>
                    <ArrowUpRight aria-hidden="true" size={17} />
                  </Link>
                </li>
              ))}
              {draftFollowUps.slice(0, 4).map((item) => {
                const person = connections.find(({ id }) => id === item.connectionId);
                return (
                  <li key={`draft-${item.id}`}>
                    <Link
                      to="/prep"
                      search={{
                        meetingId: undefined,
                        connectionId: item.connectionId,
                        tab: "followup",
                      }}
                      className="cc-work-row"
                    >
                      <MessageSquare className="cc-row-icon" aria-hidden="true" size={18} />
                      <span>
                        <strong>{person?.name || "Saved draft"}</strong>
                        <small>
                          {item.scheduledAt ? `Follow up by ${item.scheduledAt.slice(0, 10)}` : "Draft ready to send"}
                        </small>
                      </span>
                      <ArrowUpRight aria-hidden="true" size={17} />
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            status === "ready" && (
              <div className="cc-empty">
                <p>You’re all caught up on follow-ups.</p>
                <Link
                  to="/prep"
                  search={{ meetingId: undefined, connectionId: undefined, tab: "followup" }}
                  className="cc-panel-link"
                >
                  <Plus aria-hidden="true" size={16} /> Log call notes
                </Link>
              </div>
            )
          )}
        </section>
      </div>

      <RemoveMeetingDialog
        isOpen={!!pendingRemoval}
        onClose={() => setPendingRemoval(null)}
        onConfirm={handleRemoveMeeting}
        personName={pendingRemoval?.connectionName || pendingRemoval?.title || "this person"}
        isRemoving={isRemoving}
      />
    </main>
  );
}
