import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { BLOOD_GROUPS } from "@/lib/blood";
import { Button, EmptyState, PageTitle } from "@/components/bl/ui";
import { eligibilityService } from "@/services/eligibilityService";
import { useStored } from "@/components/bl/hooks";
import { authService, DEFAULT_PROFILE } from "@/services/authService";
import { certificateService, type Certificate } from "@/services/certificateService";
import { notificationService, type NotifyPermission } from "@/services/notificationService";

export const Route = createFileRoute("/profile")({
  head: () => ({
    meta: [
      { title: "Profile – BloodLink" },
      { name: "description", content: "Your BloodLink role, blood group, alerts and donation certificates." },
      { property: "og:title", content: "Profile – BloodLink" },
      { property: "og:description", content: "Your BloodLink profile and certificates." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Profile,
});

const read = () => authService.getProfile();

function Profile() {
  const [p] = useStored(read, DEFAULT_PROFILE);
  const [eligibility] = useStored(eligibilityService.getSummary, null);
  const [certs, setCerts] = useState<Certificate[]>([]);
  const [certError, setCertError] = useState<string | null>(null);
  const [perm, setPerm] = useState<NotifyPermission>("default");
  const [accessMode, setAccessMode] = useState<"login"|"register">("register");
  useEffect(() => {
    if (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("mode") === "login") setAccessMode("login");
  }, []);
  const [accountName, setAccountName] = useState(p.name === "BloodLink user" ? "" : p.name);
  const [accountEmail, setAccountEmail] = useState(p.email);
  const [accountPassword, setAccountPassword] = useState("");
  const [accountPhone, setAccountPhone] = useState(p.phone);
  const [accountCity, setAccountCity] = useState(p.city ?? "");
  const [accountBusy, setAccountBusy] = useState(false);
  useEffect(() => {
    setPerm(notificationService.permission());
    if (typeof window !== "undefined" && window.localStorage.getItem("bl.token")) {
      void authService.loadMe().catch(() => { window.localStorage.removeItem("bl.token"); });
    }
    certificateService.list().then(setCerts).catch((error: unknown) => { setCerts([]); setCertError(error instanceof Error ? error.message : "Certificate service is unavailable."); });
  }, []);

  async function submitAccount(e: FormEvent) {
    e.preventDefault(); setAccountBusy(true);
    try {
      if (accessMode === "login") await authService.login(accountEmail, accountPassword);
      else await authService.register({ name:accountName, email:accountEmail, password:accountPassword, role:"Donor", phone:accountPhone, city:accountCity, bloodGroup:p.bloodGroup ?? undefined });
      setAccountPassword(""); toast.success(accessMode === "login" ? "Signed in to BloodLink" : "BloodLink account created");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Account request failed."); }
    finally { setAccountBusy(false); }
  }

  async function download(c: Certificate) {
    try {
      const blob = await certificateService.toPngBlob(c);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `bloodlink-certificate-${c.id}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch {
      toast.error("Couldn't create the certificate file.");
    }
  }

  return (
    <>
      <PageTitle title={p.name} sub={p.bloodGroup ? `Blood group ${p.bloodGroup}` : "Add your blood group"} />
      <section className="mb-4 rounded-[20px] border border-border bg-card p-4">
        {p.signedIn ? <div className="flex items-center justify-between gap-3"><div className="min-w-0"><p className="text-[15px] font-semibold">Connected account</p><p className="truncate text-[13px] text-muted-foreground">{p.email} · {p.role}</p></div><Button variant="secondary" onClick={() => { authService.logout(); toast.success("Signed out"); }}>Sign out</Button></div> : <>
          <div className="mb-3 grid grid-cols-2 rounded-full border border-border p-1"><button type="button" onClick={() => setAccessMode("register")} className={cn("h-9 rounded-full text-[13px] font-semibold",accessMode==="register"?"bg-primary text-primary-foreground":"text-muted-foreground")}>Create donor account</button><button type="button" onClick={() => setAccessMode("login")} className={cn("h-9 rounded-full text-[13px] font-semibold",accessMode==="login"?"bg-primary text-primary-foreground":"text-muted-foreground")}>Sign in</button></div>
          <form onSubmit={(e) => void submitAccount(e)} className="space-y-2.5">
            {accessMode === "register" && <><input required aria-label="Full name" placeholder="Full name" value={accountName} onChange={e=>setAccountName(e.target.value)} minLength={2} maxLength={100} className="h-11 w-full rounded-full border border-border bg-muted px-4 text-[14px]"/><input required aria-label="Phone number" placeholder="Phone number (include country code if needed)" value={accountPhone} onChange={e=>setAccountPhone(e.target.value)} className="h-11 w-full rounded-full border border-border bg-muted px-4 text-[14px]"/><input required aria-label="City" placeholder="City" value={accountCity} onChange={e=>setAccountCity(e.target.value)} className="h-11 w-full rounded-full border border-border bg-muted px-4 text-[14px]"/></>}
            <input required type="email" aria-label="Email" placeholder="Email address" value={accountEmail} onChange={e=>setAccountEmail(e.target.value)} className="h-11 w-full rounded-full border border-border bg-muted px-4 text-[14px]"/>
            <input required type="password" aria-label="Password" placeholder="Password (8+ characters, letters and numbers)" value={accountPassword} onChange={e=>setAccountPassword(e.target.value)} minLength={8} className="h-11 w-full rounded-full border border-border bg-muted px-4 text-[14px]"/>
            <Button type="submit" disabled={accountBusy} className="w-full">{accountBusy ? "Please wait…" : accessMode === "login" ? "Sign in" : "Create donor account"}</Button>
          </form>
          <p className="mt-2 text-[12px] leading-5 text-muted-foreground">Donor accounts are stored securely in the BloodLink database. Patients and family members can submit emergency blood requests without creating an account. Passwords are sent only to the API over your configured connection.</p>
        </>}
      </section>
      <section className="rounded-[20px] border border-border bg-card p-4">
        <p className="mb-3 text-[14px] font-semibold">BloodLink donor account</p>
        <p className="mb-5 text-[13px] leading-5 text-muted-foreground">Register here only if you want to donate blood. Patients and family members do not need an account to raise an emergency request.</p>
        <p className="mb-3 text-[14px] font-semibold">Blood group</p>
        <div className="grid grid-cols-4 gap-2">
          {BLOOD_GROUPS.map((g) => (
            <button key={g} type="button" aria-pressed={p.bloodGroup === g} onClick={() => authService.updateProfile({ bloodGroup: g })} className={cn("h-[42px] rounded-full border text-[14px] font-medium", p.bloodGroup === g ? "border-primary bg-primary text-primary-foreground" : "border-border")}>
              {g}
            </button>
          ))}
        </div>
      </section>

      <Link to="/eligibility" className="mt-4 flex items-center justify-between gap-3 rounded-[20px] border border-border bg-card p-4">
        <div className="min-w-0"><p className="text-[15px] font-semibold">Eligibility Check</p><p className="text-[13px] text-muted-foreground">{eligibility ? `${eligibility.status} · not medical approval` : "Basic donation guidelines & health check"}</p>{eligibility && <p className="mt-1 text-[12px] text-muted-foreground">Session only · clears on refresh</p>}</div>
        <svg width="20" height="20" className="shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
      </Link>

      <Link to="/availability" className="mt-4 flex items-center justify-between gap-3 rounded-[20px] border border-border bg-card p-4">
        <div>
          <p className="text-[15px] font-semibold">My availability</p>
          <p className="text-[13px] text-muted-foreground">Donation dates &amp; preferred times</p>
        </div>
        <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
      </Link>

      <section className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-[20px] border border-border bg-card p-4">
        <div className="min-w-0">
          <p className="text-[15px] font-semibold">Emergency alerts</p>
          <p className="text-[13px] text-muted-foreground">
            {perm === "granted" ? "Alerts are on" : perm === "denied" ? "Blocked — allow notifications in browser settings" : perm === "unsupported" ? "Not supported in this browser" : "Get notified when a donor responds"}
          </p>
        </div>
        {perm === "default" && (
          <button type="button" onClick={() => void notificationService.request().then(setPerm)} className="h-10 rounded-full bg-primary px-4 text-[14px] font-semibold text-primary-foreground">
            Turn on
          </button>
        )}
      </section>

      <h2 className="mt-6 mb-3 font-display text-[19px] font-medium">Verified certificates</h2>
      {certError ? (
        <EmptyState>Verified certificates are not available from the backend yet. This feature requires the blood-bank verification and certificate service.</EmptyState>
      ) : certs.length === 0 ? (
        <EmptyState>No verified certificates yet. Certificates appear here after a blood bank confirms your donation.</EmptyState>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {certs.map((c) => (
            <section key={c.id} className="rounded-[20px] border border-border bg-card p-4">
              <p className="font-display text-[17px] font-bold">{c.achievement}</p>
              <p className="text-[13px] text-muted-foreground">{c.bloodBank} · ID {c.id}</p>
              <button type="button" onClick={() => void download(c)} className="mt-3 h-10 rounded-full border border-border px-4 text-[14px] font-semibold">
                Download
              </button>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
