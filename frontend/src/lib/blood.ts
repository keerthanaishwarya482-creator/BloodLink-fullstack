export const BLOOD_GROUPS = ["A+", "B+", "O+", "AB+", "A-", "B-", "O-", "AB-"] as const;
export type BloodGroup = (typeof BLOOD_GROUPS)[number];

export const COMPONENTS = ["Whole blood", "Packed red cells", "Platelets"] as const;
export type BloodComponent = (typeof COMPONENTS)[number];

export const URGENCY = ["Critical", "Urgent", "Standard"] as const;
export type Urgency = (typeof URGENCY)[number];

/** Red-cell compatibility: which donor groups can give to a recipient group. */
export function compatibleDonors(recipient: BloodGroup): BloodGroup[] {
  const abo = recipient.replace(/[+-]/, "");
  const rhPositive = recipient.endsWith("+");
  const aboOk: Record<string, string[]> = {
    O: ["O"],
    A: ["A", "O"],
    B: ["B", "O"],
    AB: ["AB", "A", "B", "O"],
  };
  const allowed = aboOk[abo] ?? [];
  return BLOOD_GROUPS.filter((g) => {
    const gAbo = g.replace(/[+-]/, "");
    if (!allowed.includes(gAbo)) return false;
    return rhPositive || g.endsWith("-");
  });
}

/** Seconds each donor has to respond before the search escalates to the next one. */
export function responseWindowSeconds(urgency: Urgency): number {
  if (urgency === "Critical") return 60;
  if (urgency === "Urgent") return 120;
  return 300;
}
