import { describe, expect, it } from "vitest";
import { rankCompatibleDonors } from "@/lib/donor-matching";
import type { BloodGroup } from "@/lib/blood";

const donor = (id: string, bloodGroup: BloodGroup, distanceKm: number, available: boolean) => ({ id, bloodGroup, distanceKm, available });

describe("smart donor matching", () => {
  it("filters incompatible blood groups and donors outside the requested radius", () => {
    const matches = rankCompatibleDonors([
      donor("compatible", "O-", 2, true),
      donor("wrong-group", "B+", 1, true),
      donor("too-far", "O-", 15, true),
    ], "A+", 10);
    expect(matches.map((m) => m.donor.id)).toEqual(["compatible"]);
  });

  it("prioritizes available donors, then nearer donors", () => {
    const matches = rankCompatibleDonors([
      donor("far-available", "O+", 8, true),
      donor("near-available", "A+", 2, true),
      donor("near-unavailable", "O-", 1, false),
    ], "A+", 10);
    expect(matches.map((m) => m.donor.id)).toEqual(["near-available", "far-available", "near-unavailable"]);
    expect(matches.map((m) => m.rank)).toEqual([1, 2, 3]);
  });

  it("explains each score using availability and proximity points", () => {
    const [match] = rankCompatibleDonors([donor("near", "O-", 2, true)], "A+", 10);
    expect(match.scoreBreakdown).toEqual({ availability: 1000, proximity: 480, total: 1480 });
    expect(match.score).toBe(match.scoreBreakdown.total);
  });

  it("rejects invalid radius values instead of returning misleading matches", () => {
    const candidates = [donor("valid", "O-", 2, true)];
    expect(rankCompatibleDonors(candidates, "A+", -1)).toEqual([]);
    expect(rankCompatibleDonors(candidates, "A+", Number.NaN)).toEqual([]);
  });

  it("uses a stable donor ID tie-break when scores and distances are equal", () => {
    const matches = rankCompatibleDonors([
      donor("donor-b", "O-", 2, true),
      donor("donor-a", "O-", 2, true),
    ], "A+", 10);
    expect(matches.map((m) => m.donor.id)).toEqual(["donor-a", "donor-b"]);
  });

  it("returns no matches when there are no eligible API records", () => {
    expect(rankCompatibleDonors([], "O-", 10)).toEqual([]);
  });
});
