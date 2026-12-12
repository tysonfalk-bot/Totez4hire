import { MapContainer, TileLayer, Polyline, CircleMarker, Circle, Tooltip } from "react-leaflet";
import type { LatLngBoundsExpression, LatLngExpression } from "leaflet";
import "leaflet/dist/leaflet.css";
import { useMemo } from "react";
import { RouteMap3D, type SceneMarker, type SceneRoute } from "@/components/map3d";

type LatLng = { lat: number; lng: number };

export type MatchRoute = { from: string; to: string; start: LatLng; end: LatLng };

type MatchMapProps = {
  pickup: LatLng;
  dropoff: LatLng;
  pickupLabel?: string;
  dropoffLabel?: string;
  routes?: MatchRoute[];
  height?: number;
  label: string;
  dropoffApproximate?: boolean;
};

/**
 * Shows a driver's usual route (dashed gray), the route with this tote's stops (blue),
 * and the item's own leg from pickup to drop-off (green), on the 3D map.
 * Falls back to the flat map where 3D can't be drawn.
 */
export function MatchMap(props: MatchMapProps) {
  const { pickup, dropoff, pickupLabel, dropoffLabel, routes = [], height = 220, label, dropoffApproximate = false } = props;
  const scene = useMemo(() => {
    const lines: SceneRoute[] = [];
    routes.forEach((r, i) => {
      lines.push({ id: `usual-${i}`, color: "#94a3b8", waypoints: [r.start, r.end], dashed: true, width: 3 });
      lines.push({ id: `trip-${i}`, color: "#3b82f6", waypoints: [r.start, pickup, dropoff, r.end], width: 4, flow: true });
    });
    lines.push({ id: "item", color: "#22c55e", waypoints: [pickup, dropoff], width: 6, flow: true });
    const markers: SceneMarker[] = [];
    const towns = new Map<string, LatLng>();
    routes.forEach((r) => {
      towns.set(r.from, r.start);
      towns.set(r.to, r.end);
    });
    towns.forEach((at, name) => markers.push({ id: `town-${name}`, kind: "town", at, label: name.replace(/, NV$/, "") }));
    markers.push({ id: "pickup", kind: "pickup", at: pickup, color: "#16a34a", label: `Pickup${pickupLabel ? `: ${pickupLabel}` : ""}` });
    if (dropoffApproximate) {
      markers.push({ id: "dropoff-area", kind: "area", at: dropoff, color: "#ef4444", radiusKm: 5, label: "Drop-off area" });
      markers.push({ id: "dropoff-town", kind: "town", at: dropoff, label: `Drop-off near ${(dropoffLabel || "").replace(/, NV$/, "")}`.trim() });
    } else {
      markers.push({ id: "dropoff", kind: "dropoff", at: dropoff, color: "#dc2626", label: `Drop-off${dropoffLabel ? `: ${dropoffLabel}` : ""}` });
    }
    return { lines, markers };
  }, [pickup.lat, pickup.lng, dropoff.lat, dropoff.lng, JSON.stringify(routes), dropoffApproximate, pickupLabel, dropoffLabel]);

  return (
    <RouteMap3D
      compact
      routes={scene.lines}
      markers={scene.markers}
      height={Math.max(height, 260)}
      label={label}
      fallback={<FlatMatchMap {...props} />}
    />
  );
}

function FlatMatchMap({
  pickup,
  dropoff,
  pickupLabel,
  dropoffLabel,
  routes = [],
  height = 220,
  label,
  dropoffApproximate = false,
}: MatchMapProps) {
  const pts: LatLng[] = [pickup, dropoff, ...routes.flatMap((r) => [r.start, r.end])];
  const lats = pts.map((p) => p.lat);
  const lngs = pts.map((p) => p.lng);
  const pad = 0.15;
  const bounds: LatLngBoundsExpression = [
    [Math.min(...lats) - pad, Math.min(...lngs) - pad],
    [Math.max(...lats) + pad, Math.max(...lngs) + pad],
  ];
  const ll = (p: LatLng): LatLngExpression => [p.lat, p.lng];

  return (
    <div
      className="w-full rounded-md overflow-hidden border"
      style={{ height }}
      role="img"
      aria-label={label}
    >
      <MapContainer bounds={bounds} style={{ height: "100%", width: "100%" }} scrollWheelZoom={false}>
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        />
        {routes.map((r, i) => (
          <span key={i}>
            <Polyline positions={[ll(r.start), ll(r.end)]} pathOptions={{ color: "#6b7280", weight: 3, dashArray: "6 6" }} />
            <Polyline
              positions={[ll(r.start), ll(pickup), ll(dropoff), ll(r.end)]}
              pathOptions={{ color: "#2563eb", weight: 3, opacity: 0.8 }}
            />
            <CircleMarker center={ll(r.start)} radius={5} pathOptions={{ color: "#1e3a8a", fillColor: "#ffffff", fillOpacity: 1 }}>
              <Tooltip>Driver starts: {r.from}</Tooltip>
            </CircleMarker>
            <CircleMarker center={ll(r.end)} radius={5} pathOptions={{ color: "#1e3a8a", fillColor: "#1e3a8a", fillOpacity: 1 }}>
              <Tooltip>Driver ends: {r.to}</Tooltip>
            </CircleMarker>
          </span>
        ))}
        <Polyline positions={[ll(pickup), ll(dropoff)]} pathOptions={{ color: "#15803d", weight: 5 }} />
        <CircleMarker center={ll(pickup)} radius={7} pathOptions={{ color: "#15803d", fillColor: "#22c55e", fillOpacity: 1 }}>
          <Tooltip>Pickup{pickupLabel ? `: ${pickupLabel}` : ""}</Tooltip>
        </CircleMarker>
        {dropoffApproximate ? (
          <Circle center={ll(dropoff)} radius={5000} pathOptions={{ color: "#b91c1c", fillColor: "#ef4444", fillOpacity: 0.25 }}>
            <Tooltip>Drop-off area{dropoffLabel ? `: near ${dropoffLabel}` : ""} (exact spot after accepting)</Tooltip>
          </Circle>
        ) : (
          <CircleMarker center={ll(dropoff)} radius={7} pathOptions={{ color: "#b91c1c", fillColor: "#ef4444", fillOpacity: 1 }}>
            <Tooltip>Drop-off{dropoffLabel ? `: ${dropoffLabel}` : ""}</Tooltip>
          </CircleMarker>
        )}
      </MapContainer>
    </div>
  );
}

export function MapLegend() {
  return (
    <p className="text-xs text-muted-foreground flex flex-wrap gap-x-4 gap-y-1">
      <span><span className="inline-block w-4 h-1 align-middle bg-green-500 mr-1" />Item: pickup (A) to drop-off (B)</span>
      <span><span className="inline-block w-4 h-1 align-middle bg-blue-500 mr-1" />Driver's trip with the stop</span>
      <span><span className="inline-block w-4 align-middle border-t-2 border-dashed border-slate-400 mr-1" />Driver's usual route</span>
    </p>
  );
}

export const fitLabel: Record<string, string> = {
  on_route: "On their route",
  small_detour: "Small detour",
  detour: "Detour",
};

export const money = (n: number | null | undefined) =>
  n == null ? "TBD" : `$${Number(n).toFixed(n % 1 === 0 ? 0 : 2)}`;
