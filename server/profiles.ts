// Public profiles (driver and customer) and the driver routes map.
// Like Airbnb or Turo, nobody sees exact locations before a tote is accepted:
// positions are rounded to a few miles and routes are shown town to town.
import { sql } from "drizzle-orm";
import { db } from "./db";
import { miles } from "./matching";
import { avatarUrl } from "./avatars";
import { listNevadaTowns, lookupNevadaTown } from "./nevadaTowns";

type LatLng = { lat: number; lng: number };
const rowsOf = (r: any): any[] => r.rows ?? r;
const AVG_MPH = 55;

/** Rounds a position to roughly 3 miles, with a small fixed offset per person. */
export function rough(p: LatLng, seed: string): LatLng {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const jLat = ((h % 100) / 100 - 0.5) * 0.04;
  const jLng = (((h >>> 8) % 100) / 100 - 0.5) * 0.05;
  const r = (n: number) => Math.round(n * 20) / 20; // 0.05° ≈ 3.5 miles
  return { lat: r(p.lat) + jLat, lng: r(p.lng) + jLng };
}

const displayName = (first?: string | null, last?: string | null) =>
  [first || "Member", last ? `${last[0]}.` : ""].filter(Boolean).join(" ");

const photoOf = (url: string | null | undefined, seed: string) =>
  url && (url.startsWith("/objects/") || url.startsWith("/avatars/") || url.startsWith("https://")) ? url : avatarUrl(seed);

async function reviewsFor(userId: string, limit = 6) {
  const r = await db.execute(sql`
    SELECT ra.stars, ra.comment, ra.positive_attributes, ra.created_at,
           u.first_name AS reviewer_first, u.id AS reviewer_id, u.profile_image_url AS reviewer_photo
    FROM ratings ra JOIN users u ON u.id = ra.rater_id
    WHERE ra.ratee_id = ${userId}
    ORDER BY ra.created_at DESC LIMIT ${limit}
  `);
  const stats = rowsOf(
    await db.execute(sql`SELECT count(*)::int AS n, avg(stars)::float AS avg FROM ratings WHERE ratee_id = ${userId}`),
  )[0];
  return {
    count: stats?.n ?? 0,
    average: stats?.avg ? Math.round(stats.avg * 10) / 10 : null,
    reviews: rowsOf(r).map((x) => ({
      stars: x.stars,
      comment: x.comment,
      tags: x.positive_attributes ?? [],
      date: x.created_at,
      reviewer: x.reviewer_first || "Member",
      reviewerPhoto: photoOf(x.reviewer_photo, x.reviewer_id),
    })),
  };
}

export async function driverPublicProfile(profileId: string) {
  const p = rowsOf(
    await db.execute(sql`
      SELECT p.id, p.user_id, p.profile_photo_url, p.home_city, p.totes_completed, p.license_verified,
             p.motivations, p.rating, u.first_name, u.last_name, u.created_at,
             pr.status AS presence_status, pr.last_heartbeat_at
      FROM driver_profiles p JOIN users u ON u.id = p.user_id
      LEFT JOIN driver_presence pr ON pr.driver_profile_id = p.id
      WHERE p.id = ${profileId}
    `),
  )[0];
  if (!p) return null;
  const vehicles = rowsOf(
    await db.execute(sql`
      SELECT year, make, model, color, vehicle_type, has_pickup_bed, has_trailer
      FROM driver_vehicles WHERE driver_profile_id = ${profileId}
    `),
  );
  const routes = rowsOf(
    await db.execute(sql`
      SELECT start_location, end_location, departure_at, route_type
      FROM driver_routes WHERE driver_id = ${profileId} AND COALESCE(is_active, true) AND NOT COALESCE(completed, false)
      ORDER BY departure_at
    `),
  );
  const reviews = await reviewsFor(p.user_id);
  const online =
    p.presence_status && p.presence_status !== "offline" && p.last_heartbeat_at &&
    new Date(p.last_heartbeat_at).getTime() > Date.now() - 5 * 60 * 1000;
  return {
    kind: "driver" as const,
    id: p.id,
    name: displayName(p.first_name, p.last_name),
    photo: photoOf(p.profile_photo_url, p.id),
    homeArea: p.home_city ? `Near ${p.home_city}` : null,
    memberSince: p.created_at,
    verified: Boolean(p.license_verified),
    totesCompleted: p.totes_completed ?? 0,
    online: Boolean(online),
    status: online ? p.presence_status : "offline",
    rating: reviews.average,
    reviewCount: reviews.count,
    reviews: reviews.reviews,
    vehicles: vehicles.map((v) => ({
      label: [v.year, v.make, v.model].filter(Boolean).join(" "),
      color: v.color,
      type: v.vehicle_type,
      extras: [v.has_pickup_bed ? "pickup bed" : null, v.has_trailer ? "trailer" : null].filter(Boolean),
    })),
    routes: routes.map((r) => ({
      from: r.start_location,
      to: r.end_location,
      departureAt: r.departure_at,
      regular: r.route_type === "regular",
    })),
  };
}

export async function customerPublicProfile(userId: string) {
  const u = rowsOf(
    await db.execute(sql`
      SELECT u.id, u.first_name, u.last_name, u.profile_image_url, u.created_at, u.email_verified,
             (SELECT count(*)::int FROM totes t WHERE t.requester_id = u.id) AS requested,
             (SELECT count(*)::int FROM totes t WHERE t.requester_id = u.id AND t.status = 'confirmed') AS completed,
             (SELECT pickup_city FROM totes t WHERE t.requester_id = u.id ORDER BY created_at DESC LIMIT 1) AS area
      FROM users u WHERE u.id = ${userId}
    `),
  )[0];
  if (!u) return null;
  const reviews = await reviewsFor(u.id);
  return {
    kind: "customer" as const,
    id: u.id,
    name: displayName(u.first_name, u.last_name),
    photo: photoOf(u.profile_image_url, u.id),
    homeArea: u.area ? `Near ${u.area}` : null,
    memberSince: u.created_at,
    verified: Boolean(u.email_verified),
    totesRequested: u.requested ?? 0,
    totesCompleted: u.completed ?? 0,
    rating: reviews.average,
    reviewCount: reviews.count,
    reviews: reviews.reviews,
  };
}

