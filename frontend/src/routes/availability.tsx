import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { availabilityService, type Availability, type DayState, type PreferredTime } from "@/services/availabilityService";
import { isApiConnected } from "@/services/config";
import { Button, PageTitle } from "@/components/bl/ui";

export const Route = createFileRoute("/availability")({
  head: () => ({
    meta: [
      { title: "Donor availability – BloodLink" },
      { name: "description", content: "Share the dates and times you can donate blood." },
      { property: "og:title", content: "Donor availability – BloodLink" },
      { property: "og:description", content: "Share the dates and times you can donate blood." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AvailabilityPage,
});

const key = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const WEEK = ["S", "M", "T", "W", "T", "F", "S"];

function AvailabilityPage() {
  const [loaded, setLoaded] = useState<Availability | null>(null);
  const [days, setDays] = useState<Record<string, DayState>>({});
  const [preferred, setPreferred] = useState<PreferredTime[]>([]);
  const [tempOff, setTempOff] = useState(false);
  const [emergency, setEmergency] = useState<string[]>([]);
  const [appointments, setAppointments] = useState<Array<{ id: string; date: string; place: string }>>([]);
  const [cursor, setCursor] = useState(() => {
    const n = new Date();
    return { y: n.getFullYear(), m: n.getMonth() };
  });
  const [today, setToday] = useState<string>("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const a = availabilityService.get();
    setLoaded(a);
    setDays(a.days);
    setPreferred(a.preferred);
    setTempOff(a.temporarilyUnavailable);
    const n = new Date();
    setToday(key(n.getFullYear(), n.getMonth(), n.getDate()));
    availabilityService.emergencyDates().then(setEmergency).catch(() => undefined);
    availabilityService.appointments().then(setAppointments).catch(() => undefined);
  }, []);

  const cells = useMemo(() => {
    const first = new Date(cursor.y, cursor.m, 1).getDay();
    const count = new Date(cursor.y, cursor.m + 1, 0).getDate();
    return [...Array<null>(first).fill(null), ...Array.from({ length: count }, (_, i) => i + 1)];
  }, [cursor]);

  const monthLabel = new Date(cursor.y, cursor.m, 1).toLocaleString("en-US", { month: "long", year: "numeric" });
  const savedCount = Object.keys(loaded?.days ?? {}).length;
  const savedAt = loaded?.savedAt;
  const availableCount = Object.values(days).filter((state) => state === "available").length;
  const changed = loaded !== null && (
    JSON.stringify(days) !== JSON.stringify(loaded.days) ||
    JSON.stringify(preferred) !== JSON.stringify(loaded.preferred) ||
    tempOff !== loaded.temporarilyUnavailable
  );

  function cycle(d: number) {
    const k = key(cursor.y, cursor.m, d);
    if (k < today) return;
    setDays((prev) => {
      const next = { ...prev };
      if (!prev[k]) next[k] = "available";
      else if (prev[k] === "available") next[k] = "unavailable";
      else delete next[k];
      return next;
    });
  }

  async function save() {
    setSaving(true);
    try {
      const a = await availabilityService.save({ days, preferred, temporarilyUnavailable: tempOff });
      setLoaded(a);
      toast.success(isApiConnected() ? "Donor availability status synced; detailed calendar preferences remain on this device" : "Availability saved on this device");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't save availability.");
    } finally {
      setSaving(false);
    }
  }

  const move = (delta: number) =>
    setCursor(({ y, m }) => {
      const d = new Date(y, m + delta, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });

  return (
    <div className="pt-4">
      <PageTitle title="My availability" />
      <section className="flex items-center gap-4 rounded-[20px] border border-border bg-card p-4">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-muted text-primary">
          <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24"><path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z" /></svg>
        </span>
        <div className="min-w-0">
          {savedCount === 0 && !loaded?.savedAt ? (
            <>
              <h1 className="text-[16px] font-semibold">No availability saved yet</h1>
              <p className="text-[14px] text-muted-foreground">{isApiConnected() ? "Not shared with blood banks yet" : "Saved dates stay on this device"}</p>
            </>
          ) : (
            <>
              <h2 className="text-[16px] font-semibold">{loaded?.temporarilyUnavailable ? "Temporarily unavailable" : `${Object.values(loaded?.days ?? {}).filter((v) => v === "available").length} available dates saved`}</h2>
              {savedAt && <p className="text-[14px] text-muted-foreground">Last saved {new Date(savedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</p>}
            </>
          )}
        </div>
      </section>

      <section className={cn("mt-4 rounded-[20px] border border-border bg-card p-5", tempOff && "opacity-60")}>
        <div className="flex items-center justify-between">
          <h2 className="font-display text-[22px] font-bold">{monthLabel}</h2>
          <div className="flex gap-2">
            <Button variant="secondary" type="button" aria-label="Previous month" onClick={() => move(-1)} className="h-10 w-10 rounded-full">
              <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6" /></svg>
            </Button>
            <Button variant="secondary" type="button" aria-label="Next month" onClick={() => move(1)} className="h-10 w-10 rounded-full">
              <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6" /></svg>
            </Button>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-7 text-center text-[12px] text-muted-foreground">
          {WEEK.map((w, i) => <span key={i}>{w}</span>)}
        </div>
        <div className="mt-2 grid grid-cols-7 gap-y-1.5 text-center" role="grid" aria-label={monthLabel}>
          {cells.map((d, i) => {
            if (d === null) return <span key={`e${i}`} />;
            const k = key(cursor.y, cursor.m, d);
            const st = days[k];
            const isEm = emergency.includes(k);
            const past = today !== "" && k < today;
            return (
              <Button
                variant="secondary"
                key={k}
                type="button"
                disabled={past || tempOff}
                onClick={() => cycle(d)}
                aria-label={`${d} ${monthLabel}${st ? `, ${st}` : ""}${isEm ? ", emergency" : ""}`}
                aria-pressed={st !== undefined}
                className={cn(
                  "mx-auto h-9 w-9 rounded-full border-0 p-0 text-[15px] font-normal",
                  !st && !isEm && "bg-transparent",
                  past && "text-muted-foreground/50",
                  st === "available" && "bg-secondary text-secondary-foreground",
                  st === "unavailable" && "bg-sand text-foreground",
                  isEm && "bg-primary text-primary-foreground",
                  k === today && !st && !isEm && "border-2 border-primary text-primary",
                )}
              >
                {d}
              </Button>
            );
          })}
        </div>
        <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 border-t border-border pt-4 text-[13px] text-muted-foreground">
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-secondary" />Available</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-sand" />Unavailable</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-primary" />Emergency</span>
        </div>
        <p className="mt-2 text-[12px] text-muted-foreground">{availableCount} available {availableCount === 1 ? "date" : "dates"}{changed ? " · Unsaved changes" : ""}</p>
      </section>

      <h2 className="mt-6 mb-3 font-display text-[19px] font-bold">Preferred time</h2>
      <div className="grid grid-cols-2 gap-3">
        {([
          { id: "morning", label: "Morning", range: "8 AM – 12 PM" },
          { id: "evening", label: "Evening", range: "4 PM – 8 PM" },
        ] as const).map((t) => {
          const on = preferred.includes(t.id);
          return (
            <Button
              variant="secondary"
              key={t.id}
              type="button"
              aria-pressed={on}
              onClick={() => setPreferred((p) => (on ? p.filter((x) => x !== t.id) : [...p, t.id]))}
              className={cn("block h-auto rounded-[20px] border bg-card p-4 text-left", on ? "border-2 border-primary" : "border-border")}
            >
              <div className="flex items-center justify-between">
                {t.id === "morning" ? (
                  <svg width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" viewBox="0 0 24 24" className="text-primary"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
                ) : (
                  <svg width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" /></svg>
                )}
                <span className={cn("grid h-5 w-5 place-items-center rounded-full", on ? "bg-primary text-primary-foreground" : "border border-border")}>
                  {on && <svg width="11" height="11" fill="none" stroke="currentColor" strokeWidth="3" viewBox="0 0 24 24"><path d="M5 12l5 5 9-10" /></svg>}
                </span>
              </div>
              <p className="mt-4 text-[16px] font-semibold">{t.label}</p>
              <p className="text-[14px] text-muted-foreground">{t.range}</p>
            </Button>
          );
        })}
      </div>

      <section className="mt-3 flex items-center justify-between gap-3 rounded-[20px] border border-border bg-card p-4">
        <div>
          <p className="text-[15px] font-semibold">Temporarily unavailable</p>
          <p className="text-[13px] text-muted-foreground">Pause emergency alerts, e.g. after a recent donation</p>
        </div>
        <Button
          variant="secondary"
          type="button"
          role="switch"
          aria-checked={tempOff}
          aria-label="Temporarily unavailable"
          onClick={() => setTempOff((v) => !v)}
          className={cn("relative h-7 w-12 shrink-0 rounded-full border-0 transition-colors", tempOff ? "bg-primary hover:bg-primary-hover" : "bg-sand hover:bg-sand")}
        >
          <span className={cn("absolute top-1 h-5 w-5 rounded-full bg-card transition-all", tempOff ? "left-6" : "left-1")} />
        </Button>
      </section>

      <div className="mt-3 rounded-[20px] border border-dashed border-border p-5 text-center">
        {appointments.length === 0 ? (
          <p className="text-[15px] font-semibold">No scheduled appointments</p>
        ) : (
          <ul className="space-y-2 text-left">
            {appointments.map((a) => (
              <li key={a.id} className="text-[14px]"><span className="font-semibold">{new Date(a.date).toLocaleDateString("en-IN", { dateStyle: "medium" })}</span> · {a.place}</li>
            ))}
          </ul>
        )}
      </div>

      <div className="sticky bottom-[84px] z-30 mt-5">
        <Button type="button" onClick={() => void save()} disabled={saving || !loaded} className="h-[56px] rounded-full text-[16px]">
          {saving ? "Saving…" : "Save Availability"}
        </Button>
      </div>
    </div>
  );
}
