
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { BLOOD_GROUPS } from "@/lib/blood";
import { Button, EmptyState, PageTitle, Spinner } from "@/components/bl/ui";
import { useStored } from "@/components/bl/hooks";
import { communityService, type Community } from "@/services/communityService";
import { authService, DEFAULT_PROFILE } from "@/services/authService";
import { isApiConnected } from "@/services/config";

export const Route = createFileRoute("/communities")({
  head: () => ({
    meta: [
      { title: "Communities – BloodLink" },
      { name: "description", content: "Join local donor groups and see blood group coverage in your area." },
      { property: "og:title", content: "Communities – BloodLink" },
      { property: "og:description", content: "Local donor groups and blood group coverage." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Communities,
});

const readProfile = () => authService.getProfile();

function Communities() {
  const [profile] = useStored(readProfile, DEFAULT_PROFILE);
  const isAdmin = profile.signedIn && profile.role === "Admin";

  const [list, setList] = useState<Community[]>([]);
  const [loading, setLoading] = useState(isApiConnected());
  const [error, setError] = useState<string | null>(null);

  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState("");
  const [area, setArea] = useState("");

  const load = () => {
    if (!isApiConnected()) return;

    setLoading(true);
    setError(null);

    communityService
      .list()
      .then(setList)
      .catch((e: unknown) =>
        setError(e instanceof Error ? e.message : "Couldn't load communities.")
      )
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  async function toggle(c: Community) {
    try {
      await (c.joined
        ? communityService.leave(c.id)
        : communityService.join(c.id));

      toast.success(c.joined ? "You left the community." : "You joined the community.");
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Something went wrong.");
    }
  }

  function resetForm() {
    setCreating(false);
    setEditingId(null);
    setName("");
    setArea("");
  }

  async function create() {
    if (name.trim().length < 3 || area.trim().length < 2) {
      toast.error("Add a valid group name and area.");
      return;
    }

    setSaving(true);

    try {
      await communityService.create({
        name: name.trim().slice(0, 80),
        area: area.trim().slice(0, 80),
      });

      resetForm();
      toast.success("Community created successfully.");
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't create the community.");
    } finally {
      setSaving(false);
    }
  }

  function startEditing(c: Community) {
    setCreating(false);
    setEditingId(c.id);
    setName(c.name);
    setArea(c.area);
  }

  async function updateCommunity() {
    if (!editingId) return;

    if (name.trim().length < 3 || area.trim().length < 2) {
      toast.error("Add a valid group name and area.");
      return;
    }

    setSaving(true);

    try {
      await communityService.update(editingId, {
        name: name.trim().slice(0, 80),
        area: area.trim().slice(0, 80),
      });

      resetForm();
      toast.success("Community updated successfully.");
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't update the community.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteCommunity(c: Community) {
    const confirmed = window.confirm(
      `Are you sure you want to delete "${c.name}"?\n\nThis removes the community record only. Related posts, comments and chat messages will not be deleted.`
    );

    if (!confirmed) return;

    try {
      await communityService.delete(c.id);
      toast.success("Community deleted successfully.");
      setList((current) => current.filter((item) => item.id !== c.id));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't delete the community.");
    }
  }

  return (
    <>
      <PageTitle title="Communities" sub="Donor groups near you" />

      {isAdmin && (
        <div className="mb-4">
          {creating ? (
            <section className="space-y-2.5 rounded-[20px] border border-border bg-card p-4">
              <input
                aria-label="Group name"
                placeholder="Group name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={80}
                className="h-[52px] w-full rounded-full border border-border bg-muted px-5 text-[15px] focus:border-primary focus:outline-hidden"
              />

              <input
                aria-label="Area"
                placeholder="Area or city"
                value={area}
                onChange={(e) => setArea(e.target.value)}
                maxLength={80}
                className="h-[52px] w-full rounded-full border border-border bg-muted px-5 text-[15px] focus:border-primary focus:outline-hidden"
              />

              <div className="grid grid-cols-2 gap-2">
                <Button variant="secondary" onClick={resetForm} disabled={saving}>
                  Cancel
                </Button>
                <Button onClick={() => void create()} disabled={saving}>
                  {saving ? "Creating..." : "Create group"}
                </Button>
              </div>
            </section>
          ) : (
            <Button variant="ghost-ruby" onClick={() => {
              setEditingId(null);
              setName("");
              setArea("");
              setCreating(true);
            }}>
              Create a community
            </Button>
          )}
        </div>
      )}

      {isAdmin && editingId && (
        <section className="mb-4 space-y-2.5 rounded-[20px] border border-border bg-card p-4">
          <h2 className="font-display text-[17px] font-bold">Edit community</h2>

          <input
            aria-label="Edit group name"
            placeholder="Group name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            className="h-[52px] w-full rounded-full border border-border bg-muted px-5 text-[15px] focus:border-primary focus:outline-hidden"
          />

          <input
            aria-label="Edit area"
            placeholder="Area or city"
            value={area}
            onChange={(e) => setArea(e.target.value)}
            maxLength={80}
            className="h-[52px] w-full rounded-full border border-border bg-muted px-5 text-[15px] focus:border-primary focus:outline-hidden"
          />

          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={resetForm} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={() => void updateCommunity()} disabled={saving}>
              {saving ? "Saving..." : "Save changes"}
            </Button>
          </div>
        </section>
      )}

      {loading ? (
        <div className="grid h-[160px] place-items-center">
          <Spinner />
        </div>
      ) : error ? (
        <EmptyState>{error}</EmptyState>
      ) : list.length === 0 ? (
        <EmptyState>
          No communities yet. Donor groups from blood banks, colleges and neighbourhoods will appear here once they join BloodLink.
        </EmptyState>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {list.map((c) => {
            const total =
              Object.values(c.distribution).reduce<number>(
                (a, b) => a + (b ?? 0),
                0
              ) || 1;

            return (
              <section
                key={c.id}
                className="rounded-[20px] border border-border bg-card p-4"
              >
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                  <div className="min-w-0">
                    <h2 className="truncate font-display text-[18px] font-bold">
                      {c.name}
                    </h2>
                    <p className="text-[13px] text-muted-foreground">
                      {c.area} · {c.memberCount} members
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => void toggle(c)}
                    className={
                      c.joined
                        ? "h-9 rounded-full border border-border px-4 text-[13px] font-semibold"
                        : "h-9 rounded-full bg-primary px-4 text-[13px] font-semibold text-primary-foreground"
                    }
                  >
                    {c.joined ? "Leave" : "Join"}
                  </button>
                </div>

                {isAdmin && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      variant="secondary"
                      onClick={() => startEditing(c)}
                    >
                      Edit
                    </Button>

                    <Button
                      variant="secondary"
                      onClick={() => void deleteCommunity(c)}
                    >
                      Delete
                    </Button>
                  </div>
                )}

                <div
                  className="mt-4 grid grid-cols-8 items-end gap-1.5"
                  aria-label="Blood group distribution"
                >
                  {BLOOD_GROUPS.map((g) => {
                    const n = c.distribution[g] ?? 0;

                    return (
                      <div key={g} className="flex flex-col items-center gap-1">
                        <div className="flex h-14 w-full items-end rounded-md bg-muted">
                          <div
                            className="w-full rounded-md bg-primary"
                            style={{
                              height: `${Math.max(4, (n / total) * 100)}%`,
                            }}
                            title={`${g}: ${n}`}
                          />
                        </div>
                        <span className="text-[10px] font-medium text-muted-foreground">
                          {g}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
