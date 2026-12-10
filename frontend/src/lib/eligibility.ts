import { z } from "zod";
import { BLOOD_GROUPS } from "./blood";

export const ELIGIBILITY_STATUSES = ["May Meet Basic Eligibility", "Temporarily Not Eligible", "Medical Screening Required"] as const;
export type EligibilityStatus = (typeof ELIGIBILITY_STATUSES)[number];
const answer = z.enum(["yes", "no"], { error: "Choose Yes or No." });
export function localDate(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}
export function eligibilitySchema(today = localDate()) {
  return z.object({
    age: z.number({ error: "Enter your age in whole years." }).int().min(1, "Enter a valid age (1–120). ").max(120, "Enter a valid age (1–120)."),
    gender: z.enum(["Man", "Woman", "Other / prefer not to say"], { error: "Select your gender." }),
    weight: z.number({ error: "Enter your body weight." }).min(1, "Enter a valid weight (1–300 kg).").max(300, "Enter a valid weight (1–300 kg)."),
    bloodGroup: z.enum(BLOOD_GROUPS, { error: "Select your blood group." }),
    volume: z.enum(["350", "450"]),
    firstTime: answer,
    lastDonation: z.string().max(10),
    healthy: answer,
    illness: answer,
    medication: answer,
    procedure: answer,
    pregnancy: z.enum(["yes", "no", "not-applicable"], { error: "Choose an answer." }),
  }).superRefine((data, ctx) => {
    if (data.firstTime === "no") {
      const date = new Date(`${data.lastDonation}T00:00:00Z`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(data.lastDonation) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== data.lastDonation || data.lastDonation > today || data.lastDonation < "1900-01-01") {
        ctx.addIssue({ code: "custom", path: ["lastDonation"], message: "Enter a valid donation date that is not in the future." });
      }
    }
  });
}
export type EligibilityInput = z.infer<ReturnType<typeof eligibilitySchema>>;
export type EligibilityResult = { status: EligibilityStatus; reasons: string[] };

export function evaluateEligibility(input: EligibilityInput, today = localDate()): EligibilityResult {
  const data = eligibilitySchema(today).parse(input);
  const temporary: string[] = [];
  const medical: string[] = [];
  if (data.age < 18 || data.age > 65) medical.push("The basic donor age range is 18–65 years. Your age is outside this range.");
  if (data.firstTime === "yes" && data.age > 60) medical.push("First-time donors should not be over 60 years.");
  if (data.volume === "350" && data.weight < 45) temporary.push("A 350 ml donation requires a body weight of at least 45 kg.");
  if (data.volume === "450" && data.weight <= 55) temporary.push("A 450 ml donation requires a body weight of more than 55 kg.");
  if (data.firstTime === "no") {
    const days = Math.round((Date.parse(today) - Date.parse(data.lastDonation)) / 86400000);
    const interval = data.gender === "Man" ? 90 : 120;
    if (data.gender === "Other / prefer not to say") medical.push("A medical professional must confirm the appropriate donation interval for you.");
    else if (days < interval) temporary.push(`Whole blood donations require ${interval} days between donations ${data.gender === "Man" ? "for men" : "for women"}. You have waited ${days} days; wait at least ${interval - days} more days.`);
  }
  if (data.illness === "yes") temporary.push("Recent illness or fever requires recovery and a blood bank assessment before donating.");
  if (data.pregnancy === "yes") temporary.push("Pregnancy or recent childbirth requires deferral; a blood bank must confirm when donation is safe.");
  if (data.healthy === "no") medical.push("Your current health condition needs assessment by a blood bank medical professional.");
  if (data.medication === "yes") medical.push("Current medication needs medical review. Do not stop prescribed medication to donate.");
  if (data.procedure === "yes") medical.push("Recent surgery, tattoo, or piercing needs medical review to determine the deferral period.");
  return {
    status: medical.length ? "Medical Screening Required" : temporary.length ? "Temporarily Not Eligible" : "May Meet Basic Eligibility",
    reasons: [...medical, ...temporary],
  };
}