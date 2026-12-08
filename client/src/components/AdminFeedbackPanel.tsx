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
