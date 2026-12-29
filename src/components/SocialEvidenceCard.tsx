import { useId, useState, type FormEvent } from "react";
import { runTransaction } from "firebase/firestore";
import { auth, db, doc } from "@/lib/firebase";
import {
  normalizeSocialUrl,
  SOCIAL_EVIDENCE_LIMIT,
  SOCIAL_EXCERPT_LIMIT,
  type SocialEvidence,
} from "@/lib/socialEvidence";

interface Insight {
  text: string;
  links: string[];
}

async function requestEvidence(body: Record<string, unknown>) {
  const user = auth.currentUser;
  if (!user) throw new Error("Sign in to use social evidence.");
  const response = await fetch("/api/social-evidence", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${await user.getIdToken()}`,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(25_000),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Social evidence is unavailable.");
  return data;
}

export function SocialEvidenceCard({
  connectionId,
  personName,
  motive,
  evidence,
}: {
  connectionId: string;
  personName: string;
  motive: string;
  evidence: SocialEvidence[];
}) {
  const id = useId();
  const [url, setUrl] = useState("");
  const [author, setAuthor] = useState("");
  const [excerpt, setExcerpt] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [pending, setPending] = useState<"reading" | "saving" | "removing" | "summarizing" | null>(
    null,
  );
  const [error, setError] = useState("");
  const [insights, setInsights] = useState<Insight[] | null>(null);
  const inputClass =
    "w-full min-h-11 rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm";
  const buttonClass =
    "min-h-11 rounded-lg border border-outline-variant px-3 py-2 text-sm font-semibold text-primary hover:bg-surface-container disabled:opacity-50";

  async function importSource() {
    const normalized = normalizeSocialUrl(url);
    if (!normalized) {
      setError("Use a direct public post, video, issue, or comment link.");
      return;
    }
    setPending("reading");
    setError("");
    setConfirmed(false);
    try {
      const result = await requestEvidence({ action: "read", url: normalized });
      setUrl(normalized);
      setAuthor(result.author);
      setExcerpt(result.excerpt);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Couldn’t read this link.");
    } finally {
      setPending(null);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = normalizeSocialUrl(url);
    if (!normalized || !author.trim() || !excerpt.trim() || !confirmed) {
      setError(
        "Add a supported link, author, and excerpt. Confirm it’s this person’s contribution.",
      );
      return;
    }
    const user = auth.currentUser;
    if (!user) return;
    setPending("saving");
    setError("");
    try {
      const reference = doc(db, "users", user.uid, "connections", connectionId);
      await runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(reference);
        if (!snapshot.exists()) throw new Error("This connection could not be found.");
        const saved = (snapshot.data()["socialEvidence"] ?? []) as SocialEvidence[];
        const entry = { url: normalized, author: author.trim(), excerpt: excerpt.trim() };
        if (saved.some((item) => item.url === entry.url && item.excerpt === entry.excerpt)) {
          throw new Error("This excerpt is already saved.");
        }
        if (saved.length >= SOCIAL_EVIDENCE_LIMIT)
          throw new Error("This connection already has eight excerpts.");
        transaction.update(reference, {
          socialEvidence: [...saved, entry],
          updatedAt: new Date().toISOString(),
        });
      });
      setUrl("");
      setAuthor("");
      setExcerpt("");
      setConfirmed(false);
      setInsights(null);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Couldn’t save this excerpt.");
    } finally {
      setPending(null);
    }
  }

  async function remove(entry: SocialEvidence) {
    const user = auth.currentUser;
    if (!user) return;
    setPending("removing");
    setError("");
    try {
      const reference = doc(db, "users", user.uid, "connections", connectionId);
      await runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(reference);
        if (!snapshot.exists()) throw new Error("This connection could not be found.");
        const saved = (snapshot.data()["socialEvidence"] ?? []) as SocialEvidence[];
        transaction.update(reference, {
          socialEvidence: saved.filter(
            (item) => item.url !== entry.url || item.excerpt !== entry.excerpt,
          ),
          updatedAt: new Date().toISOString(),
        });
      });
      setInsights(null);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Couldn’t remove this excerpt.");
    } finally {
      setPending(null);
    }
  }

  async function analyze() {
    setPending("summarizing");
    setError("");
    try {
      const result = await requestEvidence({ action: "summarize", evidence, motive });
      setInsights(
        result.insights.map(({ text, sources }: { text: string; sources: number[] }) => ({
          text,
          links: sources.flatMap((source) => evidence[source - 1]?.url || []),
        })),
      );
    } catch (error) {
      setError(error instanceof Error ? error.message : "Couldn’t summarize these sources.");
    } finally {
      setPending(null);
    }
  }

  return (
    <section
      aria-labelledby={`${id}-heading`}
      className="grid gap-4 rounded-2xl border border-surface-variant bg-surface-container-lowest p-4 sm:p-5"
    >
      <div>
        <h2 id={`${id}-heading`} className="font-display text-xl font-bold">
          Public posts and comments
        </h2>
        <p className="mt-1 text-sm text-on-surface-variant">
          Save what {personName} has publicly said about their work. A few direct excerpts make it
          easier to spot useful conversation topics.
        </p>
      </div>

      {error && (
        <p role="alert" className="text-sm text-error">
          {error}
        </p>
      )}

      {evidence.length < SOCIAL_EVIDENCE_LIMIT && (
        <form onSubmit={save} className="grid gap-3">
          <fieldset disabled={pending !== null} className="grid gap-3">
            <label className="grid gap-1 text-sm font-semibold">
              Public source link
              <input
                type="url"
                value={url}
                maxLength={1000}
                onChange={(event) => {
                  setUrl(event.target.value);
                  setConfirmed(false);
                }}
                className={inputClass}
              />
            </label>
            <button
              type="button"
              onClick={importSource}
              disabled={!url.trim()}
              className={`${buttonClass} justify-self-start`}
            >
              {pending === "reading" ? "Reading source…" : "Read link with Agent Reach"}
            </button>
            <label className="grid gap-1 text-sm font-semibold">
              Author name or handle
              <input
                value={author}
                maxLength={100}
                onChange={(event) => {
                  setAuthor(event.target.value);
                  setConfirmed(false);
                }}
                className={inputClass}
              />
            </label>
            <label className="grid gap-1 text-sm font-semibold">
              Their exact words
              <textarea
                value={excerpt}
                maxLength={SOCIAL_EXCERPT_LIMIT}
                onChange={(event) => {
                  setExcerpt(event.target.value);
                  setConfirmed(false);
                }}
                rows={3}
                className={inputClass}
              />
            </label>
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(event) => setConfirmed(event.target.checked)}
                className="size-4 accent-primary"
              />
              I checked that these are {personName}’s own words.
            </label>
            <button
              type="submit"
              disabled={!url || !author || !excerpt || !confirmed}
              className="min-h-11 justify-self-start rounded-lg bg-primary-container px-4 py-2 text-sm font-semibold text-on-primary disabled:opacity-50"
            >
              {pending === "saving" ? "Saving…" : "Save excerpt"}
            </button>
          </fieldset>
        </form>
      )}

      {evidence.length > 0 && (
        <div className="grid gap-3">
          {evidence.map((item) => (
            <figure
              key={`${item.url}:${item.excerpt}`}
              className="rounded-lg bg-surface-container-low p-3 text-sm"
            >
              <blockquote className="whitespace-pre-line break-words">{item.excerpt}</blockquote>
              <figcaption className="mt-2 text-on-surface-variant">
                {item.author} ·{" "}
                <a
                  href={normalizeSocialUrl(item.url) ?? undefined}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary underline"
                >
                  Open source
                </a>
                <button
                  type="button"
                  onClick={() => remove(item)}
                  disabled={pending !== null}
                  className="ml-3 min-h-11 text-on-surface-variant underline disabled:opacity-50"
                >
                  Remove excerpt
                </button>
              </figcaption>
            </figure>
          ))}
          <button
            type="button"
            className={`${buttonClass} justify-self-start`}
            onClick={analyze}
            disabled={pending !== null}
          >
            {pending === "summarizing"
              ? "Finding conversation topics…"
              : "Find conversation topics"}
          </button>
        </div>
      )}

      {insights && (
        <div aria-live="polite" className="grid gap-2 text-sm">
          <h3 className="font-semibold">Topics from the saved evidence</h3>
          {!insights.length && <p>These excerpts don’t support a clear professional topic yet.</p>}
          {insights.map((insight, index) => (
            <p key={index}>
              {insight.text}{" "}
              {[...new Set(insight.links)].map((href, source) => (
                <a
                  key={href}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mr-2 text-primary underline"
                >
                  Source {source + 1}
                </a>
              ))}
            </p>
          ))}
        </div>
      )}
    </section>
  );
}
