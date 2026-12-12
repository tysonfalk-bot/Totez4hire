import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import type { GeoJSONSource, LngLatLike, Map as MLMap } from "maplibre-gl";
// The map draws tiles in a background worker; point it at the bundled copy.
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import "maplibre-gl/dist/maplibre-gl.css";
import "./map3d.css";
import { buildStyle, TERRAIN_EXAGGERATION, type MapLook } from "./mapStyle";
import type { Earth3DMapProps, GeoPoint, SceneMarker, SceneRoute } from "./types";
import { Layers, Mountain, Play, Map as MapIcon } from "lucide-react";

maplibregl.setWorkerUrl(workerUrl);

const EMPTY: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

const reducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** Straight line split into many points so it lies on the hills while the road shape loads. */
function densify(a: GeoPoint, b: GeoPoint, n = 24): GeoPoint[] {
  return Array.from({ length: n + 1 }, (_, i) => ({ lat: a.lat + ((b.lat - a.lat) * i) / n, lng: a.lng + ((b.lng - a.lng) * i) / n }));
}

export function routePath(r: SceneRoute): GeoPoint[] {
  if (r.path && r.path.length > 1) return r.path;
  const pts: GeoPoint[] = [];
  for (let i = 0; i < r.waypoints.length - 1; i++) pts.push(...densify(r.waypoints[i], r.waypoints[i + 1]));
  return pts;
}

const km = (a: GeoPoint, b: GeoPoint) => {
  const x = (b.lng - a.lng) * Math.cos(((a.lat + b.lat) / 2) * (Math.PI / 180));
  const y = b.lat - a.lat;
  return Math.sqrt(x * x + y * y) * 111.32;
};

function bearing(a: GeoPoint, b: GeoPoint) {
  const r = Math.PI / 180;
  const y = Math.sin((b.lng - a.lng) * r) * Math.cos(b.lat * r);
  const x = Math.cos(a.lat * r) * Math.sin(b.lat * r) - Math.sin(a.lat * r) * Math.cos(b.lat * r) * Math.cos((b.lng - a.lng) * r);
  return (Math.atan2(y, x) / r + 360) % 360;
}

function circle(c: GeoPoint, radiusKm: number): GeoJSON.Polygon {
  const ring: [number, number][] = [];
  for (let i = 0; i <= 64; i++) {
    const t = (i / 64) * 2 * Math.PI;
    ring.push([c.lng + (radiusKm / (111.32 * Math.cos((c.lat * Math.PI) / 180))) * Math.cos(t), c.lat + (radiusKm / 111.32) * Math.sin(t)]);
  }
  return { type: "Polygon", coordinates: [ring] };
}

type Measured = { pts: GeoPoint[]; cum: number[]; total: number };
function measure(pts: GeoPoint[]): Measured {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + km(pts[i - 1], pts[i]));
  return { pts, cum, total: cum[cum.length - 1] || 0 };
}
function along(m: Measured, f: number): GeoPoint {
  const d = f * m.total;
  let i = 1;
  while (i < m.cum.length - 1 && m.cum[i] < d) i++;
  const seg = m.cum[i] - m.cum[i - 1] || 1;
  const t = Math.min(1, Math.max(0, (d - m.cum[i - 1]) / seg));
  const a = m.pts[i - 1], b = m.pts[i] ?? a;
  return { lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t };
}

const carSvg = `<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M5 11l1.5-4.5A2 2 0 0 1 8.4 5h7.2a2 2 0 0 1 1.9 1.5L19 11h.5A1.5 1.5 0 0 1 21 12.5V17h-2v1.5a1.5 1.5 0 0 1-3 0V17H8v1.5a1.5 1.5 0 0 1-3 0V17H3v-4.5A1.5 1.5 0 0 1 4.5 11zm2.1 0h9.8l-1-3.2a1 1 0 0 0-1-.8H9.1a1 1 0 0 0-1 .8zM6.5 15a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4zm11 0a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4z"/></svg>`;
const truckSvg = `<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M2 6h11v9h1V9h4l3 4v4h-1.6a2.5 2.5 0 0 1-4.8 0H9.4a2.5 2.5 0 0 1-4.8 0H2zm14 5v2h3.5l-1.5-2zM7 18a1 1 0 1 0 0-2 1 1 0 0 0 0 2zm10 0a1 1 0 1 0 0-2 1 1 0 0 0 0 2z"/></svg>`;

