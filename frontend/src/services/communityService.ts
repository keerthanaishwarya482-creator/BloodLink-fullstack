
import { apiFetch, isApiConnected } from "./config";
import type { BloodGroup } from "@/lib/blood";

export interface Community {
  id: string;
  name: string;
  area: string;
  memberCount: number;
  distribution: Partial<Record<BloodGroup, number>>;
  joined: boolean;
}

export const communityService = {
  async list(): Promise<Community[]> {
    if (!isApiConnected()) return [];
    return apiFetch<Community[]>("/communities");
  },

  async create(input: { name: string; area: string }): Promise<Community> {
    return apiFetch<Community>("/communities", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  async update(
    id: string,
    input: { name?: string; area?: string }
  ): Promise<Community> {
    return apiFetch<Community>(`/communities/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    });
  },

  async delete(id: string): Promise<void> {
    await apiFetch(`/communities/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  },

  async join(id: string): Promise<void> {
    await apiFetch(`/communities/${encodeURIComponent(id)}/join`, {
      method: "POST",
    });
  },

  async leave(id: string): Promise<void> {
    await apiFetch(`/communities/${encodeURIComponent(id)}/leave`, {
      method: "POST",
    });
  },
};
