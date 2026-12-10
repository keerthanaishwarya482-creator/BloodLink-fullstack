import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import {
  Activity, ArrowRight, BarChart3, CalendarDays, CheckCircle2,
  ChevronLeft, ChevronRight, CircleAlert, Droplet, Heart, LayoutDashboard, LockKeyhole, LogOut, Mail,
  MapPin, RefreshCw, Search, ShieldCheck, ShieldX, Users, UserRound, X,
} from "lucide-react";
import { apiFetch } from "@/services/config";
import { authService, type Profile } from "@/services/authService";

export const Route = createFileRoute("/admin")({
  head: () => ({ meta: [{ title: "Admin Portal – BloodLink" }, { name: "description", content: "BloodLink administrator dashboard and user management." }] }),
  component: AdminPortal,
});

type Summary = {
  generatedAt: string;
  periodDays: number;
  totals: {
    users: number; donors: number; requests: number; pendingRequests: number;
    completedRequests: number; appointments: number; requestsLast30Days: number;
  };
};
type SeriesPoint = { date: string; count: number };
type AdminUser = {
  _id: string; name: string; email: string; role: string; phone?: string | null;
  city?: string | null; bloodGroup?: string | null; status: "ACTIVE" | "SUSPENDED" | "PENDING";
  emailVerified?: boolean; createdAt: string; lastLoginAt?: string | null;
};
type UserResponse = { users: AdminUser[]; pagination: { page: number; limit: number; total: number; pages: number } };
type AdminDonor = { id: string; name: string; email: string; bloodGroup?: string; city?: string; lastDonationDate?: string | null; verified: boolean; certificateId: string | null };

const ADMIN_OWNER_EMAIL = "keerthanaishwarya482@gmail.com";

const inputClass = "h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-rose-400 focus:ring-4 focus:ring-rose-100";
const primaryButton = "inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#c51d24] px-4 text-sm font-semibold text-white transition hover:bg-[#a91820] disabled:cursor-not-allowed disabled:opacity-50";
const secondaryButton = "inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50";

