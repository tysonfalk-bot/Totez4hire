import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MatchMap, MapLegend, fitLabel, money } from "@/components/MatchMap";

type Row = {
  tote: {
    id: string;
    itemDescription: string;
    itemSize: string;
    pickupCity: string;
    dropoffCity: string;
    pickup: { lat: number; lng: number };
    dropoff: { lat: number; lng: number };
    tripMiles: number;
    paymentAmount: number | null;
    price: { low: number; high: number; suggested: number };
  };
  drivers: Array<{
    driverProfileId: string;
    firstName: string;
    online: boolean;
    vehicle: string | null;
    route: { from: string; to: string; start: { lat: number; lng: number }; end: { lat: number; lng: number } };
    detourMiles: number;
    detourMinutes: number;
    fit: string;
    earnings: { pay: number; net: number; gasCost: number };
  }>;
  driverCount: number;
};

/** Every open request with its best-fitting drivers, routes and money on both sides. */
export function AdminMatchesPanel() {
  const { data = [], isLoading } = useQuery<Row[]>({ queryKey: ["/api/admin/matches"] });
  const [open, setOpen] = useState<string | null>(null);

  if (isLoading) return <p role="status">Matching requests to drivers…</p>;
  const matched = data.filter((r) => r.driverCount > 0).length;
  const value = data.reduce((s, r) => s + (r.tote.paymentAmount || r.tote.price.suggested), 0);

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground" data-testid="text-match-summary">
        {data.length} open requests, {matched} with at least one driver whose route fits. Together they're worth about {money(value)}.
      </p>
      {data.length === 0 && (
        <Card>
          <CardContent className="py-8 text-center text-muted-foreground">
            No open requests. Run the test simulation on the Beta feedback tab to load some.
          </CardContent>
        </Card>
      )}
      {data.map(({ tote, drivers, driverCount }) => (
        <Card key={tote.id} data-testid={`card-admin-match-${tote.id}`}>
          <CardContent className="p-5 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-semibold">{tote.itemDescription}</h3>
                <p className="text-sm text-muted-foreground">
                  {tote.pickupCity} to {tote.dropoffCity} · {tote.tripMiles} mi · {tote.itemSize}
                </p>
              </div>
              <div className="text-right text-sm">
                <p className="font-semibold">
                  Customer pays {tote.paymentAmount ? money(tote.paymentAmount) : `${money(tote.price.suggested)} (suggested)`}
                </p>
                <p className="text-muted-foreground">Suggested range {money(tote.price.low)} to {money(tote.price.high)}</p>
              </div>
            </div>
            {driverCount === 0 ? (
              <p className="text-sm">No driver routes fit yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <caption className="sr-only">Best matching drivers for {tote.itemDescription}</caption>
                  <thead className="text-left text-muted-foreground">
                    <tr>
                      <th scope="col" className="py-1 pr-3 font-medium">Driver</th>
                      <th scope="col" className="py-1 pr-3 font-medium">Route</th>
                      <th scope="col" className="py-1 pr-3 font-medium">Fit</th>
                      <th scope="col" className="py-1 pr-3 font-medium">Driver earns</th>
                    </tr>
                  </thead>
                  <tbody>
                    {drivers.map((d) => (
                      <tr key={d.driverProfileId} className="border-t">
                        <td className="py-1 pr-3">
                          {d.firstName} {d.online && <Badge className="ml-1">Online</Badge>}
                        </td>
                        <td className="py-1 pr-3">{d.route.from} to {d.route.to}</td>
                        <td className="py-1 pr-3">{fitLabel[d.fit] ?? d.fit}, +{d.detourMiles} mi ({d.detourMinutes} min)</td>
                        <td className="py-1 pr-3">{money(d.earnings.pay)} ({money(d.earnings.net)} after gas)</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {driverCount > drivers.length && (
                  <p className="text-xs text-muted-foreground mt-1">and {driverCount - drivers.length} more</p>
                )}
              </div>
            )}
            <Button size="sm" variant="outline" aria-expanded={open === tote.id} onClick={() => setOpen(open === tote.id ? null : tote.id)}>
              {open === tote.id ? "Hide map" : "Show map"}
            </Button>
            {open === tote.id && (
              <div className="space-y-2">
                <MatchMap
                  pickup={tote.pickup}
                  dropoff={tote.dropoff}
                  pickupLabel={tote.pickupCity}
                  dropoffLabel={tote.dropoffCity}
                  routes={drivers.map((d) => d.route)}
                  height={280}
                  label={`Map of ${tote.itemDescription} from ${tote.pickupCity} to ${tote.dropoffCity} with ${drivers.length} driver routes`}
                />
                <MapLegend />
              </div>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
