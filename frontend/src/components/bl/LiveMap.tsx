import { useEffect, useRef } from "react";
import type { Map as LMap, LayerGroup } from "leaflet";
import type { Coords } from "@/services/locationService";
import { cn } from "@/lib/utils";

interface Props {
  user: Coords | null;
  hospital: Coords | null;
  donors: Array<{ id: string; approx: Coords }>;
  locating: boolean;
  onAllowLocation: () => void;
  className?: string;
}

const RUBY = "#C51D24";
const INK = "#0F1B2B";
const GREEN = "#2E8B57";

/** OpenStreetMap via Leaflet. Donors render only as ~1 km proximity rings until they accept. */
export function LiveMap({ user, hospital, donors, locating, onAllowLocation, className }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<LMap | null>(null);
  const layer = useRef<LayerGroup | null>(null);
  const center = user ?? hospital;

  useEffect(() => {
    if (!center || !el.current) return;
    let cancelled = false;
    void import("leaflet").then(({ default: L }) => {
      if (cancelled || !el.current) return;
      if (!map.current) {
        map.current = L.map(el.current, { zoomControl: false, attributionControl: true }).setView([center.lat, center.lng], 13);
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution: "© OpenStreetMap contributors",
        }).addTo(map.current);
        layer.current = L.layerGroup().addTo(map.current);
      }
      const g = layer.current!;
      g.clearLayers();
      const pts: Array<[number, number]> = [];
      for (const d of donors) {
        L.circle([d.approx.lat, d.approx.lng], { radius: 700, color: GREEN, weight: 1.5, fillColor: GREEN, fillOpacity: 0.12 }).addTo(g);
        pts.push([d.approx.lat, d.approx.lng]);
      }
      if (hospital) {
        L.marker([hospital.lat, hospital.lng], {
          icon: L.divIcon({
            className: "",
            iconSize: [34, 34],
            iconAnchor: [17, 34],
            html: `<div style="width:34px;height:34px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:${RUBY};display:grid;place-items:center;border:2px solid #FFFDF8"><span style="transform:rotate(45deg);color:#FFFDF8;font:700 15px Inter">H</span></div>`,
          }),
          title: "Hospital",
        }).addTo(g);
        pts.push([hospital.lat, hospital.lng]);
      }
      if (user) {
        L.circleMarker([user.lat, user.lng], { radius: 8, color: "#FFFDF8", weight: 3, fillColor: INK, fillOpacity: 1 }).addTo(g);
        pts.push([user.lat, user.lng]);
      }
      if (pts.length > 1) map.current.fitBounds(pts, { padding: [36, 36], maxZoom: 15 });
      else map.current.setView([center.lat, center.lng], 14);
    });
    return () => {
      cancelled = true;
    };
  }, [center?.lat, center?.lng, hospital?.lat, hospital?.lng, user?.lat, user?.lng, donors]);

  useEffect(() => () => {
    map.current?.remove();
    map.current = null;
  }, []);

  const recenter = () => {
    if (user && map.current) map.current.setView([user.lat, user.lng], 15);
    else onAllowLocation();
  };

  return (
    <div className={cn("relative isolate h-[202px] overflow-hidden rounded-[20px] border border-border bg-card", className)}>
      {center ? (
        <>
          <div ref={el} className="absolute inset-0 z-0" aria-label="Map" role="region" />
          <button
            type="button"
            onClick={recenter}
            aria-label="Show my location"
            className="absolute top-3 right-3 z-[500] grid h-10 w-10 place-items-center rounded-full border border-border bg-card shadow-sm"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <circle cx="12" cy="12" r="3.5" />
              <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
            </svg>
          </button>
        </>
      ) : (
        <div className="absolute inset-0">
          <svg className="absolute inset-0 h-full w-full" preserveAspectRatio="none" viewBox="0 0 330 202" aria-hidden>
            <g className="stroke-muted" strokeWidth="5" fill="none" style={{ stroke: "color-mix(in oklab, var(--sand) 55%, var(--card))" }}>
              <path d="M85 0 L112 202M160 0 L175 202M232 0 L215 202M0 55 L330 90M0 112 L330 15M0 155 L330 130" />
            </g>
          </svg>
          <div className="relative flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
            <span className="grid h-10 w-10 place-items-center rounded-full border border-border bg-muted">
              <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
                <path d="M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11z" />
                <circle cx="12" cy="10" r="2.5" />
              </svg>
            </span>
            <p className="font-display text-[15px] font-bold">Location access needed</p>
            <button
              type="button"
              onClick={onAllowLocation}
              disabled={locating}
              className="h-10 rounded-full bg-secondary px-5 text-[14px] font-semibold text-secondary-foreground disabled:opacity-60"
            >
              {locating ? "Locating…" : "Allow location"}
            </button>
          </div>
          <span className="absolute right-3 bottom-2 text-[10px] text-muted-foreground">© OpenStreetMap</span>
        </div>
      )}
    </div>
  );
}
