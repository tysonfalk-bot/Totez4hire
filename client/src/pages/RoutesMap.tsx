import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { MapContainer, TileLayer, Polyline, Marker, Circle, Tooltip } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Navbar } from "@/components/Navbar";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { ProfileDialog, Stars } from "@/components/ProfileDialog";
import { Car, Truck, Clock } from "lucide-react";

type LatLng = { lat: number; lng: number };
type MapDriver = {
  driverProfileId: string;
  name: string;
  photo: string;
  rating: number | null;
  totesCompleted: number | null;
  vehicle: string | null;
  vehicleType: string | null;
  state: "driving" | "online" | "planned";
  roughLocation: LatLng;
  route: { from: string; to: string; start: LatLng; end: LatLng; regular: boolean };
  nextDeparture: string | null;
  eta: string | null;
  passed: boolean;
  detourMiles: number | null;
};

const stateText = { driving: "Driving now", online: "Online, leaving soon", planned: "Planned trip" };
const stateColor = { driving: "#16a34a", online: "#2563eb", planned: "#9333ea" };

const when = (iso: string) => {
  const d = new Date(iso);
  const today = new Date();
  const tomorrow = new Date(Date.now() + 86400000);
  const time = d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  if (d.toDateString() === today.toDateString()) return `today around ${time}`;
  if (d.toDateString() === tomorrow.toDateString()) return `tomorrow around ${time}`;
  return d.toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" });
};

function photoIcon(d: MapDriver) {
  const c = stateColor[d.state];
  return L.divIcon({
    className: "",
    iconSize: [40, 40],
    iconAnchor: [20, 20],
    html: `<img src="${d.photo}" alt="" style="width:40px;height:40px;border-radius:9999px;border:3px solid ${c};background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.35)"/>`,
  });
}

/** Map of drivers who are driving now or planning trips, and when they could reach a town. */
export default function RoutesMap() {
  const initialTown = new URLSearchParams(window.location.search).get("town") || "";
  const [town, setTown] = useState(initialTown);
  const [profile, setProfile] = useState<string | null>(null);
  const { data: towns = [] } = useQuery<Array<{ name: string; lat: number; lng: number }>>({ queryKey: ["/api/towns"] });
  const { data, isLoading } = useQuery<{ town: (LatLng & { name: string }) | null; drivers: MapDriver[] }>({
    queryKey: [`/api/routes-map${town ? `?town=${encodeURIComponent(town)}` : ""}`],
    refetchInterval: 60000,
  });

  const drivers = data?.drivers ?? [];
  const reaching = town ? drivers.filter((d) => d.eta) : drivers;
  const others = town ? drivers.filter((d) => !d.eta) : [];

  const bounds = useMemo(() => {
    const pts = (town && data?.town ? reaching : drivers).flatMap((d) => [d.route.start, d.route.end, d.roughLocation]);
    if (data?.town) pts.push(data.town);
    if (pts.length === 0) return L.latLngBounds([35.0, -120.0], [42.0, -114.0]);
    return L.latLngBounds(pts.map((p) => [p.lat, p.lng] as [number, number])).pad(0.1);
  }, [data, town]);

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main id="main-content" className="container mx-auto px-4 py-6 max-w-5xl space-y-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold">Drivers on the road</h1>
          <p className="text-muted-foreground">
            See who's driving now or planning a trip, where they're headed, and when they could be in your town.
            Locations are approximate until a tote is accepted.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-end gap-2">
          <div className="flex-1 space-y-1">
            <Label htmlFor="town-select">Your town</Label>
            <select
              id="town-select"
              value={town}
              onChange={(e) => {
                setTown(e.target.value);
                const url = new URL(window.location.href);
                if (e.target.value) url.searchParams.set("town", e.target.value);
                else url.searchParams.delete("town");
                window.history.replaceState(null, "", url.toString());
              }}
              className="w-full h-10 rounded-md border bg-background px-3 text-base"
              data-testid="select-town"
            >
              <option value="">All of Nevada</option>
              {towns.map((t) => (
                <option key={t.name} value={t.name}>{t.name}</option>
              ))}
            </select>
          </div>
          {town && (
            <Button variant="outline" onClick={() => setTown("")}>Show all drivers</Button>
          )}
        </div>

        <p className="text-xs text-muted-foreground flex flex-wrap gap-x-4 gap-y-1" aria-hidden="true">
          {(["driving", "online", "planned"] as const).map((s) => (
            <span key={s} className="inline-flex items-center gap-1">
              <span className="inline-block h-3 w-3 rounded-full" style={{ background: stateColor[s] }} />
              {stateText[s]}
            </span>
          ))}
        </p>

        <div
          className="h-[55vh] min-h-[320px] w-full rounded-md overflow-hidden border"
          role="img"
          aria-label={`Map of ${drivers.length} drivers and their routes${data?.town ? ` near ${data.town.name}` : ""}. The same drivers are listed below.`}
        >
          <MapContainer key={`${town}-${drivers.length}`} bounds={bounds} style={{ height: "100%", width: "100%" }} scrollWheelZoom={false}>
            <TileLayer
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            />
            {data?.town && (
              <Circle center={[data.town.lat, data.town.lng]} radius={8000} pathOptions={{ color: "#ea580c", fillOpacity: 0.15 }}>
                <Tooltip permanent direction="top">{data.town.name}</Tooltip>
              </Circle>
            )}
            {(town ? reaching : drivers).map((d) => (
              <span key={d.driverProfileId}>
                <Polyline
                  positions={[[d.route.start.lat, d.route.start.lng], [d.route.end.lat, d.route.end.lng]]}
                  pathOptions={{ color: stateColor[d.state], weight: 3, opacity: 0.7, dashArray: d.state === "planned" ? "6 6" : undefined }}
                />
                <Marker
                  position={[d.roughLocation.lat, d.roughLocation.lng]}
                  icon={photoIcon(d)}
                  eventHandlers={{ click: () => setProfile(d.driverProfileId) }}
                  title={`${d.name}: ${d.route.from} to ${d.route.to}`}
                >
                  <Tooltip>
                    {d.name}: {d.route.from} to {d.route.to}
                    {d.eta ? `, in ${data?.town?.name} ${when(d.eta)}` : ""}
                  </Tooltip>
                </Marker>
              </span>
            ))}
          </MapContainer>
        </div>

        <section aria-labelledby="driver-list-heading" className="space-y-3">
          <h2 id="driver-list-heading" className="text-xl font-semibold">
            {isLoading
              ? "Loading drivers…"
              : town
                ? `${reaching.length} driver${reaching.length === 1 ? "" : "s"} could come through ${town}`
                : `${drivers.length} drivers with upcoming trips`}
          </h2>
          {reaching.map((d) => (
            <DriverRow key={d.driverProfileId} d={d} townName={data?.town?.name} onOpen={() => setProfile(d.driverProfileId)} />
          ))}
          {town && others.length > 0 && (
            <details className="rounded-md border p-3">
              <summary className="cursor-pointer font-medium">Other drivers ({others.length}) not passing through {town}</summary>
              <div className="space-y-3 mt-3">
                {others.map((d) => (
                  <DriverRow key={d.driverProfileId} d={d} onOpen={() => setProfile(d.driverProfileId)} />
                ))}
              </div>
            </details>
          )}
        </section>
      </main>
      <ProfileDialog kind="driver" id={profile} open={Boolean(profile)} onOpenChange={(o) => !o && setProfile(null)} />
    </div>
  );
}

