import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { LocationProvider } from "@/components/bl/location-context";
import { TabBar } from "@/components/bl/TabBar";
import { Droplet, ShieldCheck, UserRound, Menu, X, Award } from "lucide-react";
import { Toaster } from "@/components/ui/sonner";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    // Replace these placeholders with the app's name and description when first building the app.
    // Each content route, / included, must still set its own head(). Never add og:image or
    // twitter:image here: every page without its own would inherit the root's preview image.
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "BloodLink – Emergency Blood Donor Finder" },
      { name: "theme-color", content: "#C51D24" },
      { name: "description", content: "Find compatible blood donors with server-checked eligibility and secure request tracking." },
      { name: "author", content: "Lovable" },
      { property: "og:title", content: "BloodLink – Emergency Blood Donor Finder" },
      { property: "og:description", content: "Find compatible blood donors with server-checked eligibility and secure request tracking." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:site", content: "@Lovable" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "apple-touch-icon", href: "/favicon.svg" },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,700&family=Inter:wght@400;500;600&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const isAdminRoute = pathname.startsWith("/admin");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <LocationProvider>
        <header className="bl-topnav sticky top-0 z-50 border-b border-rose-100 bg-white/95 shadow-sm backdrop-blur-md">
          <nav aria-label="Top navigation" className="bl-app-shell relative mx-auto flex min-h-[68px] items-center justify-between gap-3">
            <Link to="/" className="bl-brand flex shrink-0 items-center gap-2 rounded-xl px-1 py-1 text-lg font-extrabold tracking-tight text-slate-900 transition-colors hover:text-[#b51d25] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-rose-50 text-[#c51d24]"><Droplet size={21} fill="currentColor" /></span>
              Blood<span className="-ml-2 text-[#c51d24]">Link</span>
            </Link>
            <div className="hidden min-w-0 items-center justify-end gap-1 md:flex">
              <Link to="/" activeOptions={{ exact: true }} className="bl-topnav-link">Home</Link>
              <Link to="/donors" className="bl-topnav-link">Find Donors</Link>
              <Link to="/requests" className="bl-topnav-link">Requests</Link>
              <Link to="/certificates" className="bl-topnav-link"><Award size={15}/> Certificates</Link>
              <Link to="/admin" className="bl-topnav-link"><ShieldCheck size={15} /> Admin</Link>
              <a href="/profile?mode=login" className="bl-topnav-login"><UserRound size={15} /> Login</a>
            </div>
            <button type="button" className="bl-mobile-menu-button md:hidden" aria-label={mobileNavOpen ? "Close navigation" : "Open navigation"} aria-expanded={mobileNavOpen} onClick={() => setMobileNavOpen((open) => !open)}>{mobileNavOpen ? <X size={22}/> : <Menu size={22}/>}</button>
            {mobileNavOpen && <div className="bl-mobile-nav md:hidden">
              <Link onClick={() => setMobileNavOpen(false)} to="/">Home</Link><Link onClick={() => setMobileNavOpen(false)} to="/donors">Find Donors</Link><Link onClick={() => setMobileNavOpen(false)} to="/requests">Requests</Link><Link onClick={() => setMobileNavOpen(false)} to="/certificates">Certificates</Link><Link onClick={() => setMobileNavOpen(false)} to="/admin">Admin</Link><a href="/profile?mode=login" onClick={() => setMobileNavOpen(false)}>Login</a>
            </div>}
          </nav>
        </header>
        {!isAdminRoute && <div className="relative mx-0 h-[76px] w-full overflow-hidden bg-primary">
          <img
            src="https://images.pexels.com/photos/37553398/pexels-photo-37553398/free-photo-of-healthcare-professional-conducting-blood-donation.jpeg?auto=compress&dpr=1&h=750&w=1260"
            alt=""
            aria-hidden="true"
            className="absolute inset-0 h-full w-full object-cover object-[center_38%] opacity-35"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#9f1420]/95 via-[#c51d24]/70 to-transparent" />
          <div className="bl-app-shell relative flex h-full items-center">
            <p className="font-display text-[18px] font-semibold tracking-wide text-white sm:text-[21px]">Together, we can save lives.</p>
          </div>
        </div>}
        <main className={isAdminRoute ? "min-h-screen" : "bl-app-shell min-h-screen pb-32"}>
          <Outlet />
        </main>
        {!isAdminRoute && <TabBar />}
        <Toaster position="top-center" />
      </LocationProvider>
    </QueryClientProvider>
  );
}
