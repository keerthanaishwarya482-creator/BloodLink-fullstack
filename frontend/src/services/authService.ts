import { apiFetch, isApiConnected } from "./config";
import { readStore, writeStore } from "./storage";
import type { BloodGroup } from "@/lib/blood";

export type Role = "Donor";
type AccountRole = Role | "Patient" | "Organizer" | "Admin";
export const ROLES: Role[] = ["Donor"];
export interface Profile {
  id?: string; name: string; role: AccountRole; bloodGroup: BloodGroup | null;
  phone: string; email: string; city?: string; signedIn: boolean;
}
const KEY = "bl.profile";
export const DEFAULT_PROFILE: Profile = { name: "BloodLink user", role: "Donor", bloodGroup: null, phone: "", email: "", city: "", signedIn: false };
const toApiRole = (_role: Role) => "DONOR";
const fromApiRole = (role?: string): AccountRole => role === "DONOR" ? "Donor" : role === "PATIENT" ? "Patient" : role === "ORGANIZER" ? "Organizer" : role === "ADMIN" ? "Admin" : "Donor";
function mapUser(user: Record<string, unknown>): Partial<Profile> {
  return { id: String(user.id ?? ""), name: String(user.name ?? ""), email: String(user.email ?? ""), role: fromApiRole(String(user.role ?? "PATIENT")),
    phone: String(user.phone ?? ""), city: String(user.city ?? ""), bloodGroup: (user.bloodGroup as BloodGroup | null) ?? null, signedIn: true };
}
export const authService = {
  getProfile(): Profile {
    const saved = readStore<Partial<Profile>>(KEY, {});
    return { ...DEFAULT_PROFILE, ...saved, role: saved.signedIn ? (saved.role ?? "Donor") : "Donor" };
  },
  updateProfile(patch: Partial<Profile>): Profile {
    const safePatch = { ...patch }; delete safePatch.signedIn; delete safePatch.id;
    const next = { ...this.getProfile(), ...safePatch }; writeStore(KEY, next);
    if (isApiConnected() && next.signedIn) {
      const apiPatch: Record<string, unknown> = {};
      for (const field of ["name", "phone", "city", "bloodGroup"] as const) if (field in patch) apiPatch[field] = patch[field] || (field === "phone" || field === "city" ? null : patch[field]);
      if (Object.keys(apiPatch).length) void apiFetch<{user:Record<string,unknown>}>("/users/me", { method:"PATCH", body:JSON.stringify(apiPatch) }).then(r => { const saved = { ...this.getProfile(), ...mapUser(r.user) }; writeStore(KEY, saved); }).catch(() => undefined);
    }
    return next;
  },
  switchRole(role: Role): Profile {
    const current = this.getProfile();
    // Account roles are controlled by the server; never pretend a local role switch changes authorization.
    if (current.signedIn && current.role !== role) return current;
    return this.updateProfile({ role });
  },
  async login(email: string, password: string): Promise<Profile> {
    const res = await apiFetch<{accessToken:string;user:Record<string,unknown> }>("/auth/login", { method:"POST", body:JSON.stringify({ email, password }) });
    window.localStorage.setItem("bl.token", res.accessToken);
    const next = { ...DEFAULT_PROFILE, ...mapUser(res.user) } as Profile; writeStore(KEY, next); return next;
  },
  async register(input: { name:string; email:string; password:string; role:Role; phone:string; city:string; bloodGroup?:BloodGroup }): Promise<Profile> {
    if (input.role !== "Donor") throw new Error("Only donor accounts can be created. Patients can submit emergency requests without registering.");
    const res = await apiFetch<{accessToken:string;user:Record<string,unknown> }>("/auth/register", { method:"POST", body:JSON.stringify({ ...input, role:toApiRole(input.role) }) });
    window.localStorage.setItem("bl.token", res.accessToken);
    const next = { ...DEFAULT_PROFILE, ...mapUser(res.user) } as Profile; writeStore(KEY, next); return next;
  },
  async loadMe(): Promise<Profile> {
    const res = await apiFetch<{user:Record<string,unknown> }>("/users/me");
    const next = { ...DEFAULT_PROFILE, ...mapUser(res.user) } as Profile; writeStore(KEY, next); return next;
  },
  logout(): Profile {
    const current = { ...DEFAULT_PROFILE, ...this.getProfile(), signedIn:false };
    window.localStorage.removeItem("bl.token"); writeStore(KEY, current);
    if (isApiConnected()) void apiFetch("/auth/logout", { method:"POST" }).catch(() => undefined);
    return current;
  },
};
