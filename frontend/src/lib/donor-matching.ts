import { BLOOD_GROUPS, compatibleDonors, type BloodGroup } from "@/lib/blood";

/** Minimal fields needed to rank real donor records returned by the network API. */
export interface DonorMatchCandidate {
  id: string;
  bloodGroup: BloodGroup;
  distanceKm: number;
  available: boolean;
}

export interface MatchScoreBreakdown {
  availability: number;
  proximity: number;
  total: number;
}

export interface RankedDonor<T extends DonorMatchCandidate> {
  donor: T;
  rank: number;
  score: number;
  scoreBreakdown: MatchScoreBreakdown;
  reason: "available-nearby" | "available" | "nearby" | "not-currently-available";
}

const isBloodGroup = (value: unknown): value is BloodGroup =>
  typeof value === "string" && (BLOOD_GROUPS as readonly string[]).includes(value);

/**
 * Client-side safety filter and explainable ranking for API-provided donor records.
 * This never creates donors. Compatibility is red-cell compatibility and
 * must be confirmed by the treating blood bank for the requested component.
 */
export function rankCompatibleDonors<T extends DonorMatchCandidate>(
  donors: readonly T[],
  recipient: BloodGroup,
  radiusKm: number,
): RankedDonor<T>[] {
  if (!isBloodGroup(recipient) || !Number.isFinite(radiusKm) || radiusKm < 0) return [];

  const allowed = new Set(compatibleDonors(recipient));
  return donors
    .filter((donor) => donor && typeof donor.id === "string" && donor.id.length > 0)
    .filter((donor) => isBloodGroup(donor.bloodGroup) && allowed.has(donor.bloodGroup))
    .filter((donor) => Number.isFinite(donor.distanceKm) && donor.distanceKm >= 0 && donor.distanceKm <= radiusKm)
    .map((donor) => {
      // Availability is the primary factor; proximity contributes up to 500 points.
      const availability = donor.available === true ? 1000 : 0;
      const proximity = Math.max(0, 500 - donor.distanceKm * 10);
      const scoreBreakdown = { availability, proximity, total: availability + proximity };
      const reason = donor.available
        ? donor.distanceKm <= 5 ? "available-nearby" : "available"
        : donor.distanceKm <= 5 ? "nearby" : "not-currently-available";
      return { donor, score: scoreBreakdown.total, scoreBreakdown, reason } as const;
    })
    .sort((a, b) => b.score - a.score || a.donor.distanceKm - b.donor.distanceKm || a.donor.id.localeCompare(b.donor.id))
    .map((match, index) => ({ ...match, rank: index + 1 }));
}
