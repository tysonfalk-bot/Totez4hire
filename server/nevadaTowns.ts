// Offline fallback gazetteer of Nevada towns (approximate town-centre coordinates).
// Used when the online geocoder is slow, rate-limited or unreachable, so rural requests still get a map pin.
const TOWNS: Record<string, [number, number]> = {
  "las vegas": [36.1699, -115.1398], "north las vegas": [36.1989, -115.1175], "henderson": [36.0395, -114.9817],
  "reno": [39.5296, -119.8138], "sparks": [39.5349, -119.7527], "carson city": [39.1638, -119.7674],
  "elko": [40.8324, -115.7631], "ely": [39.2474, -114.8886], "tonopah": [38.0672, -117.2301],
  "winnemucca": [40.973, -117.7357], "fallon": [39.4735, -118.7774], "fernley": [39.608, -119.2518],
  "pahrump": [36.2083, -115.9839], "mesquite": [36.8055, -114.0672], "boulder city": [35.9786, -114.8325],
  "hawthorne": [38.5246, -118.6246], "lovelock": [40.1793, -118.4735], "battle mountain": [40.6421, -116.9343],
  "wells": [41.1116, -114.9645], "west wendover": [40.7391, -114.0733], "eureka": [39.5127, -115.9611],
  "austin": [39.493, -117.0671], "caliente": [37.615, -114.5119], "goldfield": [37.7086, -117.2356],
  "beatty": [36.9086, -116.7592], "yerington": [38.9858, -119.1629], "minden": [38.9541, -119.7657],
  "gardnerville": [38.9413, -119.7496], "dayton": [39.2371, -119.5929], "incline village": [39.2513, -119.973],
  "laughlin": [35.1678, -114.573], "spring creek": [40.7266, -115.5859], "carlin": [40.7138, -116.104],
  "silver springs": [39.4155, -119.2246], "virginia city": [39.3096, -119.6493], "overton": [36.5436, -114.4461],
  "alamo": [37.365, -115.164], "panaca": [37.7905, -114.3897], "round mountain": [38.711, -117.0676],
  "mina": [38.3866, -118.1087], "gabbs": [38.8688, -117.9229], "jackpot": [41.9832, -114.6745],
  "mcdermitt": [41.9963, -117.7232], "denio": [41.9893, -118.6332], "gerlach": [40.6513, -119.3557],
  "amargosa valley": [36.6438, -116.4003], "indian springs": [36.5694, -115.6706], "moapa": [36.6822, -114.5944],
  "logandale": [36.5964, -114.4842], "pioche": [37.9297, -114.4522], "lund": [38.8605, -115.0081],
  "baker": [39.0122, -114.1236], "crescent valley": [40.4166, -116.5784], "smith valley": [38.8124, -119.3388],
  "stagecoach": [39.3729, -119.3727], "dyer": [37.6716, -118.0657], "silver peak": [37.7547, -117.6351],
};

export function lookupNevadaTown(text?: string | null): { lat: number; lng: number } | null {
  if (!text) return null;
  const cleaned = text
    .toLowerCase()
    .replace(/\b(nevada|nv|usa|us)\b/g, " ")
    .replace(/[^a-z\s,]/g, " ")
    .split(",")
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  // Check each comma part, last first (city usually comes after the street)
  for (const part of cleaned.reverse()) {
    if (TOWNS[part]) return { lat: TOWNS[part][0], lng: TOWNS[part][1] };
  }
  // Fall back to "contains town name" (longest names first)
  const joined = " " + cleaned.join(" ") + " ";
  const names = Object.keys(TOWNS).sort((a, b) => b.length - a.length);
  for (const n of names) {
    if (joined.includes(` ${n} `)) return { lat: TOWNS[n][0], lng: TOWNS[n][1] };
  }
  return null;
}

/** All known town names, title-cased, with coordinates (for pickers and maps). */
export function listNevadaTowns(): Array<{ name: string; lat: number; lng: number }> {
  return Object.entries(TOWNS)
    .map(([k, [lat, lng]]) => ({
      name: k.replace(/\b\w/g, (c) => c.toUpperCase()) + ", NV",
      lat,
      lng,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
