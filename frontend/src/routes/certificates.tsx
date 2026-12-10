import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Award, Download, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { certificateService, type Certificate } from "@/services/certificateService";
import { authService } from "@/services/authService";
import { Button, EmptyState, PageTitle } from "@/components/bl/ui";

export const Route = createFileRoute("/certificates")({
  head: () => ({ meta: [{ title: "My Certificates – BloodLink" }, { name: "description", content: "Download your verified BloodLink donation certificates." }] }),
  component: CertificatesPage,
});

function CertificatesPage() {
  const [items, setItems] = useState<Certificate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!authService.getProfile().signedIn) { setLoading(false); return; }
    certificateService.list().then(setItems).catch((e: unknown) => setError(e instanceof Error ? e.message : "Unable to load certificates.")).finally(() => setLoading(false));
  }, []);
  async function download(item: Certificate) {
    try {
      const blob = await certificateService.toPngBlob(item);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url; a.download = `BloodLink-${item.id}.png`; a.click();
      URL.revokeObjectURL(url);
    } catch { toast.error("Unable to download this certificate."); }
  }
  return <div className="py-6 sm:py-8">
    <PageTitle title="My Certificates" sub="Your verified donations and certificates of appreciation." />
    <section aria-labelledby="certificate-sample-title" className="mt-5 overflow-hidden rounded-2xl border border-rose-100 bg-white p-3 shadow-sm sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
        <div><h2 id="certificate-sample-title" className="text-base font-extrabold text-slate-900">Sample certificate preview</h2><p className="mt-1 text-xs text-slate-500">This is an example of the certificate design donors receive after donation verification.</p></div>
        <span className="rounded-full bg-amber-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-amber-700">Sample only</span>
      </div>
      <div className="overflow-hidden rounded-xl bg-rose-50">
        <img src="/images/bloodlink-certificate-template.webp" alt="Sample BloodLink certificate of appreciation showing the certificate design" className="block h-auto w-full" />
      </div>
    </section>
    {!authService.getProfile().signedIn ? <section className="mt-5 rounded-2xl border bg-white p-6 text-center"><Award className="mx-auto mb-3 text-[#c51d24]" size={34}/><p className="font-semibold">Sign in to view your issued certificates</p><Link className="mt-3 inline-flex rounded-full bg-[#c51d24] px-5 py-2.5 text-sm font-semibold text-white" to="/profile?mode=login">Sign in</Link></section>
    : loading ? <p className="py-10 text-center text-sm text-muted-foreground">Loading your certificates…</p>
    : error ? <EmptyState>{error}</EmptyState>
    : items.length === 0 ? <EmptyState>Your issued certificate will appear here after an administrator verifies your donation.</EmptyState>
    : <div className="mt-5 grid gap-6">{items.map((item) => <article key={item.id} className="overflow-hidden rounded-2xl border border-rose-100 bg-white p-3 shadow-sm sm:p-5">
      <div className="relative overflow-hidden rounded-xl">
        <img src="/images/bloodlink-certificate-template.webp" alt="BloodLink certificate of appreciation template" className="block h-auto w-full" />
        <div className="absolute left-[31.5%] top-[37.5%] flex h-[11%] w-[37%] items-center justify-center overflow-hidden bg-[#fff5f4]/95 px-1 text-center font-serif text-[clamp(13px,4vw,42px)] italic text-[#790d18]">{item.donorName}</div>
        <div className="absolute left-[14%] top-[72.8%] flex h-[5%] w-[18%] items-center justify-center bg-[#fff5f4] text-[clamp(7px,1.8vw,18px)] font-bold text-black">{new Date(item.donationDate || item.issuedAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}</div>
        <div className="absolute left-[40.5%] top-[72.8%] flex h-[5%] w-[23%] items-center justify-center overflow-hidden bg-[#fff5f4] text-[clamp(7px,1.8vw,18px)] font-bold text-black">{item.id}</div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 px-1 pt-4"><div className="min-w-0"><p className="flex items-center gap-2 text-sm font-bold"><ShieldCheck size={17} className="text-emerald-600"/> Verified donation</p><p className="mt-1 text-xs text-muted-foreground">Certificate ID: {item.id}</p></div><Button onClick={() => void download(item)}><Download size={16}/> Download certificate</Button></div>
    </article>)}</div>}
  </div>;
}
