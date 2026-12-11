// Request ↔ driver matching.
// A driver's route (start → end) matches a request when picking up and dropping off the
// item adds only a modest detour. Regular routes are driven both ways, so both directions
// are tried. Distances are straight-line miles scaled by a road factor, which is close
// enough for ranking and estimates; the map shows the real road route when it can.
import { sql } from "drizzle-orm";
import { db } from "./db";
import { avatarUrl } from "./avatars";

const ROAD_FACTOR = 1.25;
const AVG_MPH = 55;
const GAS_COST_PER_MILE = 0.2; // about $4/gal at 20 mpg

type LatLng = { lat: number; lng: number };

export function miles(a: LatLng, b: LatLng) {
  const R = 3958.8;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h)) * ROAD_FACTOR;
}

const sizeFactor: Record<string, number> = { small: 1, medium: 1.2, large: 1.5, bulky: 1.8 };

/** Suggested price for a request, from the item's own trip length and size. */
export function suggestedPrice(tripMiles: number, size?: string | null) {
  const base = 8 + 0.15 * tripMiles;
  const price = base * (sizeFactor[size ?? "medium"] ?? 1.2);
  const mid = Math.max(10, Math.round(price / 5) * 5);
  return { low: Math.max(10, mid - 5), high: mid + 10, suggested: mid };
}

export type RouteFit = {
  detourMiles: number;
  detourMinutes: number;
  routeMiles: number;
  fit: "on_route" | "small_detour" | "detour";
  reversed: boolean;
};

/** How well a request fits a driver's route, or null if it's too far out of the way. */
export function routeFit(start: LatLng, end: LatLng, pickup: LatLng, dropoff: LatLng): RouteFit | null {
  const trip = miles(pickup, dropoff);
  const tryDir = (s: LatLng, e: LatLng, reversed: boolean) => {
    const routeMiles = miles(s, e);
    const withItem = miles(s, pickup) + trip + miles(dropoff, e);
    return { routeMiles, detour: Math.max(0, withItem - routeMiles), reversed };
  };
  const fwd = tryDir(start, end, false);
  const rev = tryDir(end, start, true);
  const best = rev.detour < fwd.detour ? rev : fwd;
  const limit = Math.max(25, best.routeMiles * 0.35);
  if (best.detour > limit) return null;
  const detourMiles = Math.round(best.detour);
  return {
    detourMiles,
    detourMinutes: Math.round((best.detour / AVG_MPH) * 60),
    routeMiles: Math.round(best.routeMiles),
    fit: detourMiles <= 10 ? "on_route" : detourMiles <= 30 ? "small_detour" : "detour",
    reversed: best.reversed,
  };
}

/** What the driver could make: the offer, minus gas for the extra miles. */
export function earnings(offer: number | null | undefined, suggested: number, detourMiles: number) {
  const pay = offer && offer > 0 ? offer : suggested;
  const gas = Math.round(detourMiles * GAS_COST_PER_MILE * 100) / 100;
  const net = Math.round((pay - gas) * 100) / 100;
  return {
    pay,
    gasCost: gas,
    net,
    perExtraMile: detourMiles > 0 ? Math.round((pay / detourMiles) * 100) / 100 : null,
    isSuggested: !(offer && offer > 0),
  };
}

const rowsOf = (r: any): any[] => r.rows ?? r;

async function activeRoutes() {
  const r = await db.execute(sql`
    SELECT r.id AS route_id, r.driver_id, r.start_location, r.start_lat, r.start_lng,
           r.end_location, r.end_lat, r.end_lng, r.departure_at,
           p.user_id, p.totes_completed, p.profile_photo_url, u.first_name, u.last_name,
           (SELECT round(avg(stars)::numeric, 1)::float FROM ratings WHERE ratee_id = p.user_id) AS rating,
           (SELECT vehicle_type FROM driver_vehicles v WHERE v.driver_profile_id = p.id LIMIT 1) AS vehicle_type,
           (SELECT concat(year, ' ', make, ' ', model) FROM driver_vehicles v WHERE v.driver_profile_id = p.id LIMIT 1) AS vehicle,
           pr.status AS presence_status, pr.last_heartbeat_at
    FROM driver_routes r
    JOIN driver_profiles p ON p.id = r.driver_id
    JOIN users u ON u.id = p.user_id
    LEFT JOIN driver_presence pr ON pr.driver_profile_id = p.id
    WHERE COALESCE(r.is_active, true) = true AND COALESCE(r.completed, false) = false
  `);
  return rowsOf(r);
}

