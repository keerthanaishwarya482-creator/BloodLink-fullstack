import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ClipboardCheck } from "lucide-react";
import { Button, PageTitle } from "@/components/bl/ui";
import { EligibilityRequirements, MedicalDisclaimer } from "@/components/bl/EligibilityRequirements";
import { eligibilitySchema, localDate, type EligibilityResult } from "@/lib/eligibility";
import { BLOOD_GROUPS } from "@/lib/blood";
import { eligibilityService } from "@/services/eligibilityService";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/eligibility")({
  head: () => ({ meta: [
    { title: "Blood Donor Eligibility Check – BloodLink" },
    { name: "description", content: "Check basic Indian whole blood donation requirements before setting up your donor profile." },
    { property: "og:title", content: "Blood Donor Eligibility Check – BloodLink" },
    { property: "og:description", content: "A private preliminary check, never a substitute for blood bank medical screening." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }), component: Eligibility,
});
const personalKeys = ["age", "gender", "weight", "bloodGroup", "volume", "firstTime", "lastDonation"];
const fieldClass = "mt-2 min-h-[48px] w-full rounded-[14px] border border-input bg-card px-3 text-[15px] outline-none focus:ring-2 focus:ring-ring";

function Eligibility() {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [values, setValues] = useState<Record<string, string>>({ volume: "350", lastDonation: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [result, setResult] = useState<EligibilityResult | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const set = (key: string, value: string) => setValues((old) => ({ ...old, [key]: value }));
  const move = () => { top.current?.scrollIntoView({ behavior: "instant", block: "start" }); };
  const error = (key: string) => errors[key] ? <p id={`${key}-error`} role="alert" className="mt-1 text-[13px] text-destructive">{errors[key]}</p> : null;
  function question(key: string, label: string, na = false) {
    return <fieldset className="min-w-0"><legend className="text-[14px] font-semibold">{label}</legend><div className="mt-2 grid grid-cols-2 gap-2">{(na ? ["yes", "no", "not-applicable"] : ["yes", "no"]).map((option) => <Button key={option} type="button" variant="secondary" aria-pressed={values[key] === option} onClick={() => set(key, option)} className={cn("h-11 min-w-0 text-[14px]", option === "not-applicable" && "col-span-2", values[key] === option && "border-primary bg-primary-soft text-primary")}>{option === "yes" ? "Yes" : option === "no" ? "No" : "Not applicable"}</Button>)}</div>{error(key)}</fieldset>;
  }
  function field(key: string, label: string, type: string, max: string, min: string, stepValue = "1") {
    return <div className="min-w-0"><label className="block text-[14px] font-semibold" htmlFor={key}>{label}</label><input id={key} type={type} min={min} max={max} step={stepValue} inputMode={type === "number" ? "decimal" : undefined} value={values[key] ?? ""} onChange={(e) => set(key, e.target.value)} aria-invalid={Boolean(errors[key])} aria-describedby={errors[key] ? `${key}-error` : undefined} className={fieldClass} />{error(key)}</div>;
  }
  function select(key: string, label: string, options: readonly string[]) {
    return <div className="min-w-0"><label htmlFor={key} className="block text-[14px] font-semibold">{label}</label><select id={key} value={values[key] ?? ""} onChange={(e) => set(key, e.target.value)} aria-invalid={Boolean(errors[key])} aria-describedby={errors[key] ? `${key}-error` : undefined} className={fieldClass}><option value="">Select</option>{options.map((option) => <option key={option} value={option}>{option}</option>)}</select>{error(key)}</div>;
  }
  function submit() {
    const parsed = eligibilitySchema().safeParse({ ...(step === 1 ? { healthy: "yes", illness: "no", medication: "no", procedure: "no", pregnancy: "not-applicable" } : {}), ...values, age: values["age"] ? Number(values["age"]) : undefined, weight: values["weight"] ? Number(values["weight"]) : undefined });
    const issues = parsed.success ? [] : parsed.error.issues.filter((issue) => step === 2 || personalKeys.includes(String(issue.path[0])));
    if (issues.length) {
      setErrors(Object.fromEntries(issues.map((issue) => [String(issue.path[0]), issue.message])));
      return;
    }
    setErrors({});
    if (step === 1) { setStep(2); move(); return; }
    if (!parsed.success) return;
    const outcome = eligibilityService.check(parsed.data);
    setResult(outcome);
    setValues({ volume: "350", lastDonation: "" });
    setStep(3); move();
  }
  return <div ref={top}>
    <Link to="/profile" className="mt-5 inline-flex items-center gap-1 text-[13px] text-muted-foreground"><ArrowLeft size={16} /> Profile</Link>
    <PageTitle title="Blood Donor Eligibility Check" />
    <ol aria-label="Eligibility progress" className="mb-5 flex gap-2">{["Basic details", "Health check", "Result"].map((label, i) => <li key={label} aria-current={step === i + 1 ? "step" : undefined} className={cn("flex-1 border-t-4 pt-2 text-[12px]", step >= i + 1 ? "border-primary text-primary" : "border-border text-muted-foreground")}>{i + 1}. {label}</li>)}</ol>
    {step === 1 && <EligibilityRequirements />}
    {result ? <>
      <section aria-live="polite" className="rounded-[20px] border border-border bg-card p-5"><ClipboardCheck size={32} className="mb-3 text-primary" /><h2 className="font-display text-[24px] leading-8">{result.status}</h2><p className="mt-3 text-[14px] leading-6">{result.status === "May Meet Basic Eligibility" ? "Your answers may meet the basic requirements. Hemoglobin and other checks are still required at the blood bank." : "Your answers indicate requirements that need attention before donation."}</p>{result.reasons.length > 0 && <ul className="mt-3 list-disc space-y-2 pl-5 text-[14px] leading-6">{result.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>}</section>
      <MedicalDisclaimer />
      <p className="mt-4 text-[13px] text-muted-foreground">Medical answers are not saved. Your status is shown in Profile only during this page session and clears on refresh. Donor profile setup does not approve you to donate.</p>
      <Button className="mt-5" onClick={() => void navigate({ to: "/donor-registration" })}>Continue to donor profile <ArrowRight size={18} /></Button>
      <Button variant="secondary" className="mt-3" onClick={() => { setResult(null); setStep(1); move(); }}>Check again</Button>
    </> : <form noValidate onSubmit={(e) => { e.preventDefault(); submit(); }} className="mt-6">
      <h2 className="mb-4 font-display text-[21px]">{step === 1 ? "Your basic details" : "Your current health"}</h2>
      <div className="space-y-5">{step === 1 ? <>
        <div className="grid grid-cols-2 gap-3">{field("age", "Age (years)", "number", "120", "1")}{field("weight", "Body weight (kg)", "number", "300", "1", "0.1")}</div>
        {select("gender", "Gender", ["Man", "Woman", "Other / prefer not to say"])}
        {select("bloodGroup", "Blood group", BLOOD_GROUPS)}
        <label htmlFor="volume" className="block text-[14px] font-semibold">Donation volume<select id="volume" className={fieldClass} value={values["volume"]} onChange={(e) => set("volume", e.target.value)}><option value="350">350 ml</option><option value="450">450 ml</option></select></label>
        {question("firstTime", "Is this your first blood donation?")}
        {values["firstTime"] === "no" && field("lastDonation", "Date of last blood donation", "date", localDate(), "1900-01-01")}
      </> : <>
        {question("healthy", "Are you currently feeling well and in good health?")}
        {question("illness", "Have you had a recent illness or fever?")}
        {question("medication", "Are you currently taking any medication?")}
        {question("procedure", "Have you recently had surgery, a tattoo, or a piercing?")}
        {question("pregnancy", "Are you pregnant or have you recently given birth?", true)}
        <p className="text-[13px] leading-5 text-muted-foreground">If you are unsure, choose Yes for a health concern and discuss it with the blood bank. Deferral periods depend on the condition and medical history.</p>
      </>}</div>
      <MedicalDisclaimer />
      <Button type="submit" className="mt-5">{step === 1 ? "Continue" : "View eligibility result"}<ArrowRight size={18} /></Button>
      {step === 2 && <Button type="button" variant="secondary" className="mt-3" onClick={() => { setStep(1); setErrors({}); move(); }}><ArrowLeft size={18} /> Back</Button>}
    </form>}
  </div>;
}