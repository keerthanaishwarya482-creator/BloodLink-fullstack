import { beforeEach, describe, expect, it } from "vitest";
import { eligibilitySchema, evaluateEligibility, type EligibilityInput } from "@/lib/eligibility";
import { donorRegistrationService, donorProfileSchema } from "@/services/donorRegistrationService";
import { eligibilityService } from "@/services/eligibilityService";

const today = "2026-12-02";
const base: EligibilityInput = { age: 25, gender: "Man", weight: 60, bloodGroup: "O+", volume: "350", firstTime: "yes", lastDonation: "", healthy: "yes", illness: "no", medication: "no", procedure: "no", pregnancy: "not-applicable" };
const check = (patch: Partial<EligibilityInput>) => evaluateEligibility({ ...base, ...patch }, today);

describe("Indian basic eligibility requirements", () => {
  it("keeps ages 18–65 within the basic range, not medical approval", () => {
    expect(check({ age: 18 }).status).toBe("May Meet Basic Eligibility");
    expect(check({ age: 65, firstTime: "no", lastDonation: "2025-01-01" }).status).toBe("May Meet Basic Eligibility");
    expect(check({ age: 17 }).status).toBe("Medical Screening Required");
    expect(check({ age: 66, firstTime: "no", lastDonation: "2025-01-01" }).reasons.join()).toContain("18–65");
  });
  it("requires review for first-time donors over 60", () => {
    expect(check({ age: 60 }).status).toBe("May Meet Basic Eligibility");
    expect(check({ age: 61 }).reasons.join()).toContain("First-time donors should not be over 60");
  });
  it("requires at least 45 kg for 350 ml", () => {
    expect(check({ weight: 44.9 }).status).toBe("Temporarily Not Eligible");
    expect(check({ weight: 45 }).status).toBe("May Meet Basic Eligibility");
  });
  it("requires strictly more than 55 kg for 450 ml", () => {
    expect(check({ weight: 55, volume: "450" }).status).toBe("Temporarily Not Eligible");
    expect(check({ weight: 55.1, volume: "450" }).status).toBe("May Meet Basic Eligibility");
  });
  it("requires 90 days for men", () => {
    expect(check({ firstTime: "no", lastDonation: "2026-09-04" }).status).toBe("Temporarily Not Eligible");
    expect(check({ firstTime: "no", lastDonation: "2026-09-03" }).status).toBe("May Meet Basic Eligibility");
  });
  it("requires 120 days for women", () => {
    expect(check({ gender: "Woman", firstTime: "no", lastDonation: "2026-08-05" }).status).toBe("Temporarily Not Eligible");
    expect(check({ gender: "Woman", firstTime: "no", lastDonation: "2026-08-04" }).status).toBe("May Meet Basic Eligibility");
  });
  it("does not infer a gender-specific interval when unspecified", () => {
    expect(check({ gender: "Other / prefer not to say", firstTime: "no", lastDonation: "2025-01-01" }).status).toBe("Medical Screening Required");
  });
  it("defers recent illness or fever", () => expect(check({ illness: "yes" }).status).toBe("Temporarily Not Eligible"));
  it("defers pregnancy or recent childbirth", () => expect(check({ pregnancy: "yes" }).status).toBe("Temporarily Not Eligible"));
  it("reviews medication without advising cessation", () => expect(check({ medication: "yes" }).status).toBe("Medical Screening Required"));
  it("reviews surgery, tattoos, and piercings", () => expect(check({ procedure: "yes" }).status).toBe("Medical Screening Required"));
  it("reviews current health concerns", () => expect(check({ healthy: "no" }).status).toBe("Medical Screening Required"));
  it("preserves every unmet requirement when review and deferral overlap", () => {
    expect(check({ age: 17, weight: 40, illness: "yes" }).reasons).toHaveLength(3);
  });
});

describe("validation and data minimization", () => {
  beforeEach(() => {
    window.localStorage.clear();
    eligibilityService.reset();
  });
  it("requires a check before device donor setup", async () => {
    await expect(
      donorRegistrationService.setup({ name: "Test Donor", bloodGroup: "A+" })
    ).rejects.toThrow("Complete the eligibility check");
  });
  it.each([{ age: -1 }, { age: 121 }, { age: 18.5 }, { weight: 0 }, { weight: 301 }, { weight: Infinity }, { bloodGroup: "invalid" }, { medication: "" }, { firstTime: "no", lastDonation: "2026-12-03" }, { firstTime: "no", lastDonation: "2026-02-30" }, { firstTime: "no", lastDonation: "" }])("rejects invalid input %j", (patch) => {
    expect(eligibilitySchema(today).safeParse({ ...base, ...patch }).success).toBe(false);
  });
  it("validates profile setup names and blood groups", () => {
    expect(donorProfileSchema.safeParse({ name: "<script>", bloodGroup: "O+" }).success).toBe(false);
    expect(donorProfileSchema.safeParse({ name: "a".repeat(101), bloodGroup: "O+" }).success).toBe(false);
    expect(donorProfileSchema.safeParse({ name: "Test Donor", bloodGroup: "bad" }).success).toBe(false);
  });
  it("keeps only the status in memory and blocks medical-review results", async () => {
    eligibilityService.check({ ...base, medication: "yes" });
    expect(eligibilityService.getSummary()).toEqual({ status: "Medical Screening Required" });
    expect(window.localStorage.length).toBe(0);

    await expect(
      donorRegistrationService.setup({ name: "Test Donor", bloodGroup: "O+" })
    ).rejects.toThrow("requires medical review or a deferral");

    expect(window.localStorage.length).toBe(0);
    expect(window.localStorage.getItem("bl.profile")).toBeNull();
  });

  it("blocks donor setup for temporarily ineligible results", async () => {
    eligibilityService.check({ ...base, illness: "yes" });
    expect(eligibilityService.getSummary()).toEqual({ status: "Temporarily Not Eligible" });

    await expect(
      donorRegistrationService.setup({ name: "Test Donor", bloodGroup: "O+" })
    ).rejects.toThrow("requires medical review or a deferral");

    expect(window.localStorage.getItem("bl.profile")).toBeNull();
  });

  it("saves only the donor profile after a basic eligibility result and sign-in", async () => {
    eligibilityService.check({ ...base });
    window.localStorage.setItem("bl.profile", JSON.stringify({
      name: "Test Donor",
      role: "Donor",
      bloodGroup: null,
      phone: "",
      email: "test@example.com",
      city: "",
      signedIn: true,
    }));

    await donorRegistrationService.setup({ name: "Test Donor", bloodGroup: "O+" });

    const saved = JSON.parse(window.localStorage.getItem("bl.profile") ?? "{}");
    expect(saved).toMatchObject({ role: "Donor", bloodGroup: "O+", signedIn: true });
    expect(saved).not.toHaveProperty("medication");
    expect(saved).not.toHaveProperty("illness");
    expect(saved).not.toHaveProperty("pregnancy");
    expect(saved).not.toHaveProperty("reasons");
  });
});