function isOnline(row: any) {
  if (!row.presence_status || row.presence_status === "offline" || !row.last_heartbeat_at) return false;
  return new Date(row.last_heartbeat_at).getTime() > Date.now() - 5 * 60 * 1000;
}

const OPEN = sql`(t.status IN ('open', 'posted') OR (t.status IS NULL AND t.driver_id IS NULL))`;

async function openTotes(extra = sql``) {
  const r = await db.execute(sql`
    SELECT t.id, t.requester_id, t.item_description, t.item_size, t.urgency, t.payment_amount,
           t.pickup_city, t.pickup_lat, t.pickup_lng, t.dropoff_city, t.dropoff_lat, t.dropoff_lng,
           t.pickup_time_range, t.created_at,
           ru.first_name AS requester_first, ru.last_name AS requester_last, ru.profile_image_url AS requester_photo,
           (SELECT avg(stars)::float FROM ratings WHERE ratee_id = t.requester_id) AS requester_rating,
           (SELECT count(*)::int FROM ratings WHERE ratee_id = t.requester_id) AS requester_reviews
    FROM totes t
    LEFT JOIN users ru ON ru.id = t.requester_id
    WHERE ${OPEN} AND t.pickup_lat IS NOT NULL AND t.dropoff_lat IS NOT NULL ${extra}
    ORDER BY t.created_at DESC
  `);
  return rowsOf(r);
}

function toteSummary(t: any, exactDropoff: boolean) {
  const pickup = { lat: Number(t.pickup_lat), lng: Number(t.pickup_lng) };
  const dropoff = { lat: Number(t.dropoff_lat), lng: Number(t.dropoff_lng) };
  const tripMiles = Math.round(miles(pickup, dropoff));
  const round = (n: number) => Math.round(n * 20) / 20; // about 3 miles, until accepted
  return {
    id: t.id,
    itemDescription: t.item_description,
    itemSize: t.item_size,
    urgency: t.urgency,
    paymentAmount: t.payment_amount,
    pickupCity: t.pickup_city,
    dropoffCity: t.dropoff_city,
    pickupTimeRange: t.pickup_time_range,
    pickup,
    dropoff: exactDropoff ? dropoff : { lat: round(dropoff.lat), lng: round(dropoff.lng) },
    tripMiles,
    price: suggestedPrice(tripMiles, t.item_size),
    dropoffApproximate: !exactDropoff,
    requester: t.requester_id
      ? {
          id: t.requester_id,
          name: [t.requester_first || "Member", t.requester_last ? `${t.requester_last[0]}.` : ""].filter(Boolean).join(" "),
          photo: photoOrAvatar(t.requester_photo, t.requester_id),
          rating: t.requester_rating ? Math.round(t.requester_rating * 10) / 10 : null,
          reviewCount: t.requester_reviews ?? 0,
        }
      : null,
  };
}

const photoOrAvatar = (url: string | null | undefined, seed: string) =>
  url && (url.startsWith("/objects/") || url.startsWith("/avatars/") || url.startsWith("https://")) ? url : avatarUrl(seed);

