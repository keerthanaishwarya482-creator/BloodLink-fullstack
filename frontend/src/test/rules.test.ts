import { describe, expect, it } from "vitest";
import { compatibleDonors, responseWindowSeconds } from "@/lib/blood";
import { escalate, summarize, type EscalationStep } from "@/lib/escalation";

describe("blood compatibility", () => {
  it("O- recipients can only receive O-", () => expect(compatibleDonors("O-")).toEqual(["O-"]));
  it("AB+ recipients can receive every group", () => expect(compatibleDonors("AB+")).toHaveLength(8));
  it("A+ receives A and O of either Rh", () =>
    expect(compatibleDonors("A+").sort()).toEqual(["A+", "A-", "O+", "O-"].sort()));
  it("B- never receives Rh-positive blood", () => expect(compatibleDonors("B-").sort()).toEqual(["B-", "O-"]));
});

describe("countdown escalation", () => {
  const t0 = Date.parse("2026-01-01T00:00:00Z");
  const q: EscalationStep[] = [
    { donorId: "1", alias: "Donor 1", state: "contacted", contactedAt: new Date(t0).toISOString() },
    { donorId: "2", alias: "Donor 2", state: "queued" },
  ];
  it("counts down the current donor's window", () => {
    const s = summarize(q, t0 + 20_000, responseWindowSeconds("Critical"));
    expect(s.secondsLeft).toBe(40);
    expect(s.shouldEscalate).toBe(false);
  });
  it("escalates to the next donor once the window runs out", () => {
    expect(summarize(q, t0 + 61_000, 60).shouldEscalate).toBe(true);
    const next = escalate(q, t0 + 61_000);
    expect(next[0]?.state).toBe("timeout");
    expect(next[1]?.state).toBe("contacted");
  });
  it("reports the queue exhausted when nobody is left", () => {
    const done = escalate(escalate(q, t0), t0);
    expect(summarize(done, t0, 60).exhausted).toBe(true);
  });
});
