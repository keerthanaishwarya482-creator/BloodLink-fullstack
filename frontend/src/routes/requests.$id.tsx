import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { summarize } from "@/lib/escalation";
import { STATUS_LABEL } from "@/lib/status";
import { useStored } from "@/components/bl/hooks";
import { useUserLocation } from "@/components/bl/location-context";
import { LiveMap } from "@/components/bl/LiveMap";
import { Spinner } from "@/components/bl/ui";
import { isApiConnected } from "@/services/config";
import { ACTIVE, requestService, type EmergencyRequest } from "@/services/requestService";
import { donorService, type Donor } from "@/services/donorService";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export const Route = createFileRoute("/requests/$id")({
  head: () => ({
    meta: [
      { title: "Request status – BloodLink" },
      { name: "description", content: "Track your saved blood request and server-side donor eligibility results." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Request status – BloodLink" },
      { property: "og:description", content: "Track your blood request and donor eligibility results." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: RequestStatusPage,
});

function RequestStatusPage() {
  const { id } = Route.useParams();
  const read = useCallback(() => requestService.get(id), [id]);
  const [req, reload] = useStored<EmergencyRequest | null | undefined>(read, undefined);
  if (req === undefined)
    return (
      <div className="grid min-h-[60vh] place-items-center">
        <Spinner />
      </div>
    );
  if (req === null)
    return (
      <div className="pt-16 text-center">
        <h1 className="font-display text-[26px] font-bold">Request not found</h1>
        <p className="mt-2 text-[14px] text-muted-foreground">It may have been made on another device.</p>
        <Link to="/requests" className="mt-6 inline-flex h-11 items-center rounded-full bg-primary px-5 text-[14px] font-semibold text-primary-foreground">
          View my requests
        </Link>
      </div>
    );
  return <Status req={req} reload={reload} />;
}

function Status({ req, reload }: { req: EmergencyRequest; reload: () => void }) {
  const navigate = useNavigate();
  const loc = useUserLocation();
  const [view, setView] = useState<"map" | "list">("map");
  const [donors, setDonors] = useState<Donor[]>([]);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const connected = isApiConnected();
  const active = ACTIVE.includes(req.status);
  const s = useMemo(() => summarize(req.queue, Date.now(), 300), [req.queue]);
  const hospital = req.hospitalLat != null && req.hospitalLng != null ? { lat: req.hospitalLat, lng: req.hospitalLng } : null;

  // Poll the matching service while the request is active.
  useEffect(() => {
    if (!connected || !active) return;
    const t = setInterval(() => void requestService.refresh(req.localId).catch(() => undefined), 5000);
    return () => clearInterval(t);
  }, [connected, active, req.localId]);

  // Nearby compatible donors for the map (approximate positions only).
  useEffect(() => {
    donorService
      .findNearby({ near: hospital ?? loc.coords, recipient: req.bloodGroup, radiusKm: 15 })
      .then(setDonors)
      .catch(() => setDonors([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [req.bloodGroup, req.hospitalLat, req.hospitalLng, loc.coords?.lat]);

  const statusLabel = !connected && req.status === "connecting" ? "Connecting" : STATUS_LABEL[req.status];
  const matchTitle = !connected
    ? "Waiting for the matching service"
    : req.lastError
      ? "Couldn't reach the matching service"
      : req.status === "accepted"
        ? "A donor has been assigned. Arrange a confirmed appointment."
        : s.accepted
          ? `${s.accepted.alias} accepted`
          : s.current
          ? `Waiting for ${s.current.alias}`
          : s.exhausted
            ? "Potential donors are awaiting administrator assignment"
            : req.status === "fulfilled"
              ? "Request fulfilled"
              : req.status === "cancelled"
                ? "Search stopped"
                : "Finding eligible donor candidates";
  const unlocked = !!req.acceptedContact;

  return (
    <div className="pb-4">
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 pt-5 pb-4">
        <div className="min-w-0">
          <h1 className="font-display text-[28px] leading-[34px] font-bold">Request status</h1>
          <p className="mt-1 truncate text-[14px] text-muted-foreground">{req.requestId ? `Request ID ${req.requestId}` : "Request ID assigned once confirmed"}</p>
        </div>
        <span
          className={cn(
            "mt-1 flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-semibold",
            req.status === "fulfilled" || req.status === "accepted"
              ? "border-success/40 bg-card text-success"
              : req.status === "cancelled"
                ? "border-border bg-card text-muted-foreground"
                : "border-primary/30 bg-primary-soft text-primary",
          )}
        >
          <span className={cn("h-2 w-2 rounded-full bg-current", active && "animate-pulse")} />
          {statusLabel}
        </span>
      </header>

      <p className="-mt-1 mb-4 text-[13px] text-muted-foreground">
        {req.bloodGroup} · {req.units} × {req.component} · {req.hospitalName} · {req.urgency}
      </p>

      <div className="grid grid-cols-2 rounded-full border border-border bg-card p-1" role="tablist">
        {(["map", "list"] as const).map((v) => (
          <button key={v} role="tab" aria-selected={view === v} type="button" onClick={() => setView(v)} className={cn("h-10 rounded-full text-[15px] font-semibold", view === v ? "bg-secondary text-secondary-foreground" : "text-muted-foreground")}>
            {v === "map" ? "Map" : "List"}
          </button>
        ))}
      </div>

      <div className="mt-3">
        {view === "map" ? (
          <LiveMap user={loc.coords} hospital={hospital} donors={donors.filter((d) => d.approx !== null).map((d) => ({ ...d, approx: d.approx! }))} locating={loc.status === "locating"} onAllowLocation={() => void loc.request()} />
        ) : (
          <div className="min-h-[202px] rounded-[20px] border border-border bg-card p-3">
            {req.queue.length === 0 && donors.length === 0 ? (
              <p className="grid min-h-[176px] place-items-center px-6 text-center text-[14px] text-muted-foreground">
                No donors matched yet. Compatible donors appear here as the matching service finds them.
              </p>
            ) : (
              <ul className="space-y-2">
                {(req.queue.length ? req.queue : donors.map((d) => ({ donorId: d.id, alias: d.alias, state: "queued" as const, distanceKm: d.distanceKm }))).map((d) => (
                  <li key={d.donorId} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-[14px] bg-muted px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-[14px] font-medium">{d.alias}</p>
                      <p className="text-[12px] text-muted-foreground">{d.distanceKm != null ? `~${d.distanceKm.toFixed(1)} km away` : "Donor location is not stored by this API"}</p>
                    </div>
                    <span className="text-[12px] font-semibold capitalize text-muted-foreground">{d.state}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      <section className={cn("mt-4 rounded-[20px] p-5", req.status === "cancelled" ? "border border-border bg-card" : "bg-primary text-primary-foreground")}>
        <p className="text-[12px] font-semibold tracking-[0.2em] uppercase opacity-80">{s.accepted ? "Matched" : "Matching"}</p>
        <h2 className="mt-2 font-display text-[24px] leading-[30px] font-bold">{matchTitle}</h2>
        {active && <p className="mt-2 text-[14px]">Waiting for an authorized donor assignment. Candidate records are not contacted automatically.</p>}
        {active && (
          <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-primary-foreground/25">
            <div className="h-full w-1/3 animate-pulse rounded-full bg-primary-foreground" />
          </div>
        )}
        {active && (!connected || req.lastError) && (
          <div className="mt-4 text-[13px] leading-[19px] opacity-90">
            {!connected
              ? "The BloodLink API is not configured. This request is saved only on this device and has not reached the database."
              : req.lastError
                ? `BloodLink could not confirm that this request was saved: ${req.lastError}`
                : "The request is saved, but the matching service has not returned a result yet."}
            {connected && (
              <button
                type="button"
                disabled={retrying}
                onClick={() => {
                  setRetrying(true);
                  void requestService.submit(req.localId).finally(() => {
                    setRetrying(false);
                    reload();
                  });
                }}
                className="ml-2 font-semibold underline"
              >
                {retrying ? "Retrying…" : "Retry"}
              </button>
            )}
          </div>
        )}
      </section>

      <section className="mt-4 rounded-[20px] border border-border bg-card p-5">
        <h2 className="font-display text-[19px] font-bold">Potential donor matches</h2>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="rounded-[14px] bg-muted p-3">
            <p className="text-[14px] text-muted-foreground">Current</p>
            <p className="mt-1 truncate text-[15px] font-semibold">{s.current?.alias ?? "—"}</p>
          </div>
          <div className="rounded-[14px] bg-muted p-3">
            <p className="text-[14px] text-muted-foreground">Next</p>
            <p className="mt-1 truncate text-[15px] font-semibold">{s.next?.alias ?? "—"}</p>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-4">
          <div>
            <p className="font-display text-[20px] font-bold">{req.queue.length ? s.contacted : "—"}</p>
            <p className="text-[14px] text-muted-foreground">Contacted</p>
          </div>
          <div>
            <p className="font-display text-[20px] font-bold">{req.queue.length ? s.responded : "—"}</p>
            <p className="text-[14px] text-muted-foreground">Responded</p>
          </div>
        </div>
      </section>

      <section className={cn("mt-4 rounded-[20px] p-4", unlocked ? "border border-success/40 bg-card" : "border border-dashed border-border")}>
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-border bg-card">
            <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" viewBox="0 0 24 24"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>
          </span>
          <p className="text-[15px] font-medium">
            {unlocked ? `${req.acceptedContact!.name} accepted and agreed to share contact` : "Donor contact details are not exposed by the current API"}
          </p>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2">
          <ContactBtn href={unlocked ? `tel:${req.acceptedContact!.phone}` : undefined}>Call</ContactBtn>
          <ContactBtn href={unlocked ? `sms:${req.acceptedContact!.phone}` : undefined}>Message</ContactBtn>
          <ContactBtn
            href={hospital ? `https://www.openstreetmap.org/?mlat=${hospital.lat}&mlon=${hospital.lng}#map=16/${hospital.lat}/${hospital.lng}` : `https://www.openstreetmap.org/search?query=${encodeURIComponent(req.hospitalLocation)}`}
          >
            Hospital
          </ContactBtn>
        </div>
      </section>

      {active ? (
        <button type="button" onClick={() => setConfirmCancel(true)} className="mt-4 h-[52px] w-full rounded-full border border-primary/40 bg-card text-[16px] font-semibold text-primary">
          Stop search / Cancel request
        </button>
      ) : (
        <Link to="/request" className="mt-4 flex h-[52px] w-full items-center justify-center rounded-[14px] bg-primary text-[15px] font-semibold text-primary-foreground">
          Start a new request
        </Link>
      )}

      <AlertDialog open={confirmCancel} onOpenChange={setConfirmCancel}>
        <AlertDialogContent className="rounded-[20px] border-border bg-card">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display">Stop searching for donors?</AlertDialogTitle>
            <AlertDialogDescription>This will mark the request as cancelled in the BloodLink database.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-[14px]">Keep searching</AlertDialogCancel>
            <AlertDialogAction
              className="rounded-[14px] bg-primary text-primary-foreground hover:bg-primary-hover"
              onClick={async () => {
                try {
                  await requestService.cancel(req.localId);
                  toast.success("Request cancelled");
                  await navigate({ to: "/requests" });
                } catch (error) {
                  toast.error(error instanceof Error ? error.message : "Could not cancel this request.");
                }
              }}
            >
              Cancel request
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function ContactBtn({ href, children }: { href: string | undefined; children: string }) {
  const cls = "flex h-11 items-center justify-center rounded-full border border-border text-[15px] font-medium";
  return href ? (
    <a href={href} target={href.startsWith("http") ? "_blank" : undefined} rel="noreferrer" className={cn(cls, "bg-card text-foreground")}>
      {children}
    </a>
  ) : (
    <span aria-disabled="true" className={cn(cls, "bg-muted text-muted-foreground/70")}>
      {children}
    </span>
  );
}