function markerElement(m: SceneMarker): HTMLElement {
  const el = document.createElement(m.onClick ? "button" : "div");
  el.className = `t4h-mk t4h-mk-${m.kind}${m.live ? " t4h-live" : ""}`;
  el.style.setProperty("--c", m.color || "#2563eb");
  el.title = m.label;
  if (m.onClick) {
    (el as HTMLButtonElement).type = "button";
    el.setAttribute("aria-label", m.label);
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      m.onClick?.();
    });
  } else {
    el.setAttribute("aria-hidden", "true");
  }
  if (m.kind === "driver") {
    const img = document.createElement("img");
    img.src = m.photo || "";
    img.alt = "";
    const badge = document.createElement("span");
    badge.className = "t4h-badge";
    badge.innerHTML = m.vehicle === "truck" ? truckSvg : carSvg;
    el.append(img, badge);
  } else if (m.kind === "town") {
    el.textContent = m.label;
  } else if (m.kind === "pickup" || m.kind === "dropoff") {
    const pin = document.createElement("span");
    pin.className = "t4h-pin";
    pin.innerHTML = `<span style="display:block;transform:rotate(45deg)">${m.kind === "pickup" ? "A" : "B"}</span>`;
    el.append(pin);
  }
  return el;
}

function lineFeatures(routes: SceneRoute[]): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: routes.map((r) => ({
      type: "Feature",
      properties: { id: r.id, color: r.color, dashed: r.dashed ? 1 : 0, width: r.width ?? 4, muted: r.muted ? 1 : 0 },
      geometry: { type: "LineString", coordinates: routePath(r).map((p) => [p.lng, p.lat]) },
    })),
  };
}

function areaFeatures(markers: SceneMarker[]): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: markers
      .filter((m) => m.kind === "area")
      .map((m) => ({ type: "Feature", properties: { color: m.color || "#ef4444" }, geometry: circle(m.at, m.radiusKm ?? 5) })),
  };
}

function boundsOf(routes: SceneRoute[], markers: SceneMarker[], only?: SceneRoute) {
  const b = new maplibregl.LngLatBounds();
  const pts = only ? routePath(only) : [...routes.flatMap(routePath), ...markers.map((m) => m.at)];
  pts.forEach((p) => b.extend([p.lng, p.lat]));
  return b;
}

function addRouteLayers(map: MLMap) {
  if (map.getSource("routes")) return;
  map.addSource("areas", { type: "geojson", data: EMPTY });
  map.addSource("routes", { type: "geojson", data: EMPTY, lineMetrics: true });
  map.addSource("flow", { type: "geojson", data: EMPTY });
  map.addLayer({ id: "areas-fill", type: "fill", source: "areas", paint: { "fill-color": ["get", "color"], "fill-opacity": 0.28 } });
  map.addLayer({ id: "areas-edge", type: "line", source: "areas", paint: { "line-color": ["get", "color"], "line-width": 2, "line-dasharray": [2, 2] } });
  // Soft glow, dark edge, bright middle: lines stay easy to see over photos and snow.
  map.addLayer({
    id: "routes-glow",
    type: "line",
    source: "routes",
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": ["get", "color"],
      "line-width": ["interpolate", ["linear"], ["zoom"], 5, ["*", ["get", "width"], 3], 12, ["*", ["get", "width"], 5]],
      "line-blur": ["interpolate", ["linear"], ["zoom"], 5, 6, 12, 12],
      "line-opacity": ["case", ["==", ["get", "muted"], 1], 0.08, 0.45],
    },
  });
  map.addLayer({
    id: "routes-edge",
    type: "line",
    source: "routes",
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": "#0b1320",
      "line-width": ["interpolate", ["linear"], ["zoom"], 5, ["+", ["*", ["get", "width"], 1.4], 3], 12, ["+", ["*", ["get", "width"], 2], 3]],
      "line-opacity": ["case", ["==", ["get", "muted"], 1], 0.15, 0.7],
    },
  });
  map.addLayer({
    id: "routes-core",
    type: "line",
    source: "routes",
    filter: ["==", ["get", "dashed"], 0],
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": ["get", "color"],
      "line-width": ["interpolate", ["linear"], ["zoom"], 5, ["*", ["get", "width"], 1.4], 12, ["*", ["get", "width"], 2]],
      "line-opacity": ["case", ["==", ["get", "muted"], 1], 0.3, 1],
    },
  });
  map.addLayer({
    id: "routes-dashed",
    type: "line",
    source: "routes",
    filter: ["==", ["get", "dashed"], 1],
    layout: { "line-join": "round" },
    paint: {
      "line-color": ["get", "color"],
      "line-width": ["interpolate", ["linear"], ["zoom"], 5, ["*", ["get", "width"], 1.4], 12, ["*", ["get", "width"], 2]],
      "line-dasharray": [1.6, 1.2],
      "line-opacity": ["case", ["==", ["get", "muted"], 1], 0.3, 1],
    },
  });
  // Moving lights that run along each route from start to end.
  map.addLayer({
    id: "flow-glow",
    type: "circle",
    source: "flow",
    paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 5, 6, 12, 12], "circle-color": ["get", "color"], "circle-blur": 1, "circle-opacity": 0.9 },
  });
  map.addLayer({
    id: "flow-core",
    type: "circle",
    source: "flow",
    paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 5, 2.2, 12, 4], "circle-color": "#ffffff", "circle-opacity": 0.95 },
  });
}

