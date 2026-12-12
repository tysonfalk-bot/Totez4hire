import type { StyleSpecification } from "maplibre-gl";

/**
 * Where the 3D map gets its pictures and its hills from. Everything a map provider supplies
 * lives in this one file, so switching to another provider (MapTiler, Mapbox, or Google's
 * photorealistic 3D tiles) means changing these settings, not the pages that use the map.
 */
export const mapTiles = {
  // Satellite photos (Esri World Imagery).
  satellite: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
  satelliteAttribution: "Imagery © Esri, Maxar, Earthstar Geographics",
  // Town names and borders drawn over the photos.
  labels: "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
  // Highways, so the roads drivers take stand out.
  roads: "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}",
  // Ground height (free AWS Terrain Tiles, "terrarium" encoding).
  elevation: "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png",
  elevationAttribution: "Elevation: Mapzen Terrain Tiles (AWS Open Data)",
};

export type MapLook = "satellite" | "relief";

/** How tall the hills look. 1 is true height; a little more makes Nevada's ranges pop. */
export const TERRAIN_EXAGGERATION = 1.6;

export function buildStyle(look: MapLook): StyleSpecification {
  const sat = look === "satellite" ? "visible" : "none";
  const relief = look === "relief" ? "visible" : "none";
  return {
    version: 8,
    projection: { type: "mercator" },
    sources: {
      satellite: {
        type: "raster",
        tiles: [mapTiles.satellite],
        tileSize: 256,
        maxzoom: 18,
        attribution: mapTiles.satelliteAttribution,
      },
      labels: { type: "raster", tiles: [mapTiles.labels], tileSize: 256, maxzoom: 16 },
      roads: { type: "raster", tiles: [mapTiles.roads], tileSize: 256, maxzoom: 16 },
      // Two copies of the same height data: one shapes the ground, one shades it.
      terrain: {
        type: "raster-dem",
        tiles: [mapTiles.elevation],
        tileSize: 256,
        maxzoom: 14,
        encoding: "terrarium",
        attribution: mapTiles.elevationAttribution,
      },
      shade: { type: "raster-dem", tiles: [mapTiles.elevation], tileSize: 256, maxzoom: 14, encoding: "terrarium" },
    },
    layers: [
      { id: "background", type: "background", paint: { "background-color": "#c9b994" } },
      // Relief look: desert-to-snow colors by height. Works even if satellite photos can't load.
      {
        id: "relief-color",
        type: "color-relief",
        source: "shade",
        layout: { visibility: relief },
        paint: {
          "color-relief-opacity": 1,
          "color-relief-color": [
            "interpolate",
            ["linear"],
            ["elevation"],
            0, "#5f8f5a",
            600, "#a7b276",
            1200, "#d9c690",
            1700, "#c49a6c",
            2300, "#8f6e57",
            2900, "#b8aaa0",
            3400, "#ffffff",
          ],
        },
      },
      { id: "satellite", type: "raster", source: "satellite", layout: { visibility: sat }, paint: { "raster-saturation": 0.15, "raster-contrast": 0.08 } },
      // Shadows on the slopes, so mountains read even from far away.
      {
        id: "hillshade",
        type: "hillshade",
        source: "shade",
        paint: {
          "hillshade-exaggeration": look === "relief" ? 0.7 : 0.35,
          "hillshade-shadow-color": "#2b2116",
          "hillshade-highlight-color": "#fff8e6",
          "hillshade-accent-color": "#5a4632",
          "hillshade-illumination-direction": 315,
        },
      },
      { id: "roads", type: "raster", source: "roads", paint: { "raster-opacity": look === "relief" ? 0.55 : 0.7 } },
      { id: "labels", type: "raster", source: "labels", paint: { "raster-opacity": 0.95 } },
    ],
    terrain: { source: "terrain", exaggeration: TERRAIN_EXAGGERATION },
    sky: {
      "sky-color": "#3d8fe0",
      "horizon-color": "#cfe6fb",
      "fog-color": "#e9eff5",
      "sky-horizon-blend": 0.6,
      "horizon-fog-blend": 0.7,
      "fog-ground-blend": 0.45,
      "atmosphere-blend": ["interpolate", ["linear"], ["zoom"], 0, 1, 10, 1, 12, 0],
    },
  };
}
