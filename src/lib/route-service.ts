import type { MapPoint } from "../components/MapPointPicker";

/** Calcul du tracé par la route (OSRM, données OpenStreetMap). Remplaçable par notre propre serveur sans toucher au code. */
const ROUTING_URL = (import.meta.env.VITE_ROUTING_URL as string | undefined) || "https://router.project-osrm.org";

export type RouteLine = { points: MapPoint[]; /** Faux quand le tracé n'a pas pu être calculé : simple ligne droite. */ byRoad: boolean };

/**
 * Tracé boutique(s) → client, pour l'affichage seulement : le prix vient toujours du serveur Orion.
 * Si le service ne répond pas, on relie les points en ligne droite.
 */
export async function getRouteLine(stops: MapPoint[], signal: AbortSignal): Promise<RouteLine> {
  const straight: RouteLine = { points: stops, byRoad: false };
  if (stops.length < 2) return straight;
  const timeout = new AbortController();
  const timer = window.setTimeout(() => timeout.abort(), 8000);
  const cancel = () => timeout.abort();
  signal.addEventListener("abort", cancel);
  try {
    const path = stops.map((stop) => `${stop.longitude},${stop.latitude}`).join(";");
    const response = await fetch(`${ROUTING_URL}/route/v1/driving/${path}?overview=full&geometries=geojson`, { signal: timeout.signal });
    if (!response.ok) return straight;
    const data = (await response.json()) as { routes?: Array<{ geometry: { coordinates: [number, number][] } }> };
    const road = data.routes?.[0]?.geometry.coordinates.map(([longitude, latitude]) => ({ latitude, longitude })) ?? [];
    // Le tracé commence sur la route la plus proche : on le prolonge jusqu'à la boutique et jusqu'au client.
    return road.length ? { points: [stops[0], ...road, stops[stops.length - 1]], byRoad: true } : straight;
  } catch {
    return straight;
  } finally {
    window.clearTimeout(timer);
    signal.removeEventListener("abort", cancel);
  }
}
