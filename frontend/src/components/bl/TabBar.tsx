import { Link, useRouterState } from "@tanstack/react-router";

const tabs = [
  { to: "/", label: "Home", d: "M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z" },
  { to: "/donors", label: "Find Donors", d: "M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11z", circle: true },
  { to: "/communities", label: "Communities", d: "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20a6 6 0 0 1 12 0M16 11a2.5 2.5 0 1 0 0-5M17 14.5a5 5 0 0 1 4 5" },
  { to: "/requests", label: "Requests", d: "M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z" },
  { to: "/profile", label: "Profile", d: "M4 21a8 8 0 0 1 16 0", head: true },
] as const;

export function TabBar() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  if (pathname.startsWith("/admin")) return null;
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card pb-[max(env(safe-area-inset-bottom),8px)]"
    >
      <div className="mx-auto grid max-w-[720px] grid-cols-5 pt-1.5">
        {tabs.map((t) => (
          <Link
            key={t.to}
            to={t.to}
            activeOptions={{ exact: t.to === "/" }}
            className="bl-bottom-tab flex min-h-[52px] flex-col items-center justify-center gap-1 text-[11px] font-medium text-muted-foreground data-[status=active]:font-semibold data-[status=active]:text-primary"
          >
            <svg width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" viewBox="0 0 24 24" aria-hidden>
              <path d={t.d} />
              {"circle" in t && <circle cx="12" cy="10" r="2.5" />}
              {"head" in t && <circle cx="12" cy="8" r="4" />}
            </svg>
            {t.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
