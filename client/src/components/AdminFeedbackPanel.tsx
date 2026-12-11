import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { Feedback } from "@shared/schema";

const KIND_LABEL: Record<string, string> = { bug: "Bug", idea: "Idea", general: "Other" };

export function AdminFeedbackPanel() {
  const { toast } = useToast();
  const { data: items = [], isLoading } = useQuery<Feedback[]>({ queryKey: ["/api/admin/feedback"] });

  async function mark(id: string, status: "new" | "reviewed") {
    await apiRequest("PATCH", `/api/admin/feedback/${id}`, { status });
    queryClient.invalidateQueries({ queryKey: ["/api/admin/feedback"] });
  }

  async function loadDemo() {
    try {
      await apiRequest("POST", "/api/dev/seed-nevada", {});
      queryClient.invalidateQueries();
      toast({ title: "Demo data loaded", description: "Sample Nevada drivers and requests were added." });
    } catch (e: any) {
      toast({ title: "Couldn't load demo data", description: e.message, variant: "destructive" });
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {items.filter((i) => i.status === "new").length} new of {items.length} total
        </p>
        <Button variant="outline" size="sm" onClick={loadDemo} data-testid="button-load-demo">
          Load demo data
        </Button>
      </div>
      {isLoading ? (
        <p role="status">Loading feedback…</p>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-muted-foreground">No feedback yet.</CardContent>
        </Card>
      ) : (
        <ul className="space-y-3">
          {items.map((f) => (
            <li key={f.id}>
              <Card>
                <CardContent className="p-4 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={f.kind === "bug" ? "destructive" : "secondary"}>{KIND_LABEL[f.kind] || f.kind}</Badge>
                    <Badge variant="outline">{f.status === "new" ? "New" : "Reviewed"}</Badge>
                    <span className="text-xs text-muted-foreground">
                      {f.createdAt ? new Date(f.createdAt).toLocaleString() : ""} · page {f.pageUrl || "?"}
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap break-words">{f.message}</p>
                  {(f.email || f.userId) && (
                    <p className="text-xs text-muted-foreground">From: {f.email || `user ${f.userId}`}</p>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => mark(f.id, f.status === "new" ? "reviewed" : "new")}>
                    Mark as {f.status === "new" ? "reviewed" : "new"}
                  </Button>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Admin card that loads, resets or removes the beta test simulation. */
export function SimulationCard() {
  const { toast } = useToast();
  const { data: simStatus } = useQuery<any>({ queryKey: ["/api/admin/simulation"] });
  const sim = simStatus?.loaded ? simStatus : null;
  const [simBusy, setSimBusy] = useState(false);

  async function runSim() {
    setSimBusy(true);
    try {
      await apiRequest("POST", "/api/admin/simulation", {});
      queryClient.invalidateQueries();
      toast({ title: "Test simulation ready", description: "Test customers, drivers and trips were created." });
    } catch (e: any) {
      toast({ title: "Simulation failed", description: e.message, variant: "destructive" });
    } finally {
      setSimBusy(false);
    }
  }

  async function viewAs(userId: string) {
    try {
      const res = await apiRequest("POST", "/api/admin/view-as", { userId });
      const data = await res.json();
      queryClient.clear();
      window.location.href = data.redirect;
    } catch (e: any) {
      toast({ title: "Couldn't switch", description: e.message, variant: "destructive" });
    }
  }

  async function clearSim() {
    setSimBusy(true);
    try {
      await apiRequest("DELETE", "/api/admin/simulation");
      queryClient.invalidateQueries();
      toast({ title: "Test simulation removed" });
    } catch (e: any) {
      toast({ title: "Couldn't remove simulation", description: e.message, variant: "destructive" });
    } finally {
      setSimBusy(false);
    }
  }

  return (
    <div data-testid="simulation-card">
      <Card>
        <CardContent className="space-y-3 py-4">
          <h2 className="text-base font-semibold">Test simulation</h2>
          <p className="text-sm text-muted-foreground">
            Creates 4 test customers and 12 test drivers (some driving now, some online, some planning trips), plus 40 trips: 18 open requests ready to match, and the rest at every stage: accepted,
            picked up, on the way, delivered, confirmed with ratings, and cancelled. Running it again resets it.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={runSim} disabled={simBusy} data-testid="button-run-simulation">
              {simBusy ? "Working…" : "Run test simulation"}
            </Button>
            <Button size="sm" variant="outline" onClick={clearSim} disabled={simBusy} data-testid="button-clear-simulation">
              Remove test data
            </Button>
          </div>
          {sim && (
            <div className="text-sm space-y-1" role="status" data-testid="simulation-result">
              <p>
                Loaded trips: {Object.entries(sim.trips).map(([k, v]) => `${v} ${String(k).replace("_", " ")}`).join(", ")}.
              </p>
              <p>
                Every test account uses the password <strong>{sim.password}</strong>.
              </p>
              <p className="text-muted-foreground">
                Press <strong>View as</strong> to see that person's screens. A banner at the top lets you come back here.
              </p>
              <p className="font-medium pt-1">Customers</p>
              <ul className="space-y-2">
                {sim.customers.map((c: any) => (
                  <AccountRow key={c.email} person={c} onView={() => viewAs(c.userId)} busy={simBusy} />
                ))}
              </ul>
              <p className="font-medium pt-1">Drivers</p>
              <ul className="space-y-2">
                {sim.drivers.map((d: any) => (
                  <AccountRow key={d.email} person={d} detail={d.route} onView={() => viewAs(d.userId)} busy={simBusy} />
                ))}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function AccountRow({ person, detail, onView, busy }: { person: any; detail?: string; onView: () => void; busy: boolean }) {
  return (
    <li className="flex items-center gap-3">
      <img src={person.photo} alt="" className="h-9 w-9 rounded-full border flex-shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="font-medium leading-tight">{person.name}</p>
        <p className="text-xs text-muted-foreground break-all">
          {person.email}
          {detail ? ` · ${detail}` : ""}
        </p>
      </div>
      <Button size="sm" variant="outline" onClick={onView} disabled={busy} data-testid={`button-view-as-${person.userId}`}>
        View as
      </Button>
    </li>
  );
}
