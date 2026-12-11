import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MatchMap, MapLegend, fitLabel, money, type MatchRoute } from "@/components/MatchMap";
import { ProfileDialog, Stars } from "@/components/ProfileDialog";

type DriverMatch = {
  driverProfileId: string;
  firstName: string;
  name: string;
  photo: string;
  rating: number | null;
  totesCompleted: number | null;
  vehicle: string | null;
  online: boolean;
  route: MatchRoute;
  detourMiles: number;
  detourMinutes: number;
  fit: string;
  earnings: { pay: number; net: number };
};

type Result = {
  tote: {
    pickup: { lat: number; lng: number };
    dropoff: { lat: number; lng: number };
    pickupCity: string;
    dropoffCity: string;
    tripMiles: number;
    paymentAmount: number | null;
    price: { low: number; high: number; suggested: number };
  } | null;
  drivers: DriverMatch[];
};

/**
 * For a customer's tote: which drivers' routes fit it (or the assigned driver's route),
 * a map of those routes, and how the offer compares with the suggested price.
 */
export function ToteMatches({ toteId, assignedDriverId }: { toteId: string; assignedDriverId?: string | null }) {
  const [showMap, setShowMap] = useState(false);
  const [profile, setProfile] = useState<string | null>(null);
  const { data, isLoading } = useQuery<Result>({ queryKey: [`/api/totes/${toteId}/matches`] });

  if (isLoading) return <p role="status" className="text-sm text-muted-foreground">Checking drivers on this route…</p>;
  if (!data?.tote) return null;
  const { tote } = data;
  const drivers = assignedDriverId
    ? data.drivers.filter((d) => d.driverProfileId === assignedDriverId)
    : data.drivers;
  const online = drivers.filter((d) => d.online).length;
  const shown = drivers.slice(0, 3);
  const offer = tote.paymentAmount;

  return (
    <section className="rounded-md border p-3 space-y-3" aria-label="Matched drivers">
      {assignedDriverId ? (
        <p className="text-sm font-medium">
          {drivers.length ? "Your driver's route" : "Your driver is making a special trip for this one."}
        </p>
      ) : (
        <>
          <p className="text-sm font-medium" data-testid={`text-match-count-${toteId}`}>
            {drivers.length === 0
              ? "No drivers on this route yet. We'll keep looking."
              : `${drivers.length} driver${drivers.length === 1 ? "" : "s"} already drive this way${online ? `, ${online} online now` : ""}.`}
          </p>
          <p className="text-sm text-muted-foreground">
            Trip is about {tote.tripMiles} miles. Suggested price: {money(tote.price.low)} to {money(tote.price.high)}.
            {offer
              ? offer < tote.price.low
                ? ` Your offer of ${money(offer)} is on the low side, so raising it may get a driver sooner.`
                : ` Your offer of ${money(offer)} is in a good range.`
              : ` You haven't set a price, so drivers see the suggested ${money(tote.price.suggested)}.`}
          </p>
        </>
      )}

      {shown.length > 0 && (
        <ul className="space-y-2">
          {shown.map((d) => (
            <li key={d.driverProfileId}>
              <button
                onClick={() => setProfile(d.driverProfileId)}
                className="w-full text-left text-sm flex items-start gap-3 rounded-md hover:bg-muted p-2 -mx-2"
                aria-label={`Open ${d.name}'s profile`}
                data-testid={`button-driver-profile-${d.driverProfileId}`}
              >
                <img src={d.photo} alt="" className="h-10 w-10 rounded-full border flex-shrink-0" />
                <span className="min-w-0 flex-1 space-y-0.5">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{d.name}</span>
                    <Stars value={d.rating} size={12} />
                    {d.online && <Badge variant="default">Online</Badge>}
                  </span>
                  <span className="block text-muted-foreground">
                    {d.route.from} to {d.route.to}
                    {d.vehicle ? ` · ${d.vehicle}` : ""}
                  </span>
                  <Badge variant="outline">{fitLabel[d.fit] ?? d.fit}, +{d.detourMiles} mi</Badge>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap gap-2">
      <Button
        size="sm"
        variant="outline"
        onClick={() => setShowMap(!showMap)}
        aria-expanded={showMap}
        data-testid={`button-tote-map-${toteId}`}
      >
        {showMap ? "Hide map" : drivers.length ? "Show routes on map" : "Show trip on map"}
      </Button>
      {!assignedDriverId && (
        <Button size="sm" variant="ghost" asChild>
          <a href={`/routes?town=${encodeURIComponent(tote.pickupCity)}`} data-testid={`link-routes-${toteId}`}>
            Drivers heading to {tote.pickupCity.replace(/, NV$/, "")}
          </a>
        </Button>
      )}
      </div>
      {showMap && (
        <div className="space-y-2">
          <MatchMap
            pickup={tote.pickup}
            dropoff={tote.dropoff}
            pickupLabel={tote.pickupCity}
            dropoffLabel={tote.dropoffCity}
            routes={shown.map((d) => d.route)}
            label={`Map of your item's trip from ${tote.pickupCity} to ${tote.dropoffCity}${shown.length ? ` and ${shown.length} matching driver routes` : ""}`}
          />
          {shown.length > 0 && <MapLegend />}
        </div>
      )}
      <ProfileDialog kind="driver" id={profile} open={Boolean(profile)} onOpenChange={(o) => !o && setProfile(null)} />
    </section>
  );
}
