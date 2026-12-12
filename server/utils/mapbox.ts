/**
 * Mapbox API utilities for distance and time calculations
 * Uses Mapbox Directions API for accurate road routing
 */

import { validateAndNormalizeCoordinates } from "./coordinates";

const MAPBOX_API_BASE = 'https://api.mapbox.com/directions/v5/mapbox';

interface MapboxDirectionsResponse {
  routes: Array<{
    distance: number; // meters
    duration: number; // seconds
    geometry: {
      coordinates: number[][];
    };
  }>;
  code: string;
}

interface RouteInfo {
  distanceMiles: number;
  durationMinutes: number;
  durationSeconds: number;
  polyline?: number[][]; // Coordinates for route visualization
}

/**
 * Calculate road distance and time between two coordinates using Mapbox
 * @param startLat Starting latitude
 * @param startLng Starting longitude
 * @param endLat Ending latitude
 * @param endLng Ending longitude
 * @param profile Routing profile: 'driving', 'driving-traffic', 'walking', 'cycling'
 * @param overview Geometry overview level: 'full' (detailed), 'simplified' (general path)
 * @returns Route information with distance in miles and duration in minutes
 */
// Road shapes between the same towns rarely change: keep recent answers so maps load fast
// and the free router isn't asked the same question over and over.
const routeCache = new Map<string, { at: number; value: Promise<RouteInfo | null> }>();
const ROUTE_CACHE_MS = 12 * 3600 * 1000;

export function calculateRoute(
  startLat: number,
  startLng: number,
  endLat: number,
  endLng: number,
  profile: 'driving' | 'driving-traffic' | 'walking' | 'cycling' = 'driving',
  overview: 'full' | 'simplified' = 'full'
): Promise<RouteInfo | null> {
  const key = [startLat, startLng, endLat, endLng].map((n) => n.toFixed(4)).join(',') + `|${profile}|${overview}`;
  const hit = routeCache.get(key);
  if (hit && Date.now() - hit.at < ROUTE_CACHE_MS) return hit.value;
  const value = fetchRoute(startLat, startLng, endLat, endLng, profile, overview);
  routeCache.set(key, { at: Date.now(), value });
  // Don't remember failures, so a later try can succeed.
  value.then((v) => { if (!v) routeCache.delete(key); });
  if (routeCache.size > 1000) routeCache.delete(routeCache.keys().next().value as string);
  return value;
}

async function fetchRoute(
  startLat: number,
  startLng: number,
  endLat: number,
  endLng: number,
  profile: 'driving' | 'driving-traffic' | 'walking' | 'cycling' = 'driving',
  overview: 'full' | 'simplified' = 'full'
): Promise<RouteInfo | null> {
  const accessToken = process.env.MAPBOX_ACCESS_TOKEN;
  
  // Mapbox expects coordinates as lng,lat (not lat,lng!)
  const coordinates = `${startLng},${startLat};${endLng},${endLat}`;
  // Without a Mapbox token, fall back to the public OSRM router (same response shape: code/routes/geometry).
  const url = accessToken
    ? `${MAPBOX_API_BASE}/${profile}/${coordinates}?access_token=${accessToken}&geometries=geojson&overview=${overview}`
    : `${process.env.OSRM_URL || 'https://router.project-osrm.org'}/route/v1/driving/${coordinates}?geometries=geojson&overview=${overview}`;

  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
    
    if (!response.ok) {
      console.error(`Mapbox API error: ${response.status} ${response.statusText}`);
      return null;
    }

    const data: MapboxDirectionsResponse = await response.json();

    if (data.code !== 'Ok' || !data.routes || data.routes.length === 0) {
      console.error('No routes found from Mapbox');
      return null;
    }

    const route = data.routes[0];
    const distanceMeters = route.distance;
    const durationSeconds = route.duration;

    // Transform Mapbox [lng, lat] coordinates to Leaflet [lat, lng] format
    const leafletCoordinates = route.geometry.coordinates.map((coord: number[]) => [coord[1], coord[0]]);
    
    // Validate and normalize coordinates to ensure they're in valid ranges
    const validatedCoordinates = validateAndNormalizeCoordinates(leafletCoordinates);
    
    // If no valid coordinates, return null
    if (validatedCoordinates.length === 0) {
      console.error('No valid coordinates in Mapbox response');
      return null;
    }

    return {
      distanceMiles: metersToMiles(distanceMeters),
      durationMinutes: Math.ceil(durationSeconds / 60),
      durationSeconds: Math.round(durationSeconds),
      polyline: validatedCoordinates, // Validated [lat, lng] pairs for Leaflet
    };
  } catch (error) {
    console.error('Error calculating route:', error);
    return null;
  }
}

/**
 * Calculate distance from driver's current location to pickup, then pickup to dropoff
 * @returns Object with distances for each leg
 */
export async function calculateDeliveryDistances(
  driverLat: number,
  driverLng: number,
  pickupLat: number,
  pickupLng: number,
  dropoffLat: number,
  dropoffLng: number
): Promise<{
  driverToPickup: RouteInfo | null;
  pickupToDropoff: RouteInfo | null;
  totalDistance: number;
  totalDuration: number;
} | null> {
  const [legOne, legTwo] = await Promise.all([
    calculateRoute(driverLat, driverLng, pickupLat, pickupLng),
    calculateRoute(pickupLat, pickupLng, dropoffLat, dropoffLng)
  ]);

  if (!legOne || !legTwo) {
    return null;
  }

  return {
    driverToPickup: legOne,
    pickupToDropoff: legTwo,
    totalDistance: legOne.distanceMiles + legTwo.distanceMiles,
    totalDuration: legOne.durationMinutes + legTwo.durationMinutes,
  };
}

/**
 * Calculate straight-line distance (Haversine formula) as fallback
 * Used when Mapbox API is unavailable or for quick estimates
 */
export function calculateStraightLineDistance(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 3959; // Earth's radius in miles
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
    Math.cos(toRadians(lat2)) *
    Math.sin(dLng / 2) *
    Math.sin(dLng / 2);
  
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distance = R * c;
  
  return Math.round(distance * 10) / 10; // Round to 1 decimal
}

/**
 * Helper: Convert meters to miles
 */
function metersToMiles(meters: number): number {
  return Math.round((meters * 0.000621371) * 10) / 10; // Round to 1 decimal
}

/**
 * Helper: Convert degrees to radians
 */
function toRadians(degrees: number): number {
  return degrees * (Math.PI / 180);
}

/**
 * Estimate time based on distance (fallback when Mapbox unavailable)
 * Assumes average speed of 50 mph on highways
 */
export function estimateDuration(distanceMiles: number): number {
  const avgSpeed = 50; // mph
  const hours = distanceMiles / avgSpeed;
  return Math.ceil(hours * 60); // Convert to minutes
}

