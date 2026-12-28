import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Check, LogOut, Save } from "lucide-react";
import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";

export const Route = createFileRoute("/_authenticated/profile")({
  head: () => ({
    meta: [
      { title: "Profile — ColdConnect" },
      {
        name: "description",
        content: "Your short background used to personalize every coffee chat intro and follow-up.",
      },
    ],
  }),
  component: ProfilePage,
});

function ProfilePage() {
  const navigate = useNavigate();
  const { user, profile, updateProfile, logout } = useAuth();

  const [fullName, setFullName] = useState("");
  const [headline, setHeadline] = useState("");
  const [location, setLocation] = useState("");
  const [about, setAbout] = useState("");
  const [linkedinURL, setLinkedinURL] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setFullName(profile?.fullName || user?.displayName || "");
    setHeadline(profile?.headline || "");
    setLocation(profile?.location || "");
    setAbout(profile?.about || "");
    setLinkedinURL(profile?.linkedinURL || "");
  }, [profile, user]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      await updateProfile({
        fullName: fullName.trim(),
        headline: headline.trim(),
        location: location.trim(),
        about: about.trim(),
        linkedinURL: linkedinURL.trim(),
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save profile.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSignOut() {
    try {
      await logout();
      navigate({ to: "/auth", replace: true });
    } catch {
      setError("Could not sign out. Please try again.");
    }
  }

  const inputClass =
    "w-full rounded-xl bg-surface-container-lowest border border-surface-variant px-3.5 py-2.5 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:border-primary transition-colors";

  return (
    <main className="w-full max-w-2xl mx-auto px-container-padding py-8 pb-24 flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-headline-md font-bold text-on-surface">Profile</h1>
        <p className="text-sm text-on-surface-variant">
          A short 2-line summary is all ColdConnect needs to tailor your intros and follow-ups.
        </p>
      </header>

      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-surface-variant bg-surface-container-lowest p-6 flex flex-col gap-4"
      >
        <div className="flex flex-col gap-1.5">
          <label htmlFor="prof-name" className="text-xs font-medium text-on-surface-variant">
            Full name
          </label>
          <input
            id="prof-name"
            className={inputClass}
            placeholder="Your name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="prof-headline" className="text-xs font-medium text-on-surface-variant">
            School or current role
          </label>
          <input
            id="prof-headline"
            className={inputClass}
            placeholder="e.g., CS senior at UT Austin exploring Product Management"
            value={headline}
            onChange={(e) => setHeadline(e.target.value)}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="prof-about" className="text-xs font-medium text-on-surface-variant">
            2-line background summary
          </label>
          <textarea
            id="prof-about"
            rows={3}
            className={inputClass}
            placeholder="What you're working on and what kind of roles or conversations you're looking for."
            value={about}
            onChange={(e) => setAbout(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="prof-location" className="text-xs font-medium text-on-surface-variant">
              Location (optional)
            </label>
            <input
              id="prof-location"
              className={inputClass}
              placeholder="City, Country"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="prof-linkedin" className="text-xs font-medium text-on-surface-variant">
              LinkedIn URL (optional)
            </label>
            <input
              id="prof-linkedin"
              type="url"
              className={inputClass}
              placeholder="https://linkedin.com/in/..."
              value={linkedinURL}
              onChange={(e) => setLinkedinURL(e.target.value)}
            />
          </div>
        </div>

        {error && (
          <p role="alert" className="text-xs text-error">
            {error}
          </p>
        )}
        {saved && (
          <p
            role="status"
            className="text-xs text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1.5"
          >
            <Check size={14} aria-hidden="true" /> Profile saved.
          </p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="h-11 rounded-xl bg-primary-container text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-60 transition-opacity"
        >
          <Save size={16} aria-hidden="true" />
          {saving ? "Saving…" : "Save profile"}
        </button>
      </form>

      <button
        type="button"
        onClick={handleSignOut}
        className="w-full h-11 rounded-xl border border-surface-variant text-sm font-medium text-on-surface-variant hover:text-primary hover:border-primary inline-flex items-center justify-center gap-2 transition-colors"
      >
        <LogOut size={16} aria-hidden="true" />
        Sign out
      </button>
    </main>
  );
}
