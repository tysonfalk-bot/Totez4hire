import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { MatchMap, MapLegend, fitLabel, money } from "@/components/MatchMap";
import { ProfileDialog, Stars } from "@/components/ProfileDialog";

type Match = {
  id: string;
  itemDescription: string;
  itemSize: string;
  urgency: string;
  pickupCity: string;
  dropoffCity: string;
  pickupTimeRange?: string | null;
  pickup: { lat: number; lng: number };
  dropoff: { lat: number; lng: number };
  tripMiles: number;
  detourMiles: number;
  detourMinutes: number;
  fit: string;
  route: { from: string; to: string; start: { lat: number; lng: number }; end: { lat: number; lng: number } };
  earnings: { pay: number; gasCost: number; net: number; perExtraMile: number | null; isSuggested: boolean };
  dropoffApproximate?: boolean;
  requester: { id: string; name: string; photo: string; rating: number | null; reviewCount: number } | null;
};

/** Open requests that fit this driver's routes, with the route on a map and what they'd earn. */
export function DriverMatches({ profileId }: { profileId: string }) {
  const { toast } = useToast();
  const [openMap, setOpenMap] = useState<string | null>(null);
  const [customer, setCustomer] = useState<string | null>(null);
  const key = [`/api/driver/${profileId}/matches`];
  const { data, isLoading } = useQuery<{ routes: { id: string; from: string; to: string }[]; matches: Match[] }>({
    queryKey: key,
  });

  const accept = useMutation({
    mutationFn: (id: string) => apiRequest("POST", `/api/delivery/request/${id}/accept`, { driverId: profileId }),
    onSuccess: () => {
      queryClient.invalidateQueries();
      toast({ title: "Tote accepted", description: "It's now in your Active tab. The customer can message you." });
    },
    onError: (e: Error) => toast({ title: "Couldn't accept", description: e.message, variant: "destructive" }),
  });

  if (isLoading) return <p role="status" className="text-sm text-muted-foreground">Finding matches…</p>;
  const matches = data?.matches ?? [];
  const totalNet = matches.reduce((s, m) => s + m.earnings.net, 0);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold mb-1">Matched requests ({matches.length})</h2>
        <p className="text-sm text-muted-foreground">
          {data?.routes.length
            ? `Requests that fit your route${data.routes.length > 1 ? "s" : ""}: ${data.routes.map((r) => `${r.from} to ${r.to}`).join(", ")}.`
            : "Add a route in your profile to see requests that fit it."}
          {matches.length > 0 && ` Taking all of them could earn about ${money(Math.round(totalNet))} after gas.`}
        </p>
      </div>

      {matches.length === 0 ? (
        <Card>
          <CardContent className="p-6 text-center text-muted-foreground">No open requests fit your routes right now.</CardContent>
        </Card>
      ) : (
        matches.map((m) => (
          <Card key={m.id} data-testid={`card-match-${m.id}`}>
            <CardContent className="p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-semibold">{m.itemDescription}</h3>
                  <p className="text-sm text-muted-foreground">
                    {m.pickupCity} to {m.dropoffCity} · {m.tripMiles} mi · {m.itemSize}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-2xl font-bold" data-testid={`text-match-pay-${m.id}`}>{money(m.earnings.pay)}</p>
                  <p className="text-xs text-muted-foreground">
                    {m.earnings.isSuggested ? "suggested price" : "offered"} · about {money(m.earnings.net)} after gas
                  </p>
                </div>
              </div>
              {m.requester && (
                <button
                  onClick={() => setCustomer(m.requester!.id)}
                  className="flex items-center gap-2 text-left rounded-md hover:bg-muted p-1 -m-1"
                  aria-label={`Open ${m.requester.name}'s profile`}
                  data-testid={`button-customer-profile-${m.id}`}
                >
                  <img src={m.requester.photo} alt="" className="h-8 w-8 rounded-full border" />
                  <span className="text-sm font-medium">{m.requester.name}</span>
                  <Stars value={m.requester.rating} size={12} />
                  {m.requester.reviewCount > 0 && (
                    <span className="text-xs text-muted-foreground">({m.requester.reviewCount})</span>
                  )}
                </button>
              )}
              <p className="text-xs text-muted-foreground">
                Drop-off is shown as an area near {m.dropoffCity}. You'll get the exact address after you accept.
              </p>
              <div className="flex flex-wrap gap-2">
                <Badge variant={m.fit === "on_route" ? "default" : "secondary"}>{fitLabel[m.fit] ?? m.fit}</Badge>
                <Badge variant="outline">+{m.detourMiles} mi, about {m.detourMinutes} min extra</Badge>
                {m.earnings.perExtraMile != null && (
                  <Badge variant="outline">{money(m.earnings.perExtraMile)} per extra mile</Badge>
                )}
                <Badge variant="outline">Your route: {m.route.from} to {m.route.to}</Badge>
                {m.pickupTimeRange && <Badge variant="outline">{m.pickupTimeRange}</Badge>}
              </div>
              {openMap === m.id && (
                <div className="space-y-2">
                  <MatchMap
                    pickup={m.pickup}
                    dropoff={m.dropoff}
                    pickupLabel={m.pickupCity}
                    dropoffLabel={m.dropoffCity}
                    routes={[m.route]}
                    dropoffApproximate
                    label={`Map of your route from ${m.route.from} to ${m.route.to} with a stop to carry ${m.itemDescription} from ${m.pickupCity} to ${m.dropoffCity}`}
                  />
                  <MapLegend />
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  onClick={() => accept.mutate(m.id)}
                  disabled={accept.isPending}
                  data-testid={`button-accept-match-${m.id}`}
                >
                  Accept for {money(m.earnings.pay)}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setOpenMap(openMap === m.id ? null : m.id)}
                  aria-expanded={openMap === m.id}
                  data-testid={`button-match-map-${m.id}`}
                >
                  {openMap === m.id ? "Hide route" : "Show route"}
                </Button>
              </div>
            </CardContent>
          </Card>
        ))
      )}
      <ProfileDialog kind="customer" id={customer} open={Boolean(customer)} onOpenChange={(o) => !o && setCustomer(null)} />
    </div>
  );
}
