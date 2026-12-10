export type StepState = "contacted" | "accepted" | "declined" | "timeout" | "queued";

export interface EscalationStep {
  donorId: string;
  alias: string;
  state: StepState;
  contactedAt?: string; // ISO
  distanceKm?: number;
}

export interface EscalationSummary {
  current: EscalationStep | null;
  next: EscalationStep | null;
  contacted: number;
  responded: number;
  accepted: EscalationStep | null;
  secondsLeft: number | null;
  /** The current donor's window ran out and the search should move to the next donor. */
  shouldEscalate: boolean;
  exhausted: boolean;
}

/** Sequential escalation: one donor at a time, moving on after decline or timeout. */
export function summarize(queue: EscalationStep[], now: number, windowSeconds: number): EscalationSummary {
  const accepted = queue.find((s) => s.state === "accepted") ?? null;
  const current = queue.find((s) => s.state === "contacted") ?? null;
  const next = queue.find((s) => s.state === "queued") ?? null;
  const contacted = queue.filter((s) => s.state !== "queued").length;
  const responded = queue.filter((s) => s.state === "accepted" || s.state === "declined").length;
  let secondsLeft: number | null = null;
  let shouldEscalate = false;
  if (current?.contactedAt && !accepted) {
    const elapsed = (now - new Date(current.contactedAt).getTime()) / 1000;
    secondsLeft = Math.max(0, Math.ceil(windowSeconds - elapsed));
    shouldEscalate = secondsLeft === 0;
  }
  const exhausted = queue.length > 0 && !accepted && !current && !next;
  return { current, next, contacted, responded, accepted, secondsLeft, shouldEscalate, exhausted };
}

/** Mark the current donor as timed out and contact the next queued donor. */
export function escalate(queue: EscalationStep[], now: number): EscalationStep[] {
  let promoted = false;
  return queue.map((s) => {
    if (s.state === "contacted") return { ...s, state: "timeout" };
    if (!promoted && s.state === "queued") {
      promoted = true;
      return { ...s, state: "contacted", contactedAt: new Date(now).toISOString() };
    }
    return s;
  });
}
