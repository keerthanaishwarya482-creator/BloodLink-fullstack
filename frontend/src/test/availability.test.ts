import { beforeEach, describe, expect, it } from "vitest";
import { availabilityService } from "@/services/availabilityService";

describe("user availability", () => {
  beforeEach(() => window.localStorage.clear());

  it("starts with no sample availability", () => {
    expect(availabilityService.get()).toEqual({
      days: {}, preferred: [], temporarilyUnavailable: false, savedAt: null,
    });
  });

  it("saves chosen dates and times on this device", async () => {
    await availabilityService.save({
      days: { "2026-12-03": "available", "2026-12-04": "unavailable" },
      preferred: ["morning"], temporarilyUnavailable: false,
    });
    const saved = availabilityService.get();
    expect(saved.days).toEqual({ "2026-12-03": "available", "2026-12-04": "unavailable" });
    expect(saved.preferred).toEqual(["morning"]);
    expect(saved.savedAt).toEqual(expect.any(String));
  });

  it("retains dates when the user temporarily pauses availability", async () => {
    await availabilityService.save({
      days: { "2026-12-03": "available" }, preferred: ["evening"], temporarilyUnavailable: true,
    });
    expect(availabilityService.get().temporarilyUnavailable).toBe(true);
    expect(availabilityService.get().days["2026-12-03"]).toBe("available");
  });
});