function DriverRow({ d, townName, onOpen }: { d: MapDriver; townName?: string; onOpen: () => void }) {
  const Icon = d.vehicleType === "pickup" || d.vehicleType === "truck_trailer" ? Truck : Car;
  return (
    <Card data-testid={`card-route-driver-${d.driverProfileId}`}>
      <CardContent className="p-4 flex gap-3 items-start">
        <button onClick={onOpen} className="flex-shrink-0 rounded-full focus-visible:outline focus-visible:outline-2" aria-label={`Open ${d.name}'s profile`}>
          <img src={d.photo} alt="" className="h-14 w-14 rounded-full border-[3px]" style={{ borderColor: stateColor[d.state] }} />
        </button>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={onOpen} className="font-semibold underline-offset-2 hover:underline">{d.name}</button>
            <Stars value={d.rating} size={12} />
            <Badge variant="outline" style={{ borderColor: stateColor[d.state], color: stateColor[d.state] }}>{stateText[d.state]}</Badge>
          </div>
          <p className="text-sm">
            {d.route.from} to {d.route.to}
            {d.route.regular ? " (regular route)" : ""}
          </p>
          <p className="text-sm text-muted-foreground inline-flex items-center gap-1">
            <Icon className="h-4 w-4" aria-hidden="true" /> {d.vehicle || "Vehicle"}
            {d.totesCompleted ? ` · ${d.totesCompleted} tote${d.totesCompleted === 1 ? "" : "s"} delivered` : ""}
          </p>
          {d.eta && townName ? (
            <p className="text-sm font-medium inline-flex items-center gap-1 text-green-700 dark:text-green-400">
              <Clock className="h-4 w-4" aria-hidden="true" />
              Could be in {townName} {when(d.eta)}
              {d.detourMiles ? ` (${d.detourMiles} mi out of their way)` : " (on their route)"}
            </p>
          ) : d.nextDeparture ? (
            <p className="text-sm text-muted-foreground inline-flex items-center gap-1">
              <Clock className="h-4 w-4" aria-hidden="true" /> Leaves {when(d.nextDeparture)}
            </p>
          ) : d.passed ? (
            <p className="text-sm text-muted-foreground">Already past this town on today's trip.</p>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
