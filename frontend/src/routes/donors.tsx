import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { BLOOD_GROUPS, compatibleDonors, type BloodGroup } from "@/lib/blood";
import { useUserLocation } from "@/components/bl/location-context";
import { LiveMap } from "@/components/bl/LiveMap";
import { EmptyState, LocationPill, PageTitle, Spinner } from "@/components/bl/ui";
import { donorService, type Donor } from "@/services/donorService";
import { isApiConnected } from "@/services/config";

export const Route = createFileRoute("/donors")({
  head: () => ({
    meta: [
      { title: "Find donors – BloodLink" },
      { name: "description", content: "See compatible blood donors near you, with privacy-safe approximate locations." },
      { property: "og:title", content: "Find donors – BloodLink" },
      { property: "og:description", content: "Compatible blood donors near you." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Donors,
});

function Donors() {
  const loc = useUserLocation();
  const [group, setGroup] = useState<BloodGroup | null>(null);
  const [radius, setRadius] = useState(10);
  const [view, setView] = useState<"map" | "list">("map");
  const [donors, setDonors] = useState<Donor[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isApiConnected()) return;
    setLoading(true);
    setError(null);
    donorService
      .findNearby({ near: loc.coords, recipient: group, radiusKm: radius })
      .then(setDonors)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Couldn't load donors."))
      .finally(() => setLoading(false));
  }, [loc.coords, group, radius]);

  return (
    <>
      <PageTitle title="Find Donors" sub="Only eligible, available donor profiles are listed; live locations are not stored" right={<LocationPill />} />

      <section className="rounded-[20px] border border-border bg-card p-4">
        <p className="mb-3 text-[14px] font-semibold">Patient blood group</p>
        <div className="grid grid-cols-4 gap-2">
          {BLOOD_GROUPS.map((g) => (
            <button
              key={g}
              type="button"
              aria-pressed={group === g}
              onClick={() => setGroup(group === g ? null : g)}
              className={cn("h-[42px] rounded-full border text-[14px] font-medium", group === g ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card")}
            >
              {g}
            </button>
          ))}
        </div>
        {group && <p className="mt-2 text-[12px] text-muted-foreground">Can receive from: {compatibleDonors(group).join(", ")}</p>}
        <div className="mt-4 flex items-center justify-between">
          <label htmlFor="radius" className="text-[14px] font-semibold">Distance</label>
          <span id="radius-help" className="text-[13px] text-muted-foreground">Unavailable until donor locations are supported</span>
        </div>
        <input id="radius" type="range" min={2} max={50} step={1} value={radius} disabled aria-describedby="radius-help" onChange={(e) => setRadius(Number(e.target.value))} className="mt-2 w-full accent-[var(--primary)]" />
      </section>

      <div className="mt-4 grid grid-cols-2 rounded-full border border-border bg-card p-1" role="tablist">
        {(["map", "list"] as const).map((v) => (
          <button key={v} role="tab" aria-selected={view === v} type="button" onClick={() => setView(v)} className={cn("h-10 rounded-full text-[15px] font-semibold", view === v ? "bg-secondary text-secondary-foreground" : "text-muted-foreground")}>
            {v === "map" ? "Map" : "List"}
          </button>
        ))}
      </div>

      <div className="mt-3">
        {view === "map" ? (
          <LiveMap user={loc.coords} hospital={null} donors={donors.filter((d) => d.approx !== null).map((d) => ({ ...d, approx: d.approx! }))} locating={loc.status === "locating"} onAllowLocation={() => void loc.request()} className="h-[300px] md:h-[420px]" />
        ) : loading ? (
          <div className="grid h-[160px] place-items-center"><Spinner /></div>
        ) : error ? (
          <EmptyState>{error}</EmptyState>
        ) : donors.length === 0 ? (
          <EmptyState>
            No eligible donors are currently listed for this blood group. Exact donor locations are not collected by the current API.
            <Link to="/request" className="mt-4 block font-semibold text-primary">Start Emergency Request</Link>
          </EmptyState>
        ) : (
          <ul className="space-y-2">
            {donors.map((d) => (
              <li key={d.id} className="grid min-h-[60px] grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-[16px] border border-border bg-card px-4 py-3">
                <span className="grid h-10 w-10 place-items-center rounded-full bg-primary-soft font-display text-[13px] font-bold text-primary">{d.bloodGroup}</span>
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-medium">{d.alias}</p>
                  <p className="text-[12px] text-muted-foreground">{d.distanceKm == null ? "Location not shared" : `~${d.distanceKm.toFixed(1)} km away`}</p>
                </div>
                <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase", d.available ? "bg-success text-primary-foreground" : "bg-muted text-muted-foreground")}>
                  {d.available ? "Available" : "Resting"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {view === "map" && donors.length === 0 && !loading && (
        <p className="mt-3 text-center text-[13px] text-muted-foreground">
          {error ?? "The API does not store donor coordinates, so the map shows your location only. Donor identities and blood groups are returned by the protected donor search."}
        </p>
      )}
    </>
  );
}