/**
 * Drivers who are driving now or plan to, with their rough position and route.
 * With a town, also when each one could be there and how far out of their way it is.
 */
export async function routesMap(townName?: string) {
  const townPoint = townName ? lookupNevadaTown(townName) : null;
  const town = townPoint ? { name: townName!, ...townPoint } : null;
  const rows = rowsOf(
    await db.execute(sql`
      SELECT r.id AS route_id, r.driver_id, r.start_location, r.start_lat, r.start_lng,
             r.end_location, r.end_lat, r.end_lng, r.departure_at, r.route_type,
             p.profile_photo_url, p.totes_completed, u.first_name, u.last_name,
             (SELECT round(avg(stars)::numeric, 1)::float FROM ratings WHERE ratee_id = p.user_id) AS rating,
             (SELECT vehicle_type FROM driver_vehicles v WHERE v.driver_profile_id = p.id LIMIT 1) AS vehicle_type,
             (SELECT concat(year, ' ', make, ' ', model) FROM driver_vehicles v WHERE v.driver_profile_id = p.id LIMIT 1) AS vehicle,
             pr.status AS presence_status, pr.last_heartbeat_at,
             s.latitude AS snap_lat, s.longitude AS snap_lng, s.updated_at AS snap_at
      FROM driver_routes r
      JOIN driver_profiles p ON p.id = r.driver_id
      JOIN users u ON u.id = p.user_id
      LEFT JOIN driver_presence pr ON pr.driver_profile_id = p.id
      LEFT JOIN driver_location_snapshots s ON s.driver_profile_id = p.id
      WHERE COALESCE(r.is_active, true) AND NOT COALESCE(r.completed, false)
    `),
  );

  const now = Date.now();
  const seen = new Set<string>();
  const drivers: any[] = [];
  for (const r of rows) {
    if (seen.has(r.driver_id)) continue; // one route per driver on the map
    seen.add(r.driver_id);
    const start = { lat: Number(r.start_lat), lng: Number(r.start_lng) };
    const end = { lat: Number(r.end_lat), lng: Number(r.end_lng) };
    const routeMiles = miles(start, end);
    const online =
      r.presence_status && r.presence_status !== "offline" && r.last_heartbeat_at &&
      new Date(r.last_heartbeat_at).getTime() > now - 5 * 60 * 1000;

    // Next departure: regular routes repeat daily, so roll a past time forward.
    let dep = new Date(r.departure_at).getTime();
    const driving = online && r.presence_status === "actively_driving" && dep <= now;
    let progress = 0; // miles driven so far
    if (driving) {
      progress = Math.min(routeMiles, ((now - dep) / 3600000) * AVG_MPH);
      if (progress >= routeMiles) progress = routeMiles * 0.9;
    } else if (dep < now) {
      while (dep < now) dep += 24 * 3600000;
    }
    const f = routeMiles > 0 ? progress / routeMiles : 0;
    let pos = { lat: start.lat + (end.lat - start.lat) * f, lng: start.lng + (end.lng - start.lng) * f };
    if (r.snap_lat != null && r.snap_at && new Date(r.snap_at).getTime() > now - 10 * 60 * 1000 && !String(r.driver_id).startsWith("sim-")) {
      pos = { lat: Number(r.snap_lat), lng: Number(r.snap_lng) };
    }

    let eta: string | null = null;
    let detourMiles: number | null = null;
    let passed = false;
    if (town) {
      const toTown = miles(start, town);
      const detour = toTown + miles(town, end) - routeMiles;
      if (detour <= Math.max(20, routeMiles * 0.25)) {
        detourMiles = Math.max(0, Math.round(detour));
        if (driving) {
          if (progress > toTown + 2) passed = true;
          else eta = new Date(now + (Math.max(0, toTown - progress) / AVG_MPH) * 3600000).toISOString();
        } else {
          eta = new Date(dep + (toTown / AVG_MPH) * 3600000).toISOString();
        }
      }
    }

    drivers.push({
      driverProfileId: r.driver_id,
      name: displayName(r.first_name, r.last_name),
      photo: photoOf(r.profile_photo_url, r.driver_id),
      rating: r.rating,
      totesCompleted: r.totes_completed,
      vehicle: r.vehicle,
      vehicleType: r.vehicle_type,
      state: driving ? "driving" : online ? "online" : "planned",
      roughLocation: rough(pos, r.driver_id),
      route: {
        from: r.start_location,
        to: r.end_location,
        start: rough(start, r.start_location),
        end: rough(end, r.end_location),
        regular: r.route_type === "regular",
      },
      nextDeparture: driving ? null : new Date(dep).toISOString(),
      eta,
      passed,
      detourMiles,
    });
  }

  const order = { driving: 0, online: 1, planned: 2 } as Record<string, number>;
  drivers.sort((a, b) =>
    town
      ? Number(b.eta != null) - Number(a.eta != null) ||
        (a.eta && b.eta ? a.eta.localeCompare(b.eta) : 0)
      : order[a.state] - order[b.state],
  );
  return { town, drivers };
}

export { listNevadaTowns };
