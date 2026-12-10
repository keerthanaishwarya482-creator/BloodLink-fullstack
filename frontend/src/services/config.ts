/** BloodLink API client. Set VITE_BLOODLINK_API_URL to the versioned API root. */
export const API_URL: string = (import.meta.env["VITE_BLOODLINK_API_URL"] as string | undefined) ?? "";
export const NOMINATIM_URL: string =
  (import.meta.env["VITE_NOMINATIM_URL"] as string | undefined) ?? "https://nominatim.openstreetmap.org";

export const isApiConnected = (): boolean => API_URL.length > 0;

export class ServiceNotConnectedError extends Error {
  constructor() {
    super("The BloodLink API is not configured. Set VITE_BLOODLINK_API_URL to your /api/v1 URL.");
    this.name = "ServiceNotConnectedError";
  }
}

let refreshInFlight: Promise<string | null> | null = null;
async function refreshAccessToken(): Promise<string | null> {
  if (typeof window === "undefined" || !isApiConnected()) return null;
  if (!refreshInFlight) {
    refreshInFlight = fetch(`${API_URL.replace(/\/$/, "")}/auth/refresh`, {
      method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
    }).then(async (response) => {
      if (!response.ok) return null;
      const body = await response.json() as { accessToken?: string };
      if (body.accessToken) window.localStorage.setItem("bl.token", body.accessToken);
      return body.accessToken ?? null;
    }).catch(() => null).finally(() => { refreshInFlight = null; });
  }
  return refreshInFlight;
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!isApiConnected()) throw new ServiceNotConnectedError();
  const url = `${API_URL.replace(/\/$/, "")}${path.startsWith("/") ? path : `/${path}`}`;
  const send = (token: string | null) => fetch(url, {
    ...init,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init.headers ?? {}),
    },
  });
  let token = typeof window !== "undefined" ? window.localStorage.getItem("bl.token") : null;
  let response = await send(token);
  if (response.status === 401 && !path.startsWith("/requests/guest") && path !== "/auth/login" && path !== "/auth/register" && path !== "/auth/refresh") {
    token = await refreshAccessToken();
    if (token) response = await send(token);
  }
  if (!response.ok) {
    const raw = await response.text().catch(() => "");
    let message = `Request failed (${response.status})`;
    try {
      const parsed = JSON.parse(raw) as { error?: { message?: string } };
      message = parsed.error?.message ?? message;
    } catch { if (raw) message += `: ${raw.slice(0, 160)}`; }
    throw new Error(message);
  }
  if (response.status === 204) return undefined as T;
  return await response.json() as T;
}