function driverSummary(row: any, fit: RouteFit) {
  return {
    driverProfileId: row.driver_id,
    firstName: row.first_name,
    name: [row.first_name || "Driver", row.last_name ? `${row.last_name[0]}.` : ""].filter(Boolean).join(" "),
    photo: photoOrAvatar(row.profile_photo_url, row.driver_id),
    rating: row.rating,
    totesCompleted: row.totes_completed,
    vehicle: row.vehicle,
    vehicleType: row.vehicle_type,
    online: isOnline(row),
    route: {
      id: row.route_id,
      from: fit.reversed ? row.end_location : row.start_location,
      to: fit.reversed ? row.start_location : row.end_location,
      start: fit.reversed
        ? { lat: Number(row.end_lat), lng: Number(row.end_lng) }
        : { lat: Number(row.start_lat), lng: Number(row.start_lng) },
      end: fit.reversed
        ? { lat: Number(row.start_lat), lng: Number(row.start_lng) }
        : { lat: Number(row.end_lat), lng: Number(row.end_lng) },
      departureAt: row.departure_at,
    },
  };
}

/** Drivers whose routes fit one request, best first. */
export async function matchDriversForTote(toteId: string) {
  const r = await db.execute(sql`
    SELECT t.*, t.item_description, t.item_size FROM totes t WHERE t.id = ${toteId}
  `);
  const t = rowsOf(r)[0];
  if (!t || t.pickup_lat == null || t.dropoff_lat == null) return null;
  const tote = toteSummary(t, true);
  const ownProfile = rowsOf(
    await db.execute(sql`SELECT id FROM driver_profiles WHERE user_id = ${t.requester_id ?? ""}`),
  )[0]?.id;

  const best = new Map<string, any>();
  for (const row of await activeRoutes()) {
    if (row.driver_id === ownProfile) continue;
    const fit = routeFit(
      { lat: Number(row.start_lat), lng: Number(row.start_lng) },
      { lat: Number(row.end_lat), lng: Number(row.end_lng) },
      tote.pickup,
      tote.dropoff,
    );
    if (!fit) continue;
    const prev = best.get(row.driver_id);
    if (prev && prev.detourMiles <= fit.detourMiles) continue;
    best.set(row.driver_id, {
      ...driverSummary(row, fit),
      ...fit,
      earnings: earnings(t.payment_amount, tote.price.suggested, fit.detourMiles),
    });
  }
  const drivers = Array.from(best.values()).sort(
    (a, b) => a.detourMiles - b.detourMiles || Number(b.online) - Number(a.online),
  );
  return { tote, drivers };
}

/** Open requests that fit a driver's routes, best first. */
export async function matchRequestsForDriver(driverProfileId: string) {
  const routes = (await activeRoutes()).filter((r) => r.driver_id === driverProfileId);
  if (routes.length === 0) return { routes: [], matches: [] };
  const userId = routes[0].user_id;
  const totes = await openTotes(sql`AND (t.requester_id IS NULL OR t.requester_id <> ${userId})`);

  const matches: any[] = [];
  for (const t of totes) {
    const tote = toteSummary(t, false);
    let bestFit: { fit: RouteFit; row: any } | null = null;
    for (const row of routes) {
      const fit = routeFit(
        { lat: Number(row.start_lat), lng: Number(row.start_lng) },
        { lat: Number(row.end_lat), lng: Number(row.end_lng) },
        tote.pickup,
        tote.dropoff,
      );
      if (fit && (!bestFit || fit.detourMiles < bestFit.fit.detourMiles)) bestFit = { fit, row };
    }
    if (!bestFit) continue;
    matches.push({
      ...tote,
      ...bestFit.fit,
      route: driverSummary(bestFit.row, bestFit.fit).route,
      earnings: earnings(t.payment_amount, tote.price.suggested, bestFit.fit.detourMiles),
    });
  }
  matches.sort((a, b) => a.detourMiles - b.detourMiles || b.earnings.pay - a.earnings.pay);
  return {
    routes: routes.map((r) => ({ id: r.route_id, from: r.start_location, to: r.end_location })),
    matches,
  };
}

/** Admin overview: every open request with its best matching drivers. */
export async function allMatches() {
  const totes = await openTotes();
  const out = [];
  for (const t of totes) {
    const m = await matchDriversForTote(t.id);
    if (m) out.push({ tote: m.tote, drivers: m.drivers.slice(0, 3), driverCount: m.drivers.length });
  }
  return out;
}
