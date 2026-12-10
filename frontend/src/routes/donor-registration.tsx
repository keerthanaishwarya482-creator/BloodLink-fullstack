import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Button, PageTitle } from "@/components/bl/ui";
import { MedicalDisclaimer } from "@/components/bl/EligibilityRequirements";
import { useStored } from "@/components/bl/hooks";
import { eligibilityService } from "@/services/eligibilityService";
import { donorProfileSchema, donorRegistrationService } from "@/services/donorRegistrationService";
import { BLOOD_GROUPS } from "@/lib/blood";

export const Route = createFileRoute("/donor-registration")({
  head: () => ({ meta: [
    { title: "Donor profile setup – BloodLink" },
    { name: "description", content: "Complete your preliminary eligibility check before setting up a BloodLink donor profile." },
    { property: "og:title", content: "Donor profile setup – BloodLink" },
    { property: "og:description", content: "Set up your donor profile after a preliminary eligibility check. Medical approval is still required." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }), component: DonorRegistration,
});
function DonorRegistration() {
  const [summary] = useStored(eligibilityService.getSummary, null);
  const [name, setName] = useState("");
  const [group, setGroup] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const navigate = useNavigate();
  const inputClass = "mt-2 h-12 w-full rounded-[14px] border border-input bg-card px-3 text-[15px] outline-none focus:ring-2 focus:ring-ring";
  return <>
    <PageTitle title="Donor profile setup" />
    {!summary ? <><p className="text-[15px] leading-6">Complete the Blood Donor Eligibility Check before continuing.</p><Link to="/eligibility" className="mt-5 block font-semibold text-primary">Eligibility Check →</Link></> : <>
      <p className="mb-5 text-[14px] leading-6 text-muted-foreground">Check completed: <span className="font-semibold text-foreground">{summary.status}</span>. This is not approval to donate.</p>
      <form noValidate onSubmit={(e) => {
        e.preventDefault();
        const parsed = donorProfileSchema.safeParse({ name, bloodGroup: group });
        if (!parsed.success) { setErrors(Object.fromEntries(parsed.error.issues.map((issue) => [String(issue.path[0]), issue.message]))); return; }
        try { void donorRegistrationService.setup(parsed.data).then(() => navigate({ to: "/profile" })).catch((err) => setErrors({ form: err instanceof Error ? err.message : "Could not save donor profile." })); }
        catch (err) { setErrors({ form: err instanceof Error ? err.message : "Couldn't save your profile." }); }
      }}>
        <label htmlFor="donor-name" className="block text-[14px] font-semibold">Name</label><input id="donor-name" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} className={inputClass} aria-invalid={Boolean(errors["name"])} autoComplete="name" />
        {errors["name"] && <p role="alert" className="mt-1 text-[13px] text-destructive">{errors["name"]}</p>}
        <label htmlFor="donor-group" className="mt-5 block text-[14px] font-semibold">Blood group</label><select id="donor-group" value={group} onChange={(e) => setGroup(e.target.value)} className={inputClass} aria-invalid={Boolean(errors["bloodGroup"])}><option value="">Select</option>{BLOOD_GROUPS.map((g) => <option key={g}>{g}</option>)}</select>
        {errors["bloodGroup"] && <p role="alert" className="mt-1 text-[13px] text-destructive">{errors["bloodGroup"]}</p>}
        <p className="mt-5 text-[13px] leading-5 text-muted-foreground">Your donor profile is saved to the BloodLink account database when you are signed in with a Donor account. Medical answers are never saved.</p>
        <MedicalDisclaimer />
        {errors["form"] && <p role="alert" className="mt-3 text-[13px] text-destructive">{errors["form"]}</p>}
        <Button type="submit" className="mt-5">Save donor profile</Button>
      </form>
    </>}
  </>;
}