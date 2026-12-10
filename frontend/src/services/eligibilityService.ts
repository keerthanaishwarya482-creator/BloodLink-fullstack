import { eligibilitySchema, evaluateEligibility, type EligibilityInput, type EligibilityResult } from "@/lib/eligibility";

// No medical answers, result reasons, or health history are written to storage or an API.
// Only the latest status is retained in memory until the page is refreshed.
let latest: { status: EligibilityResult["status"] } | null = null;
export const eligibilityService = {
  getSummary: () => latest,
  reset(): void {
    latest = null;
    window.dispatchEvent(new CustomEvent("bl-store"));
  },
  check(input: EligibilityInput): EligibilityResult {
    const result = evaluateEligibility(eligibilitySchema().parse(input));
    latest = { status: result.status };
    window.dispatchEvent(new CustomEvent("bl-store"));
    return result;
  },
};