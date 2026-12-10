import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { BrandHeader, Drop, EmptyState } from "@/components/bl/ui";
import { VoiceAssistant } from "@/components/bl/VoiceAssistant";
import { useStored } from "@/components/bl/hooks";
import { authService, DEFAULT_PROFILE } from "@/services/authService";
import { ACTIVE, requestService, type EmergencyRequest } from "@/services/requestService";
import { donorService } from "@/services/donorService";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "BloodLink – Emergency Blood Donor Finder" },
      { name: "description", content: "Raise an emergency blood request and match with compatible donors nearby." },
      { property: "og:title", content: "BloodLink – Emergency Blood Donor Finder" },
      { property: "og:description", content: "Blood request tracking, blood-group compatibility guidance and donor availability." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Home,
});

const readProfile = () => authService.getProfile();
const readRequests = () => requestService.list();

const quick = [
  { to: "/donors", label: "Nearby Donors", d: "M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11z", c: true },
  { to: "/communities", label: "Groups", d: "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20a6 6 0 0 1 12 0M16 11a2.5 2.5 0 1 0 0-5M17 14.5a5 5 0 0 1 4 5" },
  { to: "/availability", label: "Availability", d: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" },
  { to: "/profile", label: "Profile", d: "M4 21a8 8 0 0 1 16 0", h: true },
] as const;

function Home() {
  useEffect(() => { void requestService.syncMine().catch(() => undefined); }, []);
  const [profile] = useStored(readProfile, DEFAULT_PROFILE);
  const [requests] = useStored<EmergencyRequest[]>(readRequests, []);
  const [donorsReady, setDonorsReady] = useState(0);
  const [voice, setVoice] = useState(false);
  const active = requests.filter((r) => ACTIVE.includes(r.status));

  useEffect(() => {
    donorService.countReady().then(setDonorsReady).catch(() => setDonorsReady(0));
  }, []);

  return (
    <>
      <BrandHeader title={`Hello, ${profile.name}`} />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(300px,.65fr)]">
        <section className="bl-hero-photo group relative min-h-[390px] overflow-hidden rounded-[28px] bg-[#291b1d] shadow-[0_22px_60px_rgba(89,20,30,.16)] sm:min-h-[450px]">
          <img
            src="https://images.pexels.com/photos/37553398/pexels-photo-37553398/free-photo-of-healthcare-professional-conducting-blood-donation.jpeg?auto=compress&dpr=1&h=750&w=1260"
            alt="Real photograph of a healthcare professional assisting with a blood donation"
            className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-700 group-hover:scale-[1.035]"
            loading="eager"
            fetchPriority="high"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#170d10]/90 via-[#2b1118]/65 to-transparent" />
          <div className="relative flex min-h-[390px] max-w-[660px] flex-col items-start justify-center p-7 text-white sm:min-h-[450px] sm:p-10 lg:p-12">
            <span className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3.5 py-2 text-[10px] font-bold uppercase tracking-[.2em] text-white/90 backdrop-blur-md">
              <span className="h-2 w-2 rounded-full bg-[#ff6974] shadow-[0_0_14px_#ff6974]" /> A community that cares
            </span>
            <h2 className="max-w-[580px] font-display text-[38px] leading-[1.06] font-semibold tracking-tight sm:text-[52px] lg:text-[60px]">
              One donation.<br /><span className="text-[#ffb6bb]">Countless</span> possibilities.
            </h2>
            <p className="mt-5 max-w-[440px] text-[15px] leading-7 text-white/80 sm:text-[17px]">
              Bring donors and people in need closer. Find support, respond to emergencies and help make every connection count.
            </p>
            <div className="mt-8 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
              <Link to="/request" className="inline-flex min-h-[52px] items-center justify-center rounded-full bg-[#d92535] px-7 text-[14px] font-semibold text-white shadow-lg shadow-black/20 transition hover:-translate-y-0.5 hover:bg-[#bd1d2b]">
                Request blood <span aria-hidden="true" className="ml-2">→</span>
              </Link>
              <Link to="/donors" className="inline-flex min-h-[52px] items-center justify-center rounded-full border border-white/45 bg-white/10 px-7 text-[14px] font-semibold text-white backdrop-blur-md transition hover:bg-white/20">
                Find a donor
              </Link>
            </div>
          </div>
          <span className="absolute bottom-5 right-6 hidden text-[10px] font-semibold uppercase tracking-[.22em] text-white/65 sm:block">Real care. Real people. Real impact.</span>
        </section>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
          <section className="bl-image-card overflow-hidden">
            <div className="relative h-[170px] overflow-hidden sm:h-[190px] lg:h-[205px]">
              <img
                src="https://images.pexels.com/photos/6129678/pexels-photo-6129678.jpeg?auto=compress&dpr=1&h=750&w=1260"
                alt="Nurse checking a patient's blood pressure in a hospital room"
                className="h-full w-full object-cover transition-transform duration-700 hover:scale-105"
                loading="lazy"
              />
              <span className="absolute bottom-3 left-3 rounded-full border border-white/40 bg-white/90 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#a51c2b]">Care starts here</span>
            </div>
            <div className="p-4 sm:p-5">
              <p className="font-display text-[20px] font-semibold">Support at every step</p>
              <p className="mt-1 text-[13px] leading-5 text-muted-foreground">Clear information and a thoughtful experience for donors and families.</p>
            </div>
          </section>
          <section className="bl-image-card overflow-hidden">
            <div className="relative h-[170px] overflow-hidden sm:h-[190px] lg:h-[205px]">
              <img
                src="https://images.pexels.com/photos/14580771/pexels-photo-14580771.jpeg?auto=compress&dpr=1&h=750&w=1260"
                alt="Close-up photograph of a healthcare professional drawing blood with gloves"
                className="h-full w-full object-cover object-center transition-transform duration-700 hover:scale-105"
                loading="lazy"
              />
              <span className="absolute bottom-3 left-3 rounded-full border border-white/40 bg-white/90 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#a51c2b]">Every drop matters</span>
            </div>
            <div className="p-4 sm:p-5">
              <p className="font-display text-[20px] font-semibold">Make a life-saving connection</p>
              <p className="mt-1 text-[13px] leading-5 text-muted-foreground">Help the right people connect when time matters most.</p>
            </div>
          </section>
        </div>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <button
          type="button"
          onClick={() => setVoice(true)}
          className="flex h-[52px] items-center gap-3 rounded-full border border-border bg-card pr-5 pl-2 text-left"
        >
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary-soft text-primary">
            <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
              <rect x="9" y="3" width="6" height="11" rx="3" />
              <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
            </svg>
          </span>
          <span className="text-[15px] font-medium">Tamil &amp; English voice commands</span>
        </button>

        <div className="grid grid-cols-2 gap-3">
          <Link to="/requests" className="bl-card rounded-[20px] border border-border bg-card p-4">
            <p className="font-display text-[40px] leading-none font-bold">{active.length}</p>
            <p className="mt-2 text-[14px] text-muted-foreground">Active requests</p>
          </Link>
          <Link to="/donors" className="bl-card rounded-[20px] border border-border bg-card p-4">
            <p className="font-display text-[40px] leading-none font-bold">{donorsReady}</p>
            <p className="mt-2 text-[14px] text-muted-foreground">Donors ready</p>
          </Link>
        </div>
      </div>

      <div className="mt-4">
        {active.length === 0 ? (
          <EmptyState>No active requests. When an emergency is raised, server request history will appear here.</EmptyState>
        ) : (
          <div className="space-y-2">
            {active.map((r) => (
              <Link
                key={r.localId}
                to="/requests/$id"
                params={{ id: r.localId }}
                className="flex min-h-[60px] items-center gap-3 rounded-[16px] border border-border bg-card px-4 py-3"
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary-soft">
                  <Drop size={18} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-medium">
                    {r.bloodGroup} · {r.units} unit{r.units === 1 ? "" : "s"} · {r.hospitalName}
                  </p>
                  <p className="truncate text-[12px] text-muted-foreground">
                    {r.urgency} · {r.status === "connecting" ? "Connecting to matching service" : r.status}
                  </p>
                </div>
                <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24" className="text-muted-foreground">
                  <path d="M9 6l6 6-6 6" />
                </svg>
              </Link>
            ))}
          </div>
        )}
      </div>

      <div className="mt-4 grid grid-cols-4 gap-2.5">
        {quick.map((q) => (
          <Link key={q.to} to={q.to} className="flex min-h-[86px] flex-col items-center justify-center gap-2 rounded-[20px] border border-border bg-card px-1 py-3 text-center text-[13px] font-medium leading-tight">
            <svg width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" viewBox="0 0 24 24" aria-hidden>
              <path d={q.d} />
              {"c" in q && <circle cx="12" cy="10" r="2.5" />}
              {"h" in q && <circle cx="12" cy="8" r="4" />}
            </svg>
            {q.label}
          </Link>
        ))}
      </div>
      <VoiceAssistant open={voice} onClose={() => setVoice(false)} />
    </>
  );
}
