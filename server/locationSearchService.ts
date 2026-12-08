import { lookupNevadaTown } from "./nevadaTowns";
import type { LocationSearchResult } from '@shared/schema';
import memoize from 'memoizee';

const NOMINATIM_BASE_URL = 'https://nominatim.openstreetmap.org';
const CACHE_TTL_MS = 1000 * 60 * 60; // 1 hour
const MAX_CACHE_SIZE = 500;

// Nevada bounding box for prioritized results
export const NEVADA_BOUNDING_BOX = {
  minLat: 35.0,
  maxLat: 42.0,
  minLng: -120.0,
  maxLng: -114.0,
};

interface NominatimResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
  type?: string;
  class?: string;
  address?: {
    city?: string;
    town?: string;
    village?: string;
    state?: string;
    country?: string;
  };
}

// Memoized search function with caching
const searchNominatimRaw = async (
  query: string,
  boundingBox?: { minLat: number; maxLat: number; minLng: number; maxLng: number },
  limit: number = 10
): Promise<NominatimResult[]> => {
  const params = new URLSearchParams({
    q: query,
    format: 'json',
    addressdetails: '1',
    limit: limit.toString(),
    countrycodes: 'us', // Limit to USA
  });

  // Add bounding box for Nevada-first results if provided
  if (boundingBox) {
    const { minLat, maxLat, minLng, maxLng } = boundingBox;
    params.append('viewbox', `${minLng},${maxLat},${maxLng},${minLat}`);
    params.append('bounded', '1'); // Strict bounding
  }

  const response = await fetch(`${NOMINATIM_BASE_URL}/search?${params.toString()}`, {
    headers: {
      'User-Agent': 'Totes4Hire/1.0 (beta)', // Required by Nominatim usage policy
    },
    signal: AbortSignal.timeout(6000),
  });

  if (!response.ok) {
    throw new Error(`Nominatim API error: ${response.statusText}`);
  }

  return await response.json();
};

// Apply memoization with TTL and max cache size
const searchNominatim = memoize(searchNominatimRaw, {
  maxAge: CACHE_TTL_MS,
  max: MAX_CACHE_SIZE,
  normalizer: (args: any) => {
    // Create cache key from arguments
    const [query, bbox, limit] = args;
    const bboxStr = bbox ? `${bbox.minLat},${bbox.maxLat},${bbox.minLng},${bbox.maxLng}` : 'no-bbox';
    return `${query}|${bboxStr}|${limit}`;
  },
});

// Transform Nominatim results to our schema
function transformNominatimResult(result: NominatimResult): LocationSearchResult {
  const city = result.address?.city || result.address?.town || result.address?.village;
  const state = result.address?.state;
  
  // Build formatted address
  let formattedAddress = result.display_name;
  if (city && state) {
    // Extract street address from display_name (first part before city)
    const parts = result.display_name.split(',');
    const streetPart = parts[0].trim();
    formattedAddress = `${streetPart}, ${city}, ${state}`;
  }

  return {
    placeId: result.place_id.toString(),
    displayName: result.display_name,
    formattedAddress,
    lat: parseFloat(result.lat),
    lng: parseFloat(result.lon),
    type: result.type,
    category: result.class,
    city,
    state,
    country: result.address?.country,
  };
}

// Public API
export async function searchLocations(
  query: string,
  options: {
    boundingBox?: { minLat: number; maxLat: number; minLng: number; maxLng: number } | null;
    limit?: number;
    nevadaFirst?: boolean; // If true, prioritize Nevada but allow fallback
  } = {}
): Promise<LocationSearchResult[]> {
  const { boundingBox, limit = 10, nevadaFirst = true } = options;

  try {
    // Strategy 1: Nevada-first (default) - try Nevada, fallback to nationwide
    if (nevadaFirst && boundingBox === undefined) {
      // Try Nevada-bounded search first
      const nevadaResults = await searchNominatim(query, NEVADA_BOUNDING_BOX, limit);
      
      // If we got good results, return them
      if (nevadaResults.length >= 3) {
        return nevadaResults.map(transformNominatimResult);
      }
      
      // Otherwise, fallback to nationwide search
      console.log(`Nevada search returned ${nevadaResults.length} results, falling back to nationwide`);
      const nationwideResults = await searchNominatim(query, undefined, limit);
      return nationwideResults.map(transformNominatimResult);
    }
    
    // Strategy 2: Custom bounding box provided
    if (boundingBox) {
      const results = await searchNominatim(query, boundingBox, limit);
      return results.map(transformNominatimResult);
    }
    
    // Strategy 3: No bounding box (nationwide search)
    const results = await searchNominatim(query, undefined, limit);
    return results.map(transformNominatimResult);
  } catch (error) {
    console.error('Location search error:', error);
    throw new Error('Failed to search locations');
  }
}

// Clear cache (useful for testing)
export function clearLocationSearchCache() {
  searchNominatim.clear();
}


/**
 * Best-effort geocoding for a typed address so people who can't use the map picker
 * (keyboard or screen-reader users, small screens) still get a pin. Returns null on failure.
 */
export async function geocodeAddress(address?: string | null, city?: string | null): Promise<{ lat: number; lng: number } | null> {
  const attempts = [
    [address, city].filter(Boolean).join(", "),
    city ? `${city}, Nevada` : "",
    city || "",
  ].filter((q) => q && q.trim().length > 2);
  for (const q of attempts) {
    try {
      const results = await searchLocations(q, { limit: 1 });
      if (results[0] && Number.isFinite(results[0].lat) && Number.isFinite(results[0].lng)) {
        return { lat: results[0].lat, lng: results[0].lng };
      }
    } catch {
      /* try the next, broader query */
    }
  }
  return lookupNevadaTown(city) || lookupNevadaTown(address);
}
