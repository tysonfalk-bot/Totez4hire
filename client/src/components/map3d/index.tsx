import { Component, lazy, Suspense, useMemo, type ReactNode } from "react";
import { useQueries } from "@tanstack/react-query";
import type { Earth3DMapProps, GeoPoint, SceneRoute } from "./types";

export type { Earth3DMapProps, GeoPoint, SceneRoute, SceneMarker } from "./types";

// The 3D map library is big, so it only downloads on pages that show a map.
const Earth3DMap = lazy(() => import("./Earth3DMap"));

let webgl: boolean | null = null;
export function supports3D() {
  if (webgl !== null) return webgl;
  try {
    const c = document.createElement("canvas");
    webgl = Boolean(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    webgl = false;
  }
  return webgl;
}

class Fallback extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(e: unknown) {
    console.warn("3D map failed, showing the flat map instead", e);
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

const legKey = (a: GeoPoint, b: GeoPoint) => [a.lat, a.lng, b.lat, b.lng].map((n) => n.toFixed(3)).join(",");

/** Fetch road shapes for every leg of every route (cached, and shared between maps). */
function useRoadPaths(routes: SceneRoute[]): SceneRoute[] {
  const legs = useMemo(() => {
    const seen = new Map<string, [GeoPoint, GeoPoint]>();
    for (const r of routes) {
      if (r.path) continue;
      for (let i = 0; i < r.waypoints.length - 1; i++) seen.set(legKey(r.waypoints[i], r.waypoints[i + 1]), [r.waypoints[i], r.waypoints[i + 1]]);
    }
    return Array.from(seen.entries());
  }, [routes]);

  const results = useQueries({
    queries: legs.map(([key, [a, b]]) => ({
      queryKey: ["road-shape", key],
      staleTime: Infinity,
      gcTime: 60 * 60 * 1000,
      retry: 0,
      queryFn: async (): Promise<GeoPoint[] | null> => {
        const q = new URLSearchParams({
          startLat: String(a.lat), startLng: String(a.lng), endLat: String(b.lat), endLng: String(b.lng), overview: "simplified",
        });
        const res = await fetch(`/api/mapbox/route?${q}`);
        if (!res.ok) return null;
        const body = await res.json();
        if (body.fallback || !Array.isArray(body.coordinates) || body.coordinates.length < 2) return null;
        return body.coordinates.map(([lat, lng]: [number, number]) => ({ lat, lng }));
      },
    })),
  });

  const shapes = results.map((r) => r.data);
  const stamp = shapes.map((s) => (s ? s.length : 0)).join("|");
  return useMemo(() => {
    const byKey = new Map(legs.map(([k], i) => [k, shapes[i]]));
    return routes.map((r) => {
      if (r.path) return r;
      let path: GeoPoint[] = [];
      for (let i = 0; i < r.waypoints.length - 1; i++) {
        const shape = byKey.get(legKey(r.waypoints[i], r.waypoints[i + 1]));
        if (!shape) return r; // keep the straight line until every leg has a road shape
        path = path.concat(i ? shape.slice(1) : shape);
      }
      return { ...r, path };
    });
  }, [routes, stamp]);
}

/**
 * The 3D map with road-shaped routes. Shows `fallback` (the flat map) on phones or browsers
 * that can't draw 3D, or if anything goes wrong.
 */
export function RouteMap3D({ fallback, ...props }: Earth3DMapProps & { fallback: ReactNode }) {
  const routes = useRoadPaths(props.routes);
  if (!supports3D()) return <>{fallback}</>;
  return (
    <Fallback fallback={fallback}>
      <Suspense
        fallback={
          <div className="w-full rounded-xl border bg-gradient-to-b from-sky-700 to-amber-700/80 text-white/90 text-sm flex items-center justify-center" style={{ height: props.height ?? 420 }}>
            Loading 3D map…
          </div>
        }
      >
        <Earth3DMap {...props} routes={routes} />
      </Suspense>
    </Fallback>
  );
}