/** A Google Earth style map: 3D hills, glowing routes, drivers on the road, and a fly-in. */
export default function Earth3DMap({ routes, markers, focus, selectedRouteId, flyKey, height = 420, label, compact }: Earth3DMapProps) {
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const markerObjs = useRef<maplibregl.Marker[]>([]);
  const measured = useRef<Array<{ m: Measured; color: string; muted: boolean }>>([]);
  const data = useRef({ routes, markers, focus, selectedRouteId });
  data.current = { routes, markers, focus, selectedRouteId };
  const [ready, setReady] = useState(false);
  const [look, setLook] = useState<MapLook>("satellite");
  const [flat, setFlat] = useState(false);
  const photoErrors = useRef(0);

  // Fit the routes on screen, looking at an angle like Google Earth.
  const cameraForAll = (map: MLMap) => {
    const { routes: rs, markers: ms, selectedRouteId: sel } = data.current;
    const only = sel ? rs.find((r) => r.id === sel) : undefined;
    const b = boundsOf(rs, ms, only);
    if (b.isEmpty()) return { center: [-116.9, 39.3] as LngLatLike, zoom: 5.4, pitch: 45, bearing: -10 };
    const narrow = (box.current?.clientWidth ?? 400) < 520;
    const pad = compact ? 30 : narrow ? 40 : 70;
    const pitch = flat ? 0 : compact ? 50 : 62;
    const path = only ? routePath(only) : null;
    const brg = path && path.length > 1 ? bearing(path[0], path[path.length - 1]) : 0;
    const cam = map.cameraForBounds(b, { padding: { top: pad + (compact ? 0 : 20), bottom: pad + (flat ? 0 : 50), left: pad, right: pad }, maxZoom: 12 });
    return { center: cam?.center ?? b.getCenter(), zoom: Math.max(3, (cam?.zoom ?? 6) - (flat ? 0 : narrow ? 0.3 : 0.2)), pitch, bearing: flat ? 0 : brg };
  };

  const flyIn = (map: MLMap, fromFocus: boolean) => {
    const end = cameraForAll(map);
    const f = data.current.focus;
    if (reducedMotion() || compact || !fromFocus || !f) {
      if (compact || reducedMotion()) map.jumpTo(end);
      else map.flyTo({ ...end, duration: 2200, essential: true });
      return;
    }
    // Start close to the person's town, low and tilted, then pull back to see every route.
    map.jumpTo({ center: [f.lng, f.lat], zoom: 12.2, pitch: flat ? 0 : 68, bearing: flat ? 0 : -35 });
    setTimeout(() => map.flyTo({ ...end, duration: 6500, curve: 1.6, essential: true }), 900);
  };

  // Create the map once.
  useEffect(() => {
    if (!box.current) return;
    const f = data.current.focus;
    const map = new maplibregl.Map({
      container: box.current,
      style: buildStyle("satellite"),
      center: f ? [f.lng, f.lat] : [-116.9, 39.3],
      zoom: f ? 11 : 5.5,
      pitch: 50,
      maxPitch: 80,
      attributionControl: { compact: true },
      cooperativeGestures: true,
      canvasContextAttributes: { antialias: true },
    });
    mapRef.current = map;
    if (import.meta.env.DEV) (window as any).__t4hMap = map;
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true, showZoom: !compact }), "top-right");
    if (!compact) map.addControl(new maplibregl.FullscreenControl(), "top-right");
    map.on("fullscreenstart" as any, () => map.cooperativeGestures.disable());
    map.on("fullscreenend" as any, () => map.cooperativeGestures.enable());
    // If satellite photos fail to load (blocked network or provider down), show the relief look.
    map.on("error", (e: any) => {
      if (e?.sourceId === "satellite" && ++photoErrors.current === 6) setLook("relief");
    });
    map.on("load", () => {
      addRouteLayers(map);
      setReady(true);
      flyIn(map, true);
    });
    const ro = new ResizeObserver(() => map.resize());
    ro.observe(box.current);
    return () => {
      ro.disconnect();
      markerObjs.current.forEach((m) => m.remove());
      markerObjs.current = [];
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Lines and shaded areas.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const shown = routes.map((r) => ({ ...r, muted: r.muted || Boolean(selectedRouteId && r.id !== selectedRouteId) }));
    (map.getSource("routes") as GeoJSONSource)?.setData(lineFeatures(shown));
    (map.getSource("areas") as GeoJSONSource)?.setData(areaFeatures(markers));
    measured.current = shown.filter((r) => r.flow).map((r) => ({ m: measure(routePath(r)), color: r.color, muted: Boolean(r.muted) }));
  }, [ready, routes, markers, selectedRouteId]);

  // Drivers, pins and town names (HTML, so they're crisp and can be tapped).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    markerObjs.current.forEach((m) => m.remove());
    markerObjs.current = markers
      .filter((m) => m.kind !== "area")
      .map((m) =>
        new maplibregl.Marker({
          element: markerElement(m),
          // Pins stand on their spot; town names sit just below theirs so photos don't hide them.
          anchor: m.kind === "pickup" || m.kind === "dropoff" ? "bottom" : m.kind === "town" ? "top" : "center",
          offset: m.kind === "town" ? [0, 10] : [0, 0],
        })
          .setLngLat([m.at.lng, m.at.lat])
          .addTo(map),
      );
  }, [ready, markers]);

  // Moving lights along the routes.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || reducedMotion()) return;
    let raf = 0;
    let last = 0;
    const tick = (t: number) => {
      raf = requestAnimationFrame(tick);
      if (t - last < 40) return; // about 25 frames a second is plenty
      last = t;
      const features: GeoJSON.Feature[] = [];
      for (const { m, color, muted } of measured.current) {
        if (muted || m.total === 0) continue;
        // Speed scales with length so long and short routes both look alive.
        const period = Math.min(14000, Math.max(5000, m.total * 25));
        const dots = Math.max(1, Math.min(4, Math.round(m.total / 120)));
        for (let k = 0; k < dots; k++) {
          const f = ((t / period) + k / dots) % 1;
          const p = along(m, f);
          features.push({ type: "Feature", properties: { color }, geometry: { type: "Point", coordinates: [p.lng, p.lat] } });
        }
      }
      (map.getSource("flow") as GeoJSONSource)?.setData({ type: "FeatureCollection", features });
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [ready]);

  // Fly in again when the town changes, or fly to a chosen route.
  const firstFly = useRef(true);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    if (firstFly.current) {
      firstFly.current = false;
      return;
    }
    flyIn(map, !selectedRouteId);
  }, [ready, flyKey, selectedRouteId]);

  // Satellite or relief colors.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    map.setLayoutProperty("satellite", "visibility", look === "satellite" ? "visible" : "none");
    map.setLayoutProperty("relief-color", "visibility", look === "relief" ? "visible" : "none");
    map.setPaintProperty("hillshade", "hillshade-exaggeration", look === "relief" ? 0.7 : 0.35);
    map.setPaintProperty("roads", "raster-opacity", look === "relief" ? 0.55 : 0.7);
  }, [ready, look]);

  // Flat (2D) or tilted with hills.
  const firstFlat = useRef(true);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    if (firstFlat.current) {
      firstFlat.current = false;
      return;
    }
    if (flat) {
      map.setTerrain(null);
      map.easeTo({ pitch: 0, bearing: 0, duration: 800 });
    } else {
      map.setTerrain({ source: "terrain", exaggeration: TERRAIN_EXAGGERATION });
      map.easeTo({ pitch: compact ? 45 : 55, duration: 800 });
    }
  }, [ready, flat]);

  return (
    <div className="t4h-map relative w-full rounded-xl overflow-hidden border shadow-sm bg-[#c9b994]" style={{ height }}>
      <div ref={box} className="h-full w-full" role="region" aria-label={label} />
      {!ready && (
        <div className="absolute inset-0 flex items-center justify-center text-sm text-white/90 bg-gradient-to-b from-sky-700 to-amber-700/80">
          Loading 3D map…
        </div>
      )}
      <div className="absolute left-2 top-2 flex gap-1.5 z-[2]">
        <button
          type="button"
          className="t4h-chip"
          onClick={() => setLook(look === "satellite" ? "relief" : "satellite")}
          aria-label={look === "satellite" ? "Show relief map colors" : "Show satellite photos"}
        >
          {look === "satellite" ? <Mountain className="h-4 w-4" aria-hidden="true" /> : <Layers className="h-4 w-4" aria-hidden="true" />}
          <span>{look === "satellite" ? "Relief" : "Satellite"}</span>
        </button>
        <button type="button" className="t4h-chip" onClick={() => setFlat(!flat)} aria-pressed={!flat} aria-label={flat ? "Show in 3D" : "Show flat map"}>
          <MapIcon className="h-4 w-4" aria-hidden="true" />
          <span>{flat ? "3D" : "2D"}</span>
        </button>
        {!compact && (
          <button
            type="button"
            className="t4h-chip"
            onClick={() => mapRef.current && flyIn(mapRef.current, !selectedRouteId)}
            aria-label="Replay the fly-in"
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Fly in</span>
          </button>
        )}
      </div>
    </div>
  );
}
