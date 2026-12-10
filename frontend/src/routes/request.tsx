import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { BLOOD_GROUPS, COMPONENTS, URGENCY, type BloodComponent, type BloodGroup, type Urgency } from "@/lib/blood";
import { useUserLocation } from "@/components/bl/location-context";
import { locationService } from "@/services/locationService";
import { requestService } from "@/services/requestService";
import { notificationService } from "@/services/notificationService";

export const Route = createFileRoute("/request")({
  head: () => ({
    meta: [
      { title: "Emergency request – BloodLink" },
      { name: "description", content: "Raise an urgent blood request and save a request and discover eligible donor candidates." },
      { property: "og:title", content: "Emergency request – BloodLink" },
      { property: "og:description", content: "Raise an urgent blood request and save a request and discover eligible donor candidates." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: RequestForm,
});

const schema = z.object({
  bloodGroup: z.enum(BLOOD_GROUPS, { message: "Choose a blood group" }),
  component: z.enum(COMPONENTS, { message: "Choose a component" }),
  units: z.number().int().min(1, "Add at least 1 unit").max(10, "Up to 10 units per request"),
  hospitalName: z.string().trim().min(2, "Enter the hospital name").max(120),
  hospitalLocation: z.string().trim().min(3, "Enter or detect the hospital location").max(240),
  city: z.string().trim().min(2, "Enter the city").max(85),
  date: z.string().min(1, "Pick a date"),
  time: z.string().min(1, "Pick a time"),
  urgency: z.enum(URGENCY),
  contactName: z.string().trim().min(2, "Enter a contact person").max(80),
  contactPhone: z.string().trim().regex(/^\+?[0-9\s-]{8,15}$/, "Enter a valid phone number"),
  message: z.string().trim().max(500, "Keep the message under 500 characters"),
});
type Errors = Partial<Record<keyof z.infer<typeof schema>, string>>;

const pill = "h-[52px] rounded-full border border-border bg-muted px-5 text-[15px] placeholder:text-muted-foreground focus:border-primary focus:outline-hidden";
const chip = (on: boolean) =>
  cn(
    "h-[46px] rounded-full border text-[15px] font-medium transition-colors",
    on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:bg-muted",
  );

function Field({ label, error, children }: { label: string; error?: string | undefined; children: ReactNode }) {
  return (
    <div className="mt-5 first:mt-0">
      <p className="mb-3 text-[14px] font-semibold">{label}</p>
      {children}
      {error && <p className="mt-2 text-[13px] font-medium text-primary">{error}</p>}
    </div>
  );
}

function RequestForm() {
  const navigate = useNavigate();
  const loc = useUserLocation();
  const [bloodGroup, setBloodGroup] = useState<BloodGroup | null>(null);
  const [component, setComponent] = useState<BloodComponent | null>(null);
  const [units, setUnits] = useState(0);
  const [hospitalName, setHospitalName] = useState("");
  const [hospitalLocation, setHospitalLocation] = useState("");
  const [city, setCity] = useState("");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [urgency, setUrgency] = useState<Urgency>("Critical");
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [submitting, setSubmitting] = useState(false);

  async function useMyLocation() {
    setLocating(true);
    const c = loc.coords ?? (await loc.request());
    if (!c) {
      toast.error(loc.error ?? "We couldn't get your location.");
      setLocating(false);
      return;
    }
    setCoords(c);
    try {
      setHospitalLocation(await locationService.reverseGeocode(c));
    } catch {
      setHospitalLocation(`${c.lat.toFixed(5)}, ${c.lng.toFixed(5)}`);
    }
    setLocating(false);
  }

  async function submit() {
    const parsed = schema.safeParse({ bloodGroup, component, units, hospitalName, hospitalLocation, city, date, time, urgency, contactName, contactPhone, message });
    if (!parsed.success) {
      const e: Errors = {};
      for (const issue of parsed.error.issues) {
        const k = issue.path[0] as keyof Errors;
        e[k] ??= issue.message;
      }
      setErrors(e);
      toast.error("Please complete the highlighted fields.");
      return;
    }
    setErrors({});
    setSubmitting(true);
    let point = coords;
    if (!point) point = await locationService.geocode(parsed.data.hospitalLocation).catch(() => null);
    const req = requestService.create({ ...parsed.data, hospitalLat: point?.lat ?? null, hospitalLng: point?.lng ?? null });
    if (notificationService.permission() === "default") void notificationService.request().catch(() => undefined);
    const saved = await requestService.submit(req.localId);
    if (saved?.lastError) toast.error(saved.lastError);
    void navigate({ to: "/requests/$id", params: { id: req.localId } });
  }

  return (
    <div className="pt-4">
      <section className="relative overflow-hidden rounded-[20px] bg-primary px-5 py-4 text-primary-foreground">
        <svg className="absolute -top-4 -right-4 h-[150px] w-[110px] opacity-15" viewBox="0 0 24 24" aria-hidden>
          <path fill="currentColor" d="M12 2s7 7.6 7 12.5A7 7 0 0 1 5 14.5C5 9.6 12 2 12 2z" />
        </svg>
        <h1 className="font-display text-[26px] leading-[32px] font-bold">Urgent Patient Need</h1>
        <p className="mt-1 flex items-center gap-2 text-[14px]">
          <span className="h-1.5 w-1.5 rounded-full bg-primary-foreground" />
          No patient account required · Server-checked donor eligibility
        </p>
      </section>

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <section className="mt-4 rounded-[20px] border border-border bg-card p-4">
          <Field label="Blood group" error={errors.bloodGroup}>
            <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Blood group">
              {BLOOD_GROUPS.map((g) => (
                <button key={g} type="button" role="radio" aria-checked={bloodGroup === g} onClick={() => setBloodGroup(g)} className={chip(bloodGroup === g)}>
                  {g}
                </button>
              ))}
            </div>
          </Field>
          <Field label="Component" error={errors.component}>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Component">
              {COMPONENTS.map((c) => (
                <button key={c} type="button" role="radio" aria-checked={component === c} onClick={() => setComponent(c)} className={cn(chip(component === c), "px-5")}>
                  {c}
                </button>
              ))}
            </div>
          </Field>
          <Field label="Units" error={errors.units}>
            <div className="flex h-[60px] items-center justify-between rounded-full border border-border px-1.5">
              <button type="button" aria-label="Fewer units" onClick={() => setUnits((u) => Math.max(0, u - 1))} className="grid h-[46px] w-[46px] place-items-center rounded-full bg-muted text-[20px]" style={{ backgroundColor: "color-mix(in oklab, var(--sand) 45%, var(--card))" }}>
                −
              </button>
              <span className="font-display text-[26px] text-muted-foreground" aria-live="polite">{units}</span>
              <button type="button" aria-label="More units" onClick={() => setUnits((u) => Math.min(10, u + 1))} className="grid h-[46px] w-[46px] place-items-center rounded-full text-[20px]" style={{ backgroundColor: "color-mix(in oklab, var(--sand) 45%, var(--card))" }}>
                +
              </button>
            </div>
          </Field>
        </section>

        <section className="mt-4 rounded-[20px] border border-border bg-card p-4">
          <Field label="Hospital" error={errors.hospitalName ?? errors.hospitalLocation}>
            <div className="space-y-2.5">
              <input aria-label="Hospital name" placeholder="Hospital name" value={hospitalName} onChange={(e) => setHospitalName(e.target.value)} className={cn(pill, "w-full")} maxLength={120} />
              <div className="relative">
                <input
                  aria-label="Hospital location"
                  placeholder="Hospital location"
                  value={hospitalLocation}
                  onChange={(e) => {
                    setHospitalLocation(e.target.value);
                    setCoords(null);
                  }}
                  className={cn(pill, "w-full pr-[170px]")}
                  maxLength={240}
                />
                <button type="button" onClick={() => void useMyLocation()} disabled={locating} className="absolute top-1/2 right-1.5 flex h-10 -translate-y-1/2 items-center gap-1.5 rounded-full bg-primary-soft px-3 text-[13px] font-semibold text-primary disabled:opacity-60">
                  <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11z" /><circle cx="12" cy="10" r="2.5" /></svg>
                  {locating ? "Locating…" : "Use my location"}
                </button>
              </div>
              <input aria-label="City" placeholder="City" value={city} onChange={(e) => setCity(e.target.value)} className={cn(pill, "w-full")} maxLength={85} />
              {errors.city && <p role="alert" className="text-[13px] font-medium text-primary">{errors.city}</p>}
            </div>
          </Field>
          <Field label="Required by" error={errors.date ?? errors.time}>
            <div className="grid grid-cols-2 gap-2.5">
              <input aria-label="Date" type={date ? "date" : "text"} onFocus={(e) => (e.target.type = "date")} placeholder="Date" value={date} onChange={(e) => setDate(e.target.value)} className={pill} min={new Date().toISOString().slice(0, 10)} />
              <input aria-label="Time" type={time ? "time" : "text"} onFocus={(e) => (e.target.type = "time")} placeholder="Time" value={time} onChange={(e) => setTime(e.target.value)} className={pill} />
            </div>
          </Field>
          <Field label="Emergency level">
            <div className="grid grid-cols-3 rounded-full border border-border p-1" role="radiogroup" aria-label="Emergency level">
              {URGENCY.map((u) => (
                <button key={u} type="button" role="radio" aria-checked={urgency === u} onClick={() => setUrgency(u)} className={cn("h-[52px] rounded-full text-[15px] font-medium", urgency === u ? "bg-primary text-primary-foreground" : "")}>
                  {u}
                </button>
              ))}
            </div>
          </Field>
        </section>

        <section className="mt-4 rounded-[20px] border border-border bg-card p-4">
          <Field label="Contact" error={errors.contactName ?? errors.contactPhone ?? errors.message}>
            <div className="space-y-2.5">
              <input aria-label="Contact person" placeholder="Contact person" autoComplete="name" value={contactName} onChange={(e) => setContactName(e.target.value)} className={cn(pill, "w-full")} maxLength={80} />
              <input aria-label="Contact phone" placeholder="Contact phone" type="tel" autoComplete="tel" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} className={cn(pill, "w-full")} maxLength={16} />
              <textarea aria-label="Additional message" placeholder="Additional message" value={message} onChange={(e) => setMessage(e.target.value)} maxLength={500} rows={4} className="w-full resize-none rounded-[16px] border border-border bg-muted px-5 py-3.5 text-[15px] placeholder:text-muted-foreground focus:border-primary focus:outline-hidden" />
            </div>
          </Field>
        </section>

        <div className="sticky bottom-[84px] z-30 mt-5">
          <button type="submit" disabled={submitting} className="h-[56px] w-full rounded-full bg-primary text-[16px] font-semibold text-primary-foreground shadow-lg hover:bg-primary-hover disabled:opacity-70">
            {submitting ? "Submitting…" : "Submit Emergency Request"}
          </button>
        </div>
      </form>
    </div>
  );
}
