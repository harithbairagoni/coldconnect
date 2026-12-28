import { Link, useRouterState } from "@tanstack/react-router";
import { Aperture, LayoutGrid, Plus, UserRound, Users } from "lucide-react";

const destinations = [
  { to: "/", label: "Today", icon: LayoutGrid, paths: ["/", "/prep"] },
  {
    to: "/person",
    label: "People",
    icon: Users,
    paths: [
      "/person",
      "/add-person",
      "/connection-profile",
      "/connection-options",
      "/connection-request",
    ],
  },
  {
    to: "/profile",
    label: "Profile",
    icon: UserRound,
    paths: [
      "/profile",
      "/build-profile",
      "/review-profile",
      "/import-linkedin",
      "/profile-preview",
    ],
  },
] as const;

export function WorkspaceNav() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  return (
    <aside className="cc-workspace-nav" data-home={pathname === "/"}>
      <Link to="/" className="cc-wordmark" aria-label="ColdConnect home">
        <span className="cc-brand-icon">
          <Aperture size={22} aria-hidden="true" />
        </span>
        <span>
          Cold<span>Connect</span>
        </span>
      </Link>
      <nav aria-label="Workspace">
        {destinations.map(({ to, label, icon: Icon, paths }) => {
          const selected = paths.some((path) => path === pathname);
          return (
            <Link
              key={to}
              to={to}
              search={{ id: undefined, connectionId: undefined }}
              className="cc-nav-link"
              data-selected={selected}
            >
              <Icon size={19} aria-hidden="true" />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>
      <Link
        to="/prep"
        search={{ meetingId: undefined, connectionId: undefined, tab: "brief" }}
        className="cc-nav-add"
      >
        <Plus size={18} aria-hidden="true" />
        New call
      </Link>
    </aside>
  );
}
