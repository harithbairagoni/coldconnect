import { createFileRoute, Outlet, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { auth, localGuestPreview, signInAnonymously } from "@/lib/firebase";
import { WorkspaceNav } from "@/components/WorkspaceNav";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [guestError, setGuestError] = useState(false);

  useEffect(() => {
    if (!loading && !user) {
      if (localGuestPreview) {
        signInAnonymously(auth).catch(() => setGuestError(true));
      } else {
        navigate({ to: "/auth", replace: true });
      }
    }
  }, [user, loading, navigate]);

  if (guestError && !user) {
    return (
      <p className="bg-surface text-on-surface min-h-screen p-6" role="alert">
        The local guest session could not start. Check the Firebase emulators and reload.
      </p>
    );
  }

  if (loading || (localGuestPreview && !user)) {
    return (
      <div className="bg-surface text-on-surface min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-10 h-10 border-4 border-primary-container border-t-transparent rounded-full animate-spin" />
          <p className="font-label-md text-label-md text-on-surface-variant">
            Loading ColdConnect...
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  return (
    <div className="cc-shell">
      <WorkspaceNav />
      <div className="cc-route-content">
        <Outlet />
      </div>
    </div>
  );
}
