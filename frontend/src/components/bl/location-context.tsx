import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { locationService, type Coords, type LocationPermission } from "@/services/locationService";

interface LocationState {
  status: LocationPermission | "locating" | "error";
  coords: Coords | null;
  error: string | null;
  request: () => Promise<Coords | null>;
}

const Ctx = createContext<LocationState | null>(null);

export function LocationProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<LocationState["status"]>("unknown");
  const [coords, setCoords] = useState<Coords | null>(null);
  const [error, setError] = useState<string | null>(null);

  const request = useCallback(async () => {
    setStatus("locating");
    setError(null);
    try {
      const c = await locationService.getCurrent();
      setCoords(c);
      setStatus("granted");
      return c;
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Location unavailable";
      setError(msg);
      setStatus(msg.includes("denied") ? "denied" : "error");
      return null;
    }
  }, []);

  useEffect(() => {
    void locationService.permission().then((p) => {
      setStatus(p);
      if (p === "granted") void request();
    });
  }, [request]);

  return <Ctx.Provider value={{ status, coords, error, request }}>{children}</Ctx.Provider>;
}

export function useUserLocation(): LocationState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useUserLocation outside LocationProvider");
  return v;
}