function AdminPortal() {
  const [profile, setProfile] = useState<Profile>(() => authService.getProfile());
  const [checking, setChecking] = useState(true);
  const [email, setEmail] = useState("keerthanaishwarya482@gmail.com");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [series, setSeries] = useState<SeriesPoint[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [donors, setDonors] = useState<AdminDonor[]>([]);
  const [donationDates, setDonationDates] = useState<Record<string, string>>({});
  const [totalUsers, setTotalUsers] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [tab, setTab] = useState<"overview" | "users" | "donors">("overview");
  const [notice, setNotice] = useState("");
  const [loadError, setLoadError] = useState("");

  const loadDashboard = useCallback(async (currentPage = 1) => {
    setLoadError("");
    try {
      const [summaryData, seriesData, usersData] = await Promise.all([
        apiFetch<Summary>("/admin/analytics/summary"),
        apiFetch<{ series: SeriesPoint[] }>("/admin/analytics/requests-over-time?days=30"),
        apiFetch<UserResponse>(`/admin/users?page=${currentPage}&limit=10`),
      ]);
      setSummary(summaryData);
      setSeries(seriesData.series ?? []);
      setUsers(usersData.users ?? []);
      setTotalUsers(usersData.pagination?.total ?? 0);
      const donorData = await apiFetch<{ donors: AdminDonor[] }>("/admin/donors");
      setDonors(donorData.donors ?? []);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Unable to load admin data.");
    }
  }, []);

  useEffect(() => {
    let active = true;
    const existing = authService.getProfile();
    if (!existing.signedIn) { setChecking(false); return; }
    authService.loadMe().then((me) => {
      if (!active) return;
      setProfile(me);
      if (me.role === "Admin" && me.email.toLowerCase() === ADMIN_OWNER_EMAIL) void loadDashboard(1);
      else if (me.role === "Admin") { authService.logout(); setProfile(authService.getProfile()); }
    }).catch(() => {
      if (active) setProfile(authService.getProfile());
    }).finally(() => { if (active) setChecking(false); });
    return () => { active = false; };
  }, [loadDashboard]);

  useEffect(() => {
    if (profile.signedIn && profile.role === "Admin" && profile.email.toLowerCase() === ADMIN_OWNER_EMAIL) void loadDashboard(page);
  }, [page, profile.signedIn, profile.role, loadDashboard]);

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setLoginError("");
    try {
      const loggedIn = await authService.login(email.trim(), password);
      if (loggedIn.role !== "Admin" || loggedIn.email.toLowerCase() !== ADMIN_OWNER_EMAIL) {
        authService.logout();
        setLoginError("Administrator access is restricted to the designated BloodLink owner account.");
        return;
      }
      setProfile(loggedIn); setPassword(""); setPage(1);
      await loadDashboard(1);
    } catch (error) {
      setLoginError(error instanceof Error ? error.message : "Login failed. Check your credentials.");
    } finally { setBusy(false); }
  }

  async function verifyDonor(donor: AdminDonor) {
    const donationDate = donationDates[donor.id] || donor.lastDonationDate || "";
    if (!donationDate) { setNotice("Enter the confirmed donation date before verifying this donor."); return; }
    setNotice("");
    try {
      const result = await apiFetch<{ certificate: { id: string } }>(`/admin/donors/${encodeURIComponent(donor.id)}/verify`, { method: "POST", body: JSON.stringify({ donationDate }) });
      setDonors((items) => items.map((item) => item.id === donor.id ? { ...item, verified: true, certificateId: result.certificate.id, lastDonationDate: donationDate } : item));
      setNotice(`Donation verified for ${donor.name}. Certificate ${result.certificate.id} has been generated.`);
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not verify this donation."); }
  }

  async function updateStatus(user: AdminUser, status: AdminUser["status"]) {
    setNotice("");
    try {
      await apiFetch<{ user: AdminUser }>(`/admin/users/${encodeURIComponent(user._id)}/status`, {
        method: "PATCH", body: JSON.stringify({ status }),
      });
      setUsers((items) => items.map((item) => item._id === user._id ? { ...item, status } : item));
      setNotice(`${user.name}'s account status was updated to ${status.toLowerCase()}.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not update account status.");
    }
  }

  function signOut() {
    authService.logout(); setProfile(authService.getProfile()); setSummary(null); setUsers([]);
    setNotice(""); setLoginError("");
  }

  const filteredUsers = useMemo(() => users.filter((user) => {
    const term = search.trim().toLowerCase();
    return (!term || user.name.toLowerCase().includes(term) || user.email.toLowerCase().includes(term))
      && (roleFilter === "ALL" || user.role === roleFilter)
      && (statusFilter === "ALL" || user.status === statusFilter);
  }), [users, search, roleFilter, statusFilter]);

  if (checking) return <div className="grid min-h-[70vh] place-items-center text-sm text-slate-500">Checking administrator session…</div>;
  if (!profile.signedIn || profile.role !== "Admin" || profile.email.toLowerCase() !== ADMIN_OWNER_EMAIL) {
    return <AdminLogin email={email} password={password} busy={busy} error={loginError} onEmail={setEmail} onPassword={setPassword} onSubmit={handleLogin} />;
  }

  const maxCount = Math.max(1, ...series.map((point) => point.count));
  const totals = summary?.totals;
  return (
    <div className="bl-admin min-h-[calc(100vh-76px)] w-full min-w-0 max-w-full overflow-x-clip bg-[#f4f6fb] text-slate-900">
      <div className="mx-auto flex min-h-[calc(100vh-76px)] w-full min-w-0 max-w-[1680px]">
        <aside className="hidden w-[258px] shrink-0 flex-col bg-[#171d32] px-5 py-7 text-white lg:flex">
          <Link to="/" className="mb-10 flex items-center gap-3 px-2">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#c51d24] shadow-lg shadow-rose-950/30"><Droplet size={24} fill="currentColor"/></span>
            <span><span className="block text-xl font-extrabold tracking-tight">BloodLink</span><span className="mt-0.5 block text-[10px] font-semibold uppercase tracking-[.2em] text-slate-400">Admin workspace</span></span>
          </Link>
          <p className="mb-3 px-3 text-[10px] font-bold uppercase tracking-[.2em] text-slate-500">Workspace</p>
          <button onClick={() => setTab("overview")} className={`bl-admin-nav mb-2 flex h-12 items-center gap-3 rounded-xl px-3 text-sm font-semibold ${tab === "overview" ? "is-active" : ""}`}><LayoutDashboard size={18}/> Dashboard</button>
          <button onClick={() => setTab("users")} className={`bl-admin-nav flex h-12 items-center gap-3 rounded-xl px-3 text-sm font-semibold ${tab === "users" ? "is-active" : ""}`}><Users size={18}/> User management <span className="ml-auto rounded-full bg-white/10 px-2 py-0.5 text-[10px]">{totalUsers}</span></button>
          <button onClick={() => setTab("donors")} className={`bl-admin-nav flex h-12 items-center gap-3 rounded-xl px-3 text-sm font-semibold ${tab === "donors" ? "is-active" : ""}`}><ShieldCheck size={18}/> Donor verification <span className="ml-auto rounded-full bg-white/10 px-2 py-0.5 text-[10px]">{donors.length}</span></button>
          <div className="mt-auto rounded-2xl border border-white/10 bg-white/[.06] p-4">
            <div className="mb-3 flex items-center gap-2 text-xs font-bold text-white"><ShieldCheck size={16} className="text-emerald-400"/> Secure admin access</div>
            <p className="text-[11px] leading-5 text-slate-400">Privileged actions are verified by the BloodLink API.</p>
            <div className="mt-4 flex items-center gap-2 text-[10px] font-semibold text-emerald-300"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400"/> System protected</div>
          </div>
        </aside>

        <main className="min-w-0 flex-1 px-4 pb-10 pt-5 sm:px-7 sm:pt-7 lg:px-9 lg:pt-8">
          <header className="mb-7 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[.13em] text-slate-400"><span>BloodLink</span><span className="text-slate-300">/</span><span className="text-[#c51d24]">Administration</span></div>
              <h1 className="text-2xl font-extrabold tracking-tight text-[#172039] sm:text-[30px]">{tab === "overview" ? "Dashboard overview" : tab === "users" ? "User management" : "Donor verification"}</h1>
              <p className="mt-1 text-sm text-slate-500">{tab === "overview" ? "Here’s what’s happening across your blood donation community." : tab === "users" ? "Review accounts and manage access across BloodLink." : "Confirm real donations and automatically issue donor certificates."}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="hidden items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-500 shadow-sm sm:flex"><span className="h-2 w-2 rounded-full bg-emerald-500"/> API connected</div>
              <button className={`${secondaryButton} !h-10 !rounded-xl !bg-white`} onClick={() => void loadDashboard(page)}><RefreshCw size={15}/> <span className="hidden sm:inline">Refresh</span></button>
              <button className={`${secondaryButton} !h-10 !rounded-xl !bg-white`} onClick={signOut}><LogOut size={15}/> <span className="hidden sm:inline">Sign out</span></button>
            </div>
          </header>

          <div className="mb-5 grid grid-cols-3 gap-2 lg:hidden">
            <button onClick={() => setTab("overview")} className={`bl-admin-mobile-tab ${tab === "overview" ? "is-active" : ""}`}><LayoutDashboard size={16}/> Dashboard</button>
            <button onClick={() => setTab("users")} className={`bl-admin-mobile-tab ${tab === "users" ? "is-active" : ""}`}><Users size={16}/> Users</button>
            <button onClick={() => setTab("donors")} className={`bl-admin-mobile-tab ${tab === "donors" ? "is-active" : ""}`}><ShieldCheck size={16}/> Verify</button>
          </div>

          {notice && <div role="status" className="mb-5 flex items-start justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 shadow-sm">{notice}<button aria-label="Dismiss" onClick={() => setNotice("")}><X size={16}/></button></div>}
          {loadError && <div role="alert" className="mb-5 flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 shadow-sm"><CircleAlert size={17} className="mt-0.5 shrink-0"/>{loadError}</div>}

          {tab === "overview" ? (
            <>
              <section className="bl-admin-welcome relative mb-6 min-h-[210px] overflow-hidden rounded-[24px] border border-rose-100 bg-white px-5 py-6 text-slate-900 shadow-[0_16px_35px_rgba(157,24,48,.10)] sm:px-7 sm:py-7">
                <img src="/images/bloodlink-heart-hands-banner.png" alt="Hands gently holding a red heart symbol for blood donation" className="bl-admin-welcome-image pointer-events-none absolute inset-0 h-full w-full object-cover object-center" />
                <div className="bl-admin-welcome-overlay pointer-events-none absolute inset-0" />
                <div className="pointer-events-none absolute -right-10 -top-24 h-64 w-64 rounded-full border-[34px] border-white/[.07]"/>
                <div className="pointer-events-none absolute right-36 -bottom-28 h-52 w-52 rounded-full border-[28px] border-white/[.06]"/>
                <div className="relative z-10 max-w-2xl">
                  <p className="mb-2 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.2em] text-[#bd1f36]"><Heart size={13}/> Making every donation count</p>
                  <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl">Welcome to your BloodLink workspace</h2>
                  <p className="mt-2 max-w-xl text-sm leading-6 text-slate-700">Monitor community activity, review requests and keep your donor network moving.</p>
                </div>
                <div className="relative z-10 mt-5 flex flex-wrap items-center gap-3 text-xs font-semibold sm:absolute sm:bottom-7 sm:right-7 sm:mt-0">
                  <span className="rounded-full border border-rose-200 bg-white/85 px-3 py-2 text-[#9f1d30] shadow-sm backdrop-blur">Live platform overview</span>
                  <span className="rounded-full bg-[#c51d24] px-3 py-2 text-white shadow-sm">Administrator</span>
                </div>
              </section>

              <section aria-label="Admin quick links" className="mb-6 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <Link to="/donors" className="bl-admin-quick-action group flex min-w-0 min-h-[112px] items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-rose-50 text-[#c51d24] transition-colors group-hover:bg-[#c51d24] group-hover:text-white"><MapPin size={22}/></span>
                  <span className="min-w-0 flex-1"><span className="block text-sm font-extrabold text-[#172039]">Donor directory</span><span className="mt-1 block text-xs text-slate-500">Find and review donor profiles</span></span>
                  <ChevronRight size={18} className="shrink-0 text-slate-400 transition group-hover:translate-x-1 group-hover:text-[#c51d24]"/>
                </Link>
                <Link to="/communities" className="bl-admin-quick-action group flex min-w-0 min-h-[112px] items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-rose-50 text-[#c51d24] transition-colors group-hover:bg-[#c51d24] group-hover:text-white"><Users size={22}/></span>
                  <span className="min-w-0 flex-1"><span className="block text-sm font-extrabold text-[#172039]">Groups & communities</span><span className="mt-1 block text-xs text-slate-500">Explore community groups</span></span>
                  <ChevronRight size={18} className="shrink-0 text-slate-400 transition group-hover:translate-x-1 group-hover:text-[#c51d24]"/>
                </Link>
                <Link to="/availability" className="bl-admin-quick-action group flex min-w-0 min-h-[112px] items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-rose-50 text-[#c51d24] transition-colors group-hover:bg-[#c51d24] group-hover:text-white"><CalendarDays size={22}/></span>
                  <span className="min-w-0 flex-1"><span className="block text-sm font-extrabold text-[#172039]">Availability</span><span className="mt-1 block text-xs text-slate-500">View donor availability</span></span>
                  <ChevronRight size={18} className="shrink-0 text-slate-400 transition group-hover:translate-x-1 group-hover:text-[#c51d24]"/>
                </Link>
                <Link to="/profile" className="bl-admin-quick-action group flex min-w-0 min-h-[112px] items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-rose-50 text-[#c51d24] transition-colors group-hover:bg-[#c51d24] group-hover:text-white"><UserRound size={22}/></span>
                  <span className="min-w-0 flex-1"><span className="block text-sm font-extrabold text-[#172039]">Profile</span><span className="mt-1 block text-xs text-slate-500">Open account profile</span></span>
                  <ChevronRight size={18} className="shrink-0 text-slate-400 transition group-hover:translate-x-1 group-hover:text-[#c51d24]"/>
                </Link>
              </section>

              <div className="mb-6 grid gap-4 sm:grid-cols-2 2xl:grid-cols-4">
                <Metric label="Total users" value={totals?.users} icon={<Users size={20}/>} detail="All registered accounts" accent="blue"/>
                <Metric label="Registered donors" value={totals?.donors} icon={<Droplet size={20}/>} detail="Active donor profiles" accent="red"/>
                <Metric label="Blood requests" value={totals?.requests} icon={<Activity size={20}/>} detail={`${totals?.requestsLast30Days ?? 0} created in 30 days`} accent="amber"/>
                <Metric label="Appointments" value={totals?.appointments} icon={<BarChart3 size={20}/>} detail="Scheduled appointments" accent="green"/>
              </div>

              <div className="mb-6 grid gap-5 2xl:grid-cols-[minmax(0,1.55fr)_minmax(300px,.8fr)]">
                <section className="bl-admin-panel p-5 sm:p-6">
                  <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
                    <div><p className="mb-1 text-[10px] font-bold uppercase tracking-[.17em] text-[#c51d24]">Platform analytics</p><h2 className="text-base font-extrabold text-[#172039]">Blood request activity</h2><p className="mt-1 text-xs text-slate-500">Requests created over the last 30 days</p></div>
                    <span className="rounded-full bg-rose-50 px-3 py-1.5 text-[11px] font-bold text-[#b51d25]">Last 30 days</span>
                  </div>
                  {series.length ? (
                    <div className="relative">
                      <div className="pointer-events-none absolute inset-0 flex flex-col justify-between pb-7">
                        {[0,1,2,3].map((line) => <div key={line} className="border-t border-dashed border-slate-100"/>)}
                      </div>
                      <div className="relative flex h-52 items-end gap-1.5 border-b border-slate-200 pb-0 sm:gap-2">
                        {series.map((point) => <div key={point.date} className="group relative flex h-full min-w-0 flex-1 items-end justify-center">
                          <div title={`${point.date}: ${point.count} requests`} className="bl-admin-chart-bar w-full max-w-[24px] rounded-t-lg" style={{ height: `${Math.max(4, (point.count / maxCount) * 100)}%` }}/>
                          <span className="pointer-events-none absolute -top-8 z-10 hidden whitespace-nowrap rounded-lg bg-[#172039] px-2.5 py-1.5 text-[10px] font-semibold text-white shadow-lg group-hover:block">{point.count} requests · {point.date}</span>
                        </div>)}
                      </div>
                      <div className="mt-3 flex justify-between text-[10px] font-medium text-slate-400"><span>{series[0]?.date ?? "—"}</span><span>{series[Math.floor(series.length / 2)]?.date ?? ""}</span><span>{series[series.length - 1]?.date ?? "—"}</span></div>
                    </div>
                  ) : <div className="grid h-52 place-items-center rounded-xl bg-slate-50 text-sm text-slate-400">No request activity to display yet</div>}
                </section>

                <section className="bl-admin-panel p-5 sm:p-6">
                  <div className="mb-6"><p className="mb-1 text-[10px] font-bold uppercase tracking-[.17em] text-[#c51d24]">At a glance</p><h2 className="text-base font-extrabold text-[#172039]">Request status</h2><p className="mt-1 text-xs text-slate-500">Current request distribution</p></div>
                  <div className="mb-6 flex items-center gap-4 rounded-2xl bg-[#f7f8fc] p-4">
                    <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white text-[#c51d24] shadow-sm"><Droplet size={25} fill="currentColor"/></div>
                    <div><p className="text-2xl font-extrabold tracking-tight text-[#172039]">{totals?.requests ?? "—"}</p><p className="text-[11px] font-medium text-slate-500">Total blood requests</p></div>
                  </div>
                  <div className="space-y-5">
                    <StatusLine label="Pending" value={totals?.pendingRequests ?? 0} total={totals?.requests ?? 0} tone="bg-amber-400"/>
                    <StatusLine label="Completed" value={totals?.completedRequests ?? 0} total={totals?.requests ?? 0} tone="bg-emerald-500"/>
                    <StatusLine label="Other / in progress" value={Math.max(0, (totals?.requests ?? 0) - (totals?.pendingRequests ?? 0) - (totals?.completedRequests ?? 0))} total={totals?.requests ?? 0} tone="bg-sky-500"/>
                  </div>
                  <div className="mt-7 border-t border-slate-100 pt-4"><p className="text-[10px] font-bold uppercase tracking-[.13em] text-slate-400">Last updated</p><p className="mt-1 text-xs font-semibold text-slate-700">{summary?.generatedAt ? new Date(summary.generatedAt).toLocaleString() : "Waiting for data"}</p></div>
                </section>
              </div>

              <section className="bl-admin-panel overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-5 sm:px-6">
                  <div><p className="mb-1 text-[10px] font-bold uppercase tracking-[.17em] text-[#c51d24]">Community</p><h2 className="text-base font-extrabold text-[#172039]">Recently registered users</h2><p className="mt-1 text-xs text-slate-500">The latest accounts in your BloodLink network</p></div>
                  <button className={`${secondaryButton} !rounded-xl`} onClick={() => setTab("users")}>View all users <ChevronRight size={15}/></button>
                </div>
                <div className="p-3 sm:p-5"><UserTable users={users.slice(0, 5)} onStatus={updateStatus}/></div>
              </section>
            </>
          ) : tab === "users" ? (
            <section className="bl-admin-panel overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-5 sm:px-6">
                <div><p className="mb-1 text-[10px] font-bold uppercase tracking-[.17em] text-[#c51d24]">Directory</p><h2 className="text-base font-extrabold text-[#172039]">Registered accounts</h2><p className="mt-1 text-xs text-slate-500">{totalUsers.toLocaleString()} accounts · page {page}</p></div>
                <div className="flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1.5 text-[11px] font-bold text-emerald-700"><ShieldCheck size={14}/> Admin-only controls</div>
              </div>
              <div className="p-4 sm:p-6">
                <div className="mb-5 grid gap-3 sm:grid-cols-[minmax(180px,1fr)_170px_170px]">
                  <div className="relative"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/><input className={`${inputClass} !h-12 !rounded-xl !border-slate-200 !bg-[#f9fafc] pl-10`} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by name or email"/></div>
                  <select className={`${inputClass} !h-12 !rounded-xl !bg-[#f9fafc]`} value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)}><option value="ALL">All roles</option><option value="DONOR">Donor</option><option value="PATIENT">Patient</option><option value="ORGANIZER">Organizer</option><option value="ADMIN">Admin</option></select>
                  <select className={`${inputClass} !h-12 !rounded-xl !bg-[#f9fafc]`} value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="ALL">All statuses</option><option value="ACTIVE">Active</option><option value="PENDING">Pending</option><option value="SUSPENDED">Suspended</option></select>
                </div>
                <UserTable users={filteredUsers} onStatus={updateStatus}/>
                <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4"><p className="text-xs text-slate-500">Showing {users.length ? (page - 1) * 10 + 1 : 0}–{Math.min(page * 10, totalUsers)} of {totalUsers} accounts</p><div className="flex gap-2"><button className={secondaryButton} disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}><ChevronLeft size={15}/> Previous</button><button className={secondaryButton} disabled={page * 10 >= totalUsers} onClick={() => setPage((value) => value + 1)}>Next <ChevronRight size={15}/></button></div></div>
              </div>
            </section>
          ) : (
            <section className="bl-admin-panel overflow-hidden">
              <div className="border-b border-slate-100 px-5 py-5 sm:px-6"><h2 className="text-base font-extrabold text-[#172039]">Donation verification queue</h2><p className="mt-1 text-xs text-slate-500">Confirm the donation with an authorized blood bank before issuing a certificate.</p></div>
              <div className="divide-y divide-slate-100">
                {donors.length === 0 ? <p className="px-5 py-10 text-center text-sm text-slate-500">No donor profiles are available yet.</p> : donors.map((donor) => <div key={donor.id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                  <div className="min-w-0"><p className="font-bold text-slate-800">{donor.name} <span className="ml-1 text-xs font-medium text-slate-500">{donor.bloodGroup || ""}</span></p><p className="text-xs text-slate-500">{donor.email}{donor.city ? ` · ${donor.city}` : ""}</p>{donor.certificateId && <p className="mt-1 text-xs font-semibold text-emerald-700">Certificate: {donor.certificateId}</p>}</div>
                  <div className="flex flex-wrap items-center gap-2"><input aria-label={`Confirmed donation date for ${donor.name}`} type="date" max={new Date().toISOString().slice(0,10)} value={donationDates[donor.id] ?? donor.lastDonationDate ?? ""} onChange={(event) => setDonationDates((items) => ({ ...items, [donor.id]: event.target.value }))} className="h-10 rounded-lg border border-slate-200 px-2 text-xs"/><span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${donor.verified ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>{donor.verified ? "Verified" : "Pending"}</span><button disabled={donor.verified} onClick={() => void verifyDonor(donor)} className={primaryButton}><ShieldCheck size={14}/> {donor.verified ? "Certificate issued" : "Verify & issue"}</button></div>
                </div>)}
              </div>
            </section>
          )}
          <p className="mt-7 flex items-center justify-center gap-2 text-[10px] font-medium text-slate-400"><ShieldCheck size={14}/> BloodLink administrator console · All privileged actions are server-authorized</p>
        </main>
      </div>
    </div>
  );
}

function AdminLogin({ email, password, busy, error, onEmail, onPassword, onSubmit }: {
  email: string; password: string; busy: boolean; error: string;
  onEmail: (value: string) => void; onPassword: (value: string) => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <div className="bl-admin-login min-h-[100svh] w-full bg-[#fff7f8] text-slate-900 lg:grid lg:grid-cols-[1.08fr_.92fr]">
      <section className="relative isolate flex min-h-[250px] items-end overflow-hidden bg-[#fff0f2] sm:min-h-[330px] lg:min-h-[100svh] lg:items-center">
        <img src="/images/admin-login-hero.png" alt="BloodLink healthcare and blood donation illustration" className="absolute inset-0 -z-10 h-full w-full object-cover object-[center_34%] lg:object-center" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[#7d1020]/75 via-transparent to-white/10 lg:bg-gradient-to-r lg:from-transparent lg:via-transparent lg:to-[#fff7f8]/20" />
        <div className="relative z-10 m-5 max-w-[470px] rounded-2xl border border-white/30 bg-[#74101f]/75 p-5 text-white shadow-xl backdrop-blur-sm sm:m-8 lg:hidden">
          <p className="text-xs font-bold uppercase tracking-[.2em] text-rose-100">BloodLink Admin Portal</p>
          <h1 className="mt-2 text-2xl font-extrabold">Manage. Monitor. Make an impact.</h1>
          <p className="mt-2 text-sm text-rose-50">Together, we can help save lives.</p>
        </div>
      </section>

      <section className="flex min-h-[620px] items-center justify-center px-5 py-10 sm:px-8 lg:min-h-[100svh] lg:px-10 lg:py-12">
        <div className="w-full max-w-[470px] rounded-[28px] border border-rose-100 bg-white p-6 shadow-[0_24px_80px_rgba(105,18,35,.12)] sm:p-9 lg:p-10">
          <div className="mb-8 text-center">
            <span className="mx-auto mb-5 grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-[#ed3345] to-[#a90f25] text-white shadow-lg shadow-rose-200"><ShieldCheck size={34}/></span>
            <p className="text-xs font-bold uppercase tracking-[.22em] text-[#c51d36]">BloodLink Secure Console</p>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-[#172039] sm:text-[36px]">Admin Login</h2>
            <p className="mt-2 text-sm leading-6 text-slate-500">Sign in to manage your BloodLink platform.</p>
          </div>
          <form onSubmit={onSubmit} className="space-y-5">
            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-slate-700">Administrator email</span>
              <span className="flex h-14 items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 transition focus-within:border-rose-400 focus-within:bg-white focus-within:ring-4 focus-within:ring-rose-100">
                <Mail size={19} className="shrink-0 text-slate-500"/>
                <input className="min-w-0 flex-1 border-0 bg-transparent p-0 text-sm text-slate-800 outline-none placeholder:text-slate-400 focus:ring-0" type="email" autoComplete="username" required value={email} onChange={(event) => onEmail(event.target.value)} placeholder="Enter your admin email" />
              </span>
            </label>
            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-slate-700">Password</span>
              <span className="flex h-14 items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 transition focus-within:border-rose-400 focus-within:bg-white focus-within:ring-4 focus-within:ring-rose-100">
                <LockKeyhole size={19} className="shrink-0 text-slate-500"/>
                <input className="min-w-0 flex-1 border-0 bg-transparent p-0 text-sm text-slate-800 outline-none placeholder:text-slate-400 focus:ring-0" type="password" autoComplete="current-password" required value={password} onChange={(event) => onPassword(event.target.value)} placeholder="Enter your password" />
              </span>
            </label>
            {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>}
            <button type="submit" disabled={busy} className="inline-flex min-h-14 w-full items-center justify-center gap-3 rounded-xl bg-gradient-to-r from-[#d71935] to-[#ae1028] px-5 text-base font-bold text-white shadow-[0_9px_22px_rgba(190,18,50,.2)] transition hover:from-[#bd142d] hover:to-[#940d22] disabled:cursor-not-allowed disabled:opacity-60">
              {busy ? "Signing in…" : <>Sign in securely <ArrowRight size={19}/></>}
            </button>
          </form>
          <div className="mt-6 flex items-center justify-center gap-2 text-xs font-medium text-slate-500"><ShieldCheck size={16} className="text-emerald-600"/> Protected administrator access</div>
          <div className="my-6 h-px bg-slate-100"/>
          <Link to="/" className="flex items-center justify-center gap-2 text-sm font-semibold text-slate-600 transition hover:text-[#b51d25]"><ChevronLeft size={18}/> Back to BloodLink</Link>
          <p className="mt-5 text-center text-[11px] leading-5 text-slate-400">Only the designated BloodLink owner account can access administration tools.</p>
        </div>
      </section>
    </div>
  );
}

function Metric({ label, value, icon, detail, accent = "red" }: { label: string; value?: number; icon: ReactNode; detail: string; accent?: "blue" | "red" | "amber" | "green" }) {
  const tones = {
    blue: "bg-blue-50 text-blue-600 ring-blue-100",
    red: "bg-rose-50 text-[#c51d24] ring-rose-100",
    amber: "bg-amber-50 text-amber-600 ring-amber-100",
    green: "bg-emerald-50 text-emerald-600 ring-emerald-100",
  };
  return (
    <div className="bl-admin-metric group relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_5px_18px_rgba(25,35,65,.035)]">
      <div className="mb-5 flex items-start justify-between gap-3">
        <span className="text-xs font-semibold text-slate-500">{label}</span>
        <span className={`grid h-11 w-11 place-items-center rounded-2xl ring-1 ${tones[accent]}`}>{icon}</span>
      </div>
      <p className="text-[32px] font-extrabold leading-none tracking-tight text-[#172039]">{value === undefined ? "—" : value.toLocaleString()}</p>
      <p className="mt-2 text-[11px] font-medium text-slate-400">{detail}</p>
      <span className="pointer-events-none absolute -bottom-8 -right-5 h-24 w-24 rounded-full bg-slate-50/80 transition-transform duration-300 group-hover:scale-150"/>
    </div>
  );
}
function StatusLine({ label, value, total, tone }: { label: string; value: number; total: number; tone: string }) {
  const percent = total > 0 ? Math.min(100, (value / total) * 100) : 0;
  return <div><div className="mb-2 flex justify-between text-sm"><span className="text-slate-600">{label}</span><span className="font-semibold">{value.toLocaleString()}</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${tone}`} style={{ width: `${percent}%` }}/></div></div>;
}

function UserTable({ users, onStatus }: { users: AdminUser[]; onStatus: (user: AdminUser, status: AdminUser["status"]) => void }) {
  if (!users.length) return <div className="rounded-xl border border-dashed border-slate-200 px-4 py-10 text-center text-sm text-slate-500">No users found for these filters.</div>;
  return <div className="bl-admin-table-wrap overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm"><thead><tr className="border-b border-slate-100 text-[11px] uppercase tracking-wider text-slate-400"><th className="px-3 py-3 font-semibold">User</th><th className="px-3 py-3 font-semibold">Role</th><th className="px-3 py-3 font-semibold">Blood group</th><th className="px-3 py-3 font-semibold">Joined</th><th className="px-3 py-3 font-semibold">Status</th><th className="px-3 py-3 font-semibold">Action</th></tr></thead><tbody>{users.map((user) => <tr key={user._id} className="border-b border-slate-50 last:border-0 hover:bg-slate-50/70"><td className="px-3 py-3"><div className="flex min-w-[190px] items-center gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-rose-50 text-xs font-extrabold text-[#b51d25]">{user.name.trim().slice(0, 1).toUpperCase()}</span><span className="min-w-0"><span className="block truncate font-bold text-slate-800">{user.name}</span><span className="mt-0.5 block truncate text-xs text-slate-500">{user.email}</span>{user.city && <span className="mt-0.5 block text-[11px] text-slate-400">{user.city}</span>}</span></div></td><td className="px-3 py-3"><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">{user.role}</span></td><td className="px-3 py-3 text-slate-600">{user.bloodGroup ?? "—"}</td><td className="px-3 py-3 text-xs text-slate-500">{new Date(user.createdAt).toLocaleDateString()}</td><td className="px-3 py-3"><StatusBadge status={user.status}/></td><td className="px-3 py-3">{user.role === "ADMIN" ? <span className="text-xs text-slate-400">Protected</span> : <select aria-label={`Change status for ${user.name}`} className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold" value={user.status} onChange={(event) => onStatus(user, event.target.value as AdminUser["status"])}><option value="ACTIVE">Active</option><option value="PENDING">Pending</option><option value="SUSPENDED">Suspended</option></select>}</td></tr>)}</tbody></table></div>;
}

function StatusBadge({ status }: { status: AdminUser["status"] }) {
  const style = status === "ACTIVE" ? "bg-emerald-50 text-emerald-700" : status === "SUSPENDED" ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-700";
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ${style}`}>{status === "ACTIVE" ? <CheckCircle2 size={12}/> : status === "SUSPENDED" ? <ShieldX size={12}/> : <CircleAlert size={12} />}{status}</span>;
}
