/**
 * Coordinate validation and normalization utilities
 * Ensures all coordinates are in Leaflet [lat, lng] format
 */

/**
 * Validate that a coordinate pair is in valid lat/lng ranges
 */
export function isValidCoordinate(lat: number, lng: number): boolean {
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
}

/**
 * Detect if a coordinate pair might be swapped (lng, lat instead of lat, lng)
 * Returns true if the first value looks like longitude and second looks like latitude
 */
export function isProbablySwapped(first: number, second: number): boolean {
  // If first value is outside [-90, 90] but second is within it, likely swapped
  if (Math.abs(first) > 90 && Math.abs(second) <= 90) {
    return true;
  }
  
  // Both could be valid in either order - cannot definitively determine
  return false;
}

/**
 * Normalize a coordinate pair to [lat, lng] format
 * Swaps if detected as [lng, lat]
 */
export function normalizeToLatLng(first: number, second: number): [number, number] {
  if (isProbablySwapped(first, second)) {
    return [second, first];
  }
  return [first, second];
}

/**
 * Validate and normalize an array of coordinate pairs
 * Filters out invalid coordinates and normalizes the rest to [lat, lng]
 */
export function validateAndNormalizeCoordinates(
  coords: number[][]
): [number, number][] {
  return coords
    .map(coord => {
      if (coord.length !== 2) return null;
      const [first, second] = coord;
      const normalized = normalizeToLatLng(first, second);
      const [lat, lng] = normalized;
      
      // Validate after normalization
      if (!isValidCoordinate(lat, lng)) {
        return null;
      }
      
      return normalized;
    })
    .filter((coord): coord is [number, number] => coord !== null);
}

