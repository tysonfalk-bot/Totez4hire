import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Eye } from "lucide-react";

/** Shown while an admin is looking at the site as a test account. */
export function ViewAsBanner() {
  const { user, viewingAs } = useAuth();
  if (!viewingAs || !user) return null;

  async function stop() {
    const res = await apiRequest("POST", "/api/admin/view-as/stop", {});
    const data = await res.json();
    queryClient.clear();
    window.location.href = data.redirect;
  }

  return (
    <div
      role="region"
      aria-label="Admin preview"
      className="sticky top-0 z-[60] bg-amber-300 text-amber-950 px-4 py-2 text-sm flex flex-wrap items-center justify-center gap-x-3 gap-y-1"
    >
      <Eye className="h-4 w-4" aria-hidden="true" />
      <span>
        Viewing as <strong>{user.firstName} {user.lastName}</strong> ({user.isDriver ? "driver" : "customer"}).
        This is what they see.
      </span>
      <div className="flex gap-2">
        {user.isDriver ? (
          <a className="underline font-medium" href="/driver/dashboard">Driver dashboard</a>
        ) : null}
        <a className="underline font-medium" href="/my-totes">My Totes</a>
        <a className="underline font-medium" href="/routes">Routes map</a>
      </div>
      <Button size="sm" variant="secondary" className="h-7" onClick={stop} data-testid="button-stop-view-as">
        Back to admin
      </Button>
    </div>
  );
}
