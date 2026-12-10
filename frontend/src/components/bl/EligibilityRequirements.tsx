import { Drop } from "./ui";

const requirements = [
  ["Age", "18–65 years", "First-time donors should not be over 60 years."],
  ["Body weight", "45 kg minimum", "For 350 ml; more than 55 kg for 450 ml."],
  ["Hemoglobin", "12.5 g/dL minimum", "Measured by the blood bank before donation."],
  ["Whole blood interval", "90 / 120 days", "90 days for men; 120 days for women."],
];
export function EligibilityRequirements() {
  return <>
    <div className="mt-2 flex items-center gap-3"><span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-primary-soft"><Drop size={32} /></span><div><h2 className="font-display text-[19px] font-medium">Basic Indian donation guidelines</h2><p className="text-[13px] text-muted-foreground">Whole blood donation</p></div></div>
    <div className="mt-4 grid grid-cols-2 gap-3">{requirements.map(([label, value, detail]) => <article key={label} className="rounded-[20px] border border-border bg-card p-4"><h3 className="text-[13px] font-semibold text-muted-foreground">{label}</h3><p className="mt-1 text-[16px] font-semibold text-primary">{value}</p><p className="mt-1 text-[12px] leading-5 text-muted-foreground">{detail}</p></article>)}</div>
  </>;
}
export function MedicalDisclaimer() {
  return <aside className="mt-5 border-l-2 border-primary pl-4 text-[13px] leading-5 text-muted-foreground"><p className="font-semibold text-foreground">Not a medical approval</p>Only a qualified blood bank medical professional can decide final eligibility after checking hemoglobin, blood pressure, pulse, temperature, and medical history. This check does not authorize a donation.</aside>;
}