import { NOMINATIM_URL } from "./config";

export interface Coords { lat: number; lng: number; accuracy?: number }
export type LocationPermission = "unknown" | "prompt" | "granted" | "denied" | "unsupported";

export const locationService = {
  async permission(): Promise<LocationPermission> {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) return "unsupported";
    try {
      const s = await navigator.permissions.query({ name: "geolocation" as PermissionName });
      return s.state as LocationPermission;
    } catch {
      return "unknown";
    }
  },
  getCurrent(): Promise<Coords> {
    return new Promise((resolve, reject) => {
      if (!("geolocation" in navigator)) return reject(new Error("Location is not supported on this device."));
      navigator.geolocation.getCurrentPosition(
        (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
        (e) =>
          reject(
            new Error(
              e.code === e.PERMISSION_DENIED
                ? "Location permission was denied. Allow it in your browser settings."
                : "We couldn't find your location. Try again.",
            ),
          ),
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
      );
    });
  },
  async reverseGeocode(c: Coords): Promise<string> {
    const res = await fetch(
      `${NOMINATIM_URL}/reverse?format=jsonv2&lat=${c.lat}&lon=${c.lng}&zoom=16&addressdetails=0`,
      { headers: { Accept: "application/json" } },
    );
    if (!res.ok) throw new Error("Couldn't look up this address.");
    const d = (await res.json()) as { display_name?: string };
    return d.display_name ?? `${c.lat.toFixed(4)}, ${c.lng.toFixed(4)}`;
  },
  async geocode(query: string): Promise<Coords | null> {
    const res = await fetch(`${NOMINATIM_URL}/search?format=jsonv2&limit=1&q=${encodeURIComponent(query)}`);
    if (!res.ok) return null;
    const d = (await res.json()) as Array<{ lat: string; lon: string }>;
    const first = d[0];
    return first ? { lat: Number(first.lat), lng: Number(first.lon) } : null;
  },
  /** Snap to a ~1 km grid so a donor's exact position is never shown before acceptance. */
  approximate(c: Coords, gridKm = 1): Coords {
    const step = gridKm / 111;
    return { lat: Math.round(c.lat / step) * step, lng: Math.round(c.lng / step) * step };
  },
  distanceKm(a: Coords, b: Coords): number {
    const R = 6371;
    const dLat = ((b.lat - a.lat) * Math.PI) / 180;
    const dLng = ((b.lng - a.lng) * Math.PI) / 180;
    const h =
      Math.sin(dLat / 2) ** 2 +
      Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  },
};
