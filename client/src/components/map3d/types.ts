/**
 * The map pages describe what to show with these plain types. Nothing here depends on the
 * map library, so a Google Maps version of the 3D map can take the same props.
 */
export type GeoPoint = { lat: number; lng: number };

export type SceneRoute = {
  id: string;
  color: string;
  /** Towns or stops the route goes through, in order. Road shapes are fetched between them. */
  waypoints: GeoPoint[];
  /** Road shape, if already known ([lat, lng] points). */
  path?: GeoPoint[];
  dashed?: boolean;
  width?: number;
  /** Moving lights along the line that show which way it goes. */
  flow?: boolean;
  /** Fade this line back so others stand out. */
  muted?: boolean;
};

export type SceneMarker = {
  id: string;
  at: GeoPoint;
  /**
   * driver: photo with a car or truck badge. pickup / dropoff: pins. area: a shaded circle
   * for a spot that is only known to the town level. town: a name label. me: you are here.
   */
  kind: "driver" | "pickup" | "dropoff" | "area" | "town" | "me";
  label: string;
  color?: string;
  photo?: string;
  vehicle?: "car" | "truck";
  /** Pulse to show this driver is moving right now. */
  live?: boolean;
  radiusKm?: number;
  onClick?: () => void;
};

export type Earth3DMapProps = {
  routes: SceneRoute[];
  markers: SceneMarker[];
  /** Where the fly-in starts: the person's town or location. */
  focus?: GeoPoint | null;
  /** Route to fly to and highlight. */
  selectedRouteId?: string | null;
  /** Changing this re-runs the fly-in (for example when the chosen town changes). */
  flyKey?: string;
  height?: number | string;
  label: string;
  /** Skip the fly-in and just show everything (small maps inside cards). */
  compact?: boolean;
};
