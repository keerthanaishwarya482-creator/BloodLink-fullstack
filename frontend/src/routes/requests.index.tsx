import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect } from "react";
import { Drop, EmptyState, PageTitle } from "@/components/bl/ui";
import { useStored } from "@/components/bl/hooks";
import { ACTIVE, requestService, type EmergencyRequest } from "@/services/requestService";
import { cn } from "@/lib/utils";
import { STATUS_LABEL } from "@/lib/status";

export const Route = createFileRoute("/requests/")({
  head: () => ({
    meta: [
      { title: "Requests – BloodLink" },
      { name: "description", content: "Track your emergency blood requests and donor escalation." },
      { property: "og:title", content: "Requests – BloodLink" },
      { property: "og:description", content: "Track your emergency blood requests and donor escalation." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Requests,
});

const read = () => requestService.list();

function Requests() {
  useEffect(() => { void requestService.syncMine().catch(() => undefined); }, []);
  const [list] = useStored<EmergencyRequest[]>(read, []);
  const active = list.filter((r) => ACTIVE.includes(r.status));
  const past = list.filter((r) => !ACTIVE.includes(r.status));
  return (
    <>
      <PageTitle
        title="Requests"
        sub="Your emergency blood requests"
        right={
          <Link to="/request" className="flex h-10 items-center rounded-full bg-primary px-4 text-[14px] font-semibold text-primary-foreground">
            New request
          </Link>
        }
      />
      {list.length === 0 ? (
        <EmptyState icon={<Drop size={28} />}>
          No requests yet. When you raise an emergency, its live matching and escalation status will appear here.
        </EmptyState>
      ) : (
        <>
          <Group title="Active" items={active} empty="No active requests right now." />
          <Group title="Past" items={past} empty="Fulfilled and cancelled requests will appear here." />
        </>
      )}
    </>
  );
}

function Group({ title, items, empty }: { title: string; items: EmergencyRequest[]; empty: string }) {
  return (
    <section className="mb-6">
      <h2 className="mb-3 font-display text-[19px] font-medium">{title}</h2>
      {items.length === 0 ? (
        <p className="text-[14px] text-muted-foreground">{empty}</p>
      ) : (
        <div className="space-y-2">
          {items.map((r) => (
            <Link key={r.localId} to="/requests/$id" params={{ id: r.localId }} className="grid min-h-[60px] grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-[16px] border border-border bg-card px-4 py-3">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-primary-soft font-display text-[13px] font-bold text-primary">{r.bloodGroup}</span>
              <div className="min-w-0">
                <p className="truncate text-[14px] font-medium">{r.hospitalName}</p>
                <p className="truncate text-[12px] text-muted-foreground">
                  {r.units} × {r.component} · {r.urgency} · {new Date(r.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                </p>
              </div>
              <span
                className={cn(
                  "rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide",
                  r.status === "fulfilled" ? "bg-success text-primary-foreground" : r.status === "cancelled" ? "bg-muted text-muted-foreground" : "bg-primary text-primary-foreground",
                )}
              >
                {STATUS_LABEL[r.status]}
              </span>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
