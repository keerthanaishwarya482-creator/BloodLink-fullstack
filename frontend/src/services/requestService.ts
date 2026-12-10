import { apiFetch, isApiConnected } from "./config";
import { readStore, writeStore } from "./storage";
import { authService } from "./authService";
import type { BloodComponent, BloodGroup, Urgency } from "@/lib/blood";
import type { EscalationStep } from "@/lib/escalation";

export type RequestStatus = "connecting" | "matching" | "escalating" | "accepted" | "fulfilled" | "cancelled";
export interface RequestInput {
  bloodGroup: BloodGroup;
  component: BloodComponent;
  units: number;
  hospitalName: string;
  hospitalLocation: string;
  city: string;
  hospitalLat: number | null;
  hospitalLng: number | null;
  date: string;
  time: string;
  urgency: Urgency;
  contactName: string;
  contactPhone: string;
  message: string;
}
export interface EmergencyRequest extends RequestInput {
  localId: string;
  requestId: string | null;
  /** Guest request token; stored locally and sent only in a request header. */
  requestAccessToken?: string | null;
  createdAt: string;
  status: RequestStatus;
  queue: EscalationStep[];
  acceptedContact: { name: string; phone: string } | null;
  lastError: string | null;
}
interface ApiRequest {
  id: string;
  patientBloodGroup: BloodGroup;
  patientName?: string;
  units: number;
  hospital: string;
  hospitalLocation?: string;
  city: string;
  urgency: "NORMAL" | "URGENT" | "CRITICAL";
  neededBy: string | null;
  status: "PENDING" | "MATCHED" | "COMPLETED" | "CANCELLED";
  contactPhone?: string;
  notes?: string;
  createdAt: string;
  matchedDonor?: string | null;
}

const KEY = "bl.requests";
const all = () => readStore<EmergencyRequest[]>(KEY, []);
const save = (list: EmergencyRequest[]) => writeStore(KEY, list);
function patch(localId: string, p: Partial<EmergencyRequest>): EmergencyRequest | null {
  const list = all();
  const i = list.findIndex((r) => r.localId === localId);
  if (i < 0) return null;
  const next = { ...list[i], ...p };
  list[i] = next;
  save(list);
  return next;
}
const fromStatus = (s: ApiRequest["status"]): RequestStatus =>
  s === "MATCHED" ? "accepted" : s === "COMPLETED" ? "fulfilled" : s === "CANCELLED" ? "cancelled" : "matching";
function applyRemote(localId: string, r: ApiRequest): EmergencyRequest | null {
  return patch(localId, { requestId: r.id, status: fromStatus(r.status), createdAt: r.createdAt || new Date().toISOString(), lastError: null });
}
function guestHeaders(token?: string | null): Record<string, string> {
  return token ? { "X-Request-Access-Token": token } : {};
}

