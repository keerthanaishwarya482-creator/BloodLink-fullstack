import { z } from "zod";
import { BLOOD_GROUPS } from "@/lib/blood";
import { eligibilityService } from "./eligibilityService";
import { authService } from "./authService";
import { apiFetch, isApiConnected } from "./config";

export const donorProfileSchema = z.object({
  name: z.string().trim().min(2).max(100).regex(/^[\p{L}\p{M}\s.'-]+$/u),
  bloodGroup: z.enum(BLOOD_GROUPS),
});

export const donorRegistrationService = {
  async setup(input: z.infer<typeof donorProfileSchema>) {
    const eligibility = eligibilityService.getSummary();

    if (!eligibility) {
      throw new Error("Complete the eligibility check before donor profile setup.");
    }

    if (eligibility.status !== "May Meet Basic Eligibility") {
      throw new Error(
        "Your eligibility result requires medical review or a deferral before donor profile setup."
      );
    }

    const data = donorProfileSchema.parse(input);
    const profile = authService.getProfile();

    if (!profile.signedIn) {
      throw new Error("Sign in with a DONOR account before creating a network donor profile.");
    }

    if (profile.role !== "Donor") {
      throw new Error("Your account must be registered with the Donor role. Account roles cannot be changed from this screen.");
    }

    if (isApiConnected()) {
      await apiFetch("/users/me", {
        method: "PATCH",
        body: JSON.stringify({ name: data.name, bloodGroup: data.bloodGroup }),
      });
      await apiFetch("/donors", {
        method: "POST",
        body: JSON.stringify({}),
      });
    }

    return authService.updateProfile(data);
  },
};