export const ACTIVE: RequestStatus[] = ["connecting", "matching", "escalating", "accepted"];
export const requestService = {
  list(): EmergencyRequest[] { return all().sort((a, b) => b.createdAt.localeCompare(a.createdAt)); },
  get(localId: string): EmergencyRequest | null { return all().find((r) => r.localId === localId) ?? null; },
  activeCount(): number { return all().filter((r) => ACTIVE.includes(r.status)).length; },
  create(input: RequestInput): EmergencyRequest {
    const req: EmergencyRequest = {
      ...input,
      localId: `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      requestId: null,
      requestAccessToken: null,
      createdAt: new Date().toISOString(),
      status: "connecting",
      queue: [],
      acceptedContact: null,
      lastError: null,
    };
    save([req, ...all()]);
    return req;
  },
  async submit(localId: string): Promise<EmergencyRequest | null> {
    const req = this.get(localId);
    if (!req) return null;
    if (!isApiConnected()) return patch(localId, { lastError: "The BloodLink API is not configured. Your request is only saved on this device." });
    try {
      const urgency = req.urgency === "Critical" ? "CRITICAL" : req.urgency === "Urgent" ? "URGENT" : "NORMAL";
      const body = {
        patientName: req.contactName,
        patientBloodGroup: req.bloodGroup,
        units: req.units,
        hospital: req.hospitalName,
        hospitalLocation: req.hospitalLocation,
        city: req.city,
        urgency,
        contactPhone: req.contactPhone.replace(/[\s-]/g, ""),
        neededBy: req.date || undefined,
        notes: [req.component, `Time: ${req.time}`, req.message].filter(Boolean).join(" | ").slice(0, 500),
      };
      const response = await apiFetch<{ request: ApiRequest; requestAccessToken: string }>("/requests/guest", {
        method: "POST",
        body: JSON.stringify(body),
      });
      const saved = patch(localId, { requestId: response.request.id, requestAccessToken: response.requestAccessToken, status: fromStatus(response.request.status), createdAt: response.request.createdAt || new Date().toISOString(), lastError: null });
      const candidates = await apiFetch<{ matches: Array<{ donorId: string; name: string }> }>(`/requests/guest/${encodeURIComponent(response.request.id)}/matches`, {
        headers: guestHeaders(response.requestAccessToken),
      }).catch(() => ({ matches: [] }));
      return patch(localId, { queue: candidates.matches.map((d) => ({ donorId: d.donorId, alias: d.name, state: "queued" as const })) }) ?? saved;
    } catch (e) {
      return patch(localId, { lastError: e instanceof Error ? e.message : "Couldn't submit the request to BloodLink." });
    }
  },
  async refresh(localId: string): Promise<EmergencyRequest | null> {
    const req = this.get(localId);
    if (!req?.requestId || !isApiConnected() || !ACTIVE.includes(req.status)) return req;
    const headers = guestHeaders(req.requestAccessToken);
    const base = req.requestAccessToken
      ? `/requests/guest/${encodeURIComponent(req.requestId)}`
      : `/requests/${encodeURIComponent(req.requestId)}`;
    const response = await apiFetch<{ request: ApiRequest }>(base, { headers });
    applyRemote(localId, response.request);
    if (response.request.status !== "PENDING") return this.get(localId);
    const matchesPath = req.requestAccessToken
      ? `${base}/matches`
      : `/requests/matches?requestId=${encodeURIComponent(req.requestId)}`;
    const candidates = await apiFetch<{ matches: Array<{ donorId: string; name: string }> }>(matchesPath, { headers }).catch(() => ({ matches: [] }));
    return patch(localId, { queue: candidates.matches.map((d) => ({ donorId: d.donorId, alias: d.name, state: "queued" as const })) });
  },
  async syncMine(): Promise<EmergencyRequest[]> {
    const profile = authService.getProfile();
    if (!isApiConnected() || !profile.signedIn || !["Patient", "Admin"].includes(profile.role)) return this.list();
    const response = await apiFetch<{ requests: ApiRequest[] }>("/requests");
    const existing = all();
    const mapped = response.requests.map((r) => {
      const known = existing.find((x) => x.requestId === r.id);
      if (known) { applyRemote(known.localId, r); return this.get(known.localId)!; }
      const note = (r.notes || "").split(" | ");
      const needed = (r.neededBy || new Date().toISOString().slice(0, 10)).split("T");
      const item: EmergencyRequest = {
        localId: `remote-${r.id}`, requestId: r.id, requestAccessToken: null,
        bloodGroup: r.patientBloodGroup, component: (note[0] as BloodComponent) || "Whole blood", units: r.units,
        hospitalName: r.hospital, hospitalLocation: r.hospitalLocation || r.city, city: r.city,
        hospitalLat: null, hospitalLng: null, date: needed[0], time: (note[1] || "").replace(/^Time: /, ""),
        urgency: r.urgency === "CRITICAL" ? "Critical" : r.urgency === "URGENT" ? "Urgent" : "Standard",
        contactName: r.patientName || "", contactPhone: r.contactPhone || "", message: note.slice(2).join(" | "),
        createdAt: r.createdAt, status: fromStatus(r.status), queue: [], acceptedContact: null, lastError: null,
      };
      return item;
    });
    const remoteIds = new Set(mapped.map((x) => x.requestId));
    const merged = [...mapped, ...existing.filter((x) => !x.requestId || !remoteIds.has(x.requestId))];
    save(merged);
    return this.list();
  },
  async escalate(localId: string, _queue: EscalationStep[]): Promise<EmergencyRequest | null> { return this.get(localId); },
  async markFulfilled(localId: string): Promise<void> {
    const req = this.get(localId);
    if (!req?.requestId) throw new Error("This request has not been submitted to the server.");
    throw new Error("Only an authorized administrator can mark a blood request completed.");
  },
  async cancel(localId: string): Promise<void> {
    const req = this.get(localId);
    if (!req) return;
    if (req.requestId && req.requestAccessToken && isApiConnected()) {
      await apiFetch(`/requests/guest/${encodeURIComponent(req.requestId)}/cancel`, {
        method: "PATCH",
        headers: guestHeaders(req.requestAccessToken),
      });
    } else if (req.requestId && isApiConnected()) {
      await apiFetch(`/requests/${encodeURIComponent(req.requestId)}/status`, { method: "PATCH", body: JSON.stringify({ status: "CANCELLED" }) });
    }
    patch(localId, { status: "cancelled" });
  },
};
