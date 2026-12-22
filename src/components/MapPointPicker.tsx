import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
// Le dessin de la carte tourne dans un « worker » : Vite doit le servir comme fichier à part.
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { LocateFixed, MapPin, Search, X } from "lucide-react";

export type MapPoint = { latitude: number; longitude: number };

maplibregl.setWorkerUrl(workerUrl);

const LOME: MapPoint = { latitude: 6.1375, longitude: 1.2123 };

/**
 * Carte vectorielle OpenFreeMap (données OpenStreetMap) : gratuite, sans clé ni carte bancaire, nette à tous les zooms.
 * Les lieux (pharmacies, hôtels, marchés…) sont cliquables : on lit leur nom directement dans la carte.
 */
const STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";
const POI_LAYERS = ["poi_r1", "poi_r7", "poi_r20", "poi_transit"];
/** Calques masqués pour une carte plus épurée : numéros de route (« 35ADT ») et flèches de sens unique. */
const HIDDEN_LAYERS = ["highway-shield-non-us", "highway-shield-us-interstate", "road_shield_us", "road_one_way_arrow", "road_one_way_arrow_opposite"];

/** Recherche et nom des lieux (Photon, basé sur OpenStreetMap), limités au Ghana, au Togo et au Bénin. */
const PHOTON = "https://photon.komoot.io";
const SEARCH_BBOX = "-3.3,4.6,3.9,12.5";
const COUNTRIES = new Set(["TG", "BJ", "GH"]);

type Place = { id: string; label: string; detail: string; point: MapPoint };
type PhotonFeature = {
  geometry: { coordinates: [number, number] };
  properties: { osm_id?: number; osm_type?: string; name?: string; street?: string; housenumber?: string; district?: string; locality?: string; city?: string; country?: string; countrycode?: string };
};

const round = (value: number) => Math.round(value * 1e6) / 1e6;
const same = (a: MapPoint | null, b: MapPoint | null) => Boolean(a && b && Math.abs(a.latitude - b.latitude) < 1e-6 && Math.abs(a.longitude - b.longitude) < 1e-6);

function toPlace(feature: PhotonFeature, index: number): Place {
  const p = feature.properties;
  const street = [p.housenumber, p.street].filter(Boolean).join(" ");
  const label = p.name || street || p.district || p.locality || p.city || "Lieu";
  const detail = [p.name ? street : "", p.district, p.locality, p.city].filter((part, i, all) => part && part !== label && all.indexOf(part) === i).join(", ");
  const [longitude, latitude] = feature.geometry.coordinates;
  return { id: `${p.osm_type ?? ""}${p.osm_id ?? index}`, label, detail, point: { latitude: round(latitude), longitude: round(longitude) } };
}

async function photon(path: string, params: Record<string, string>, signal: AbortSignal) {
  const response = await fetch(`${PHOTON}${path}?${new URLSearchParams({ lang: "fr", ...params })}`, { signal });
  if (!response.ok) throw new Error("Service de lieux indisponible.");
  const data = (await response.json()) as { features?: PhotonFeature[] };
  return (data.features ?? []).filter((feature) => COUNTRIES.has((feature.properties.countrycode ?? "").toUpperCase()));
}

const searchPlaces = async (query: string, signal: AbortSignal) =>
  (await photon("/api/", { q: query, limit: "10", bbox: SEARCH_BBOX, lat: String(LOME.latitude), lon: String(LOME.longitude) }, signal)).slice(0, 6).map(toPlace);

/** Nom de l'endroit sous l'épingle (rue, quartier), pour que le client voie qu'il a visé le bon endroit. */
const placeAt = async (point: MapPoint, signal: AbortSignal) => {
  const [first] = await photon("/reverse", { lat: String(point.latitude), lon: String(point.longitude), radius: "0.15" }, signal);
  return first ? toPlace(first, 0) : null;
};

type EngineEvents = {
  onReady: () => void;
  onFail: () => void;
  onDragStart: () => void;
  onMoveEnd: (point: MapPoint) => void;
  onPoi: (point: MapPoint, name: string) => void;
};
/** Ce que le composant attend d'une carte, qu'elle soit vectorielle (MapLibre) ou simple (Leaflet). */
type Engine = { flyTo: (point: MapPoint, zoom: number) => void; jumpTo: (point: MapPoint, zoom: number) => void; resize: () => void; remove: () => void };

function hasWebGL() {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

/** Carte vectorielle : nette, noms en français, lieux cliquables. Demande WebGL (accélération graphique). */
function createVectorEngine(node: HTMLDivElement, start: MapPoint, zoom: number, events: EngineEvents): Engine {
  let loaded = false;
  const instance = new maplibregl.Map({
    container: node,
    style: STYLE_URL,
    center: [start.longitude, start.latitude],
    zoom,
    attributionControl: { compact: true },
    dragRotate: false,
    pitchWithRotate: false,
    // Le glissement à la souris ou au doigt est géré plus bas : celui de MapLibre ne réagit pas dans certains Edge.
    dragPan: false,
    clickTolerance: 2,
  });
  instance.touchZoomRotate.disableRotation();
  instance.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
  instance.on("load", () => {
    loaded = true;
    for (const layer of HIDDEN_LAYERS) if (instance.getLayer(layer)) instance.setLayoutProperty(layer, "visibility", "none");
    // Noms en français quand ils existent (sinon le nom local), au lieu des noms anglais du style par défaut.
    for (const layer of instance.getStyle().layers) {
      if (layer.type !== "symbol" || HIDDEN_LAYERS.includes(layer.id) || !layer.layout?.["text-field"]) continue;
      instance.setLayoutProperty(layer.id, "text-field", ["coalesce", ["get", "name:fr"], ["get", "name"], ["get", "name:latin"]]);
    }
    // Mention des sources (obligatoire) repliée derrière le petit « i ».
    node.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show");
    events.onReady();
  });
  instance.on("error", () => { if (!loaded) events.onFail(); });
  const emitCenter = () => {
    const center = instance.getCenter();
    events.onMoveEnd({ latitude: round(center.lat), longitude: round(center.lng) });
  };
  // Glissement maison (souris, stylet ou un doigt) : la carte suit le pointeur, le centre est envoyé au lâcher.
  // À deux doigts, on laisse MapLibre gérer le pincement pour zoomer.
  const canvas = instance.getCanvasContainer();
  const pointers = new Map<number, { x: number; y: number }>();
  let dragging = false;
  let travelled = 0;
  const onPointerDown = (event: PointerEvent) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 1) { travelled = 0; canvas.setPointerCapture?.(event.pointerId); }
  };
  const onPointerMove = (event: PointerEvent) => {
    const previous = pointers.get(event.pointerId);
    if (!previous || pointers.size !== 1) { if (previous) pointers.set(event.pointerId, { x: event.clientX, y: event.clientY }); return; }
    const dx = event.clientX - previous.x;
    const dy = event.clientY - previous.y;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    travelled += Math.abs(dx) + Math.abs(dy);
    if (!dragging && travelled < 3) return;
    if (!dragging) { dragging = true; canvas.style.cursor = "grabbing"; events.onDragStart(); }
    instance.panBy([-dx, -dy], { duration: 0 });
  };
  const onPointerUp = (event: PointerEvent) => {
    if (!pointers.delete(event.pointerId)) return;
    if (pointers.size === 0 && dragging) { dragging = false; canvas.style.cursor = ""; emitCenter(); }
  };
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);
  // Zoom, recherche, « Ma position », lieu touché : le centre est envoyé quand la carte s'arrête.
  instance.on("moveend", () => { if (!dragging) emitCenter(); });
  for (const layer of POI_LAYERS) {
    instance.on("click", layer, (event: maplibregl.MapLayerMouseEvent) => {
      const feature = event.features?.[0];
      if (!feature || feature.geometry.type !== "Point") return;
      const [lng, lat] = feature.geometry.coordinates as [number, number];
      events.onPoi({ latitude: round(lat), longitude: round(lng) }, String(feature.properties?.name ?? "").trim());
    });
    instance.on("mouseenter", layer, () => { instance.getCanvas().style.cursor = "pointer"; });
    instance.on("mouseleave", layer, () => { instance.getCanvas().style.cursor = ""; });
  }
  return {
    flyTo: (point, z) => instance.flyTo({ center: [point.longitude, point.latitude], zoom: Math.max(z, instance.getZoom()), speed: 1.6 }),
    jumpTo: (point, z) => instance.jumpTo({ center: [point.longitude, point.latitude], zoom: z }),
    resize: () => instance.resize(),
    remove: () => instance.remove(),
  };
}

/** Carte de secours (images OpenStreetMap) quand le navigateur n'a pas WebGL : moins jolie, mais elle s'affiche partout. */
function createRasterEngine(node: HTMLDivElement, start: MapPoint, zoom: number, events: EngineEvents): Engine {
  const instance = L.map(node, { zoomControl: false, inertiaMaxSpeed: 600, inertiaDeceleration: 4000 }).setView([start.latitude, start.longitude], zoom);
  L.control.zoom({ position: "bottomright" }).addTo(instance);
  instance.attributionControl.setPrefix(false);
  const tiles = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>',
  });
  let loaded = false;
  tiles.once("load", () => { loaded = true; events.onReady(); });
  tiles.on("tileerror", () => { if (!loaded) events.onFail(); });
  tiles.addTo(instance);
  instance.on("dragstart", events.onDragStart);
  instance.on("moveend", () => {
    const center = instance.getCenter();
    events.onMoveEnd({ latitude: round(center.lat), longitude: round(center.lng) });
  });
  return {
    flyTo: (point, z) => instance.flyTo([point.latitude, point.longitude], Math.max(z, instance.getZoom())),
    jumpTo: (point, z) => instance.setView([point.latitude, point.longitude], z),
    resize: () => instance.invalidateSize(),
    remove: () => instance.remove(),
  };
}

/**
 * Choix d'un point précis : on déplace la carte sous l'épingle fixe (comme les apps de course), on touche un lieu,
 * on cherche un lieu ou on prend sa position. Sans carte (réseau), le bouton « Ma position » marche quand même.
 */
export function MapPointPicker({ value, onChange, hint, onPlaceName, searchPlaceholder = "Où livrer ? Quartier, rue, lieu…" }: {
  value: MapPoint | null;
  onChange: (point: MapPoint) => void;
  hint?: string;
  /** Nom lisible de l'endroit sous l'épingle (ex. « Grand Marché, Rue Logopé, Adawlato, Lomé »), quand il est connu. */
  onPlaceName?: (name: string) => void;
  searchPlaceholder?: string;
}) {
  const mapNode = useRef<HTMLDivElement>(null);
  const map = useRef<Engine | null>(null);
  const last = useRef<MapPoint | null>(value);
  /** Vrai dès que le client bouge la carte, touche ou cherche un lieu ou prend sa position : l'affichage initial n'est pas un choix. */
  const touched = useRef(Boolean(value));
  /** Nom du lieu touché ou choisi dans la recherche : il prime sur le nom deviné sous l'épingle. */
  const chosenName = useRef<{ point: MapPoint; label: string } | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onPlaceNameRef = useRef(onPlaceName);
  onPlaceNameRef.current = onPlaceName;
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [moving, setMoving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Place[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [here, setHere] = useState<{ label: string; detail: string } | null>(null);
  /** Texte d'un lieu qu'on vient de choisir : il remplit le champ sans relancer la recherche. */
  const picked = useRef("");

  const goTo = (point: MapPoint, zoom = 17) => {
    touched.current = true;
    if (map.current) map.current.flyTo(point, zoom);
    else if (!same(point, last.current)) { last.current = point; onChangeRef.current(point); }
  };
  const goToRef = useRef(goTo);
  goToRef.current = goTo;

  useEffect(() => {
    const node = mapNode.current;
    if (!node) return;
    const start = last.current ?? LOME;
    const zoom = last.current ? 17 : 13;
    const events: EngineEvents = {
      onReady: () => setStatus("ready"),
      onFail: () => setStatus("failed"),
      onDragStart: () => { touched.current = true; chosenName.current = null; setMoving(true); },
      onMoveEnd: (point) => {
        setMoving(false);
        if (!touched.current || same(point, last.current)) return;
        last.current = point;
        onChangeRef.current(point);
      },
      // Lieu touché : on centre l'épingle dessus et on affiche son nom.
      onPoi: (point, name) => { chosenName.current = name ? { point, label: name } : null; goToRef.current(point); },
    };
    let engine: Engine;
    try {
      if (!hasWebGL()) throw new Error("WebGL indisponible");
      engine = createVectorEngine(node, start, zoom, events);
    } catch {
      node.replaceChildren();
      engine = createRasterEngine(node, start, zoom, events);
    }
    map.current = engine;
    // La carte peut être montée dans un bloc qui s'ouvre ou passer en grand écran : on recalcule sa taille.
    const resize = new ResizeObserver(() => engine.resize());
    resize.observe(node);
    return () => { resize.disconnect(); engine.remove(); map.current = null; };
  }, []);

  // Point changé de l'extérieur (formulaire rechargé) : on recentre.
  useEffect(() => {
    if (!value || same(value, last.current)) return;
    last.current = value;
    touched.current = true;
    map.current?.jumpTo(value, 17);
  }, [value]);

  // Nom de l'endroit sous l'épingle, une fois la carte immobile.
  useEffect(() => {
    if (!value) { setHere(null); return; }
    const chosen = chosenName.current && same(chosenName.current.point, value) ? chosenName.current.label : "";
    if (chosen) setHere({ label: chosen, detail: "" });
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      placeAt(value, controller.signal)
        .then((place) => {
          if (chosen) setHere({ label: chosen, detail: place ? [place.label === chosen ? "" : place.label, place.detail].filter(Boolean).join(", ") : "" });
          else setHere(place ? { label: place.label, detail: place.detail } : null);
        })
        .catch(() => { if (!controller.signal.aborted && !chosen) setHere(null); });
    }, 350);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [value]);

  useEffect(() => {
    if (here) onPlaceNameRef.current?.([here.label, here.detail].filter(Boolean).join(", "));
  }, [here]);

  // Recherche au fil de la frappe, avec un petit délai pour ne pas interroger le service à chaque lettre.
  useEffect(() => {
    const text = query.trim();
    if (text.length < 3 || query === picked.current) { setResults([]); setSearching(false); setSearchError(""); return; }
    const controller = new AbortController();
    setSearching(true);
    const timer = window.setTimeout(() => {
      searchPlaces(text, controller.signal)
        .then((found) => { setResults(found); setSearchError(found.length ? "" : "Aucun lieu trouvé. Déplacez la carte ou utilisez votre position."); })
        .catch((error: unknown) => { if ((error as Error).name !== "AbortError") { setResults([]); setSearchError("Recherche indisponible pour le moment."); } })
        .finally(() => { if (!controller.signal.aborted) setSearching(false); });
    }, 400);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [query]);

  const pick = (place: Place) => {
    picked.current = place.label;
    chosenName.current = { point: place.point, label: place.label };
    setQuery(place.label);
    setResults([]);
    setSearchError("");
    goTo(place.point);
  };

  const locate = () => {
    if (!navigator.geolocation) { setLocateError("La géolocalisation n’est pas disponible sur cet appareil."); return; }
    setLocating(true); setLocateError("");
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      setLocating(false);
      chosenName.current = null;
      goTo({ latitude: round(coords.latitude), longitude: round(coords.longitude) });
    }, () => {
      setLocating(false);
      setLocateError("Position inaccessible. Autorisez la localisation dans le navigateur.");
    }, { enableHighAccuracy: true, timeout: 12000 });
  };

  return (
    <div className="map-picker">
      <div className="map-picker-frame">
        <div className="map-picker-map" ref={mapNode} aria-label="Carte : déplacez-la ou touchez un lieu pour placer l’épingle" />
        <div className="map-picker-search">
          <Search size={18} aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); if (results[0]) pick(results[0]); } if (event.key === "Escape") setResults([]); }}
            placeholder={searchPlaceholder}
            aria-label="Chercher un lieu"
            autoComplete="off"
          />
          {searching ? <span className="map-picker-search-state" aria-hidden="true" /> : null}
          {query && !searching ? (
            <button type="button" className="map-picker-search-clear" onClick={() => { picked.current = ""; setQuery(""); setResults([]); setSearchError(""); }} aria-label="Effacer la recherche"><X size={16} /></button>
          ) : null}
          {results.length ? (
            <ul className="map-picker-results" role="listbox">
              {results.map((place) => (
                <li key={place.id} role="option" aria-selected="false">
                  <button type="button" onClick={() => pick(place)}>
                    <MapPin size={16} aria-hidden="true" />
                    <span><strong>{place.label}</strong>{place.detail ? <small>{place.detail}</small> : null}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        {status !== "failed" ? (
          <span className={`map-picker-pin${moving ? " is-moving" : ""}`} aria-hidden="true">
            <span className="map-picker-pin-ground" />
            <svg className="map-picker-pin-icon" width="46" height="58" viewBox="0 0 46 58">
              <path d="M23 2.5C11.7 2.5 2.5 11.5 2.5 22.7c0 14.2 17.6 31.2 19.4 32.9a1.6 1.6 0 0 0 2.2 0c1.8-1.7 19.4-18.7 19.4-32.9C43.5 11.5 34.3 2.5 23 2.5Z" />
              <circle cx="23" cy="22.5" r="8.5" />
            </svg>
          </span>
        ) : null}
        {status === "loading" ? <span className="map-picker-overlay">Chargement de la carte…</span> : null}
        {status === "failed" ? <span className="map-picker-overlay">La carte n’a pas pu se charger. Utilisez votre position.</span> : null}
        <button type="button" className="map-picker-locate" onClick={locate} disabled={locating}><LocateFixed size={16} /> {locating ? "Localisation…" : "Ma position"}</button>
      </div>
      {value && here && !moving ? (
        <div className="map-picker-here" aria-live="polite">
          <MapPin size={16} aria-hidden="true" />
          <span><strong>{here.label}</strong>{here.detail ? <small>{here.detail}</small> : null}</span>
        </div>
      ) : null}
      <small className="map-picker-hint">{locateError || searchError || (value ? hint ?? "Point placé. Déplacez la carte ou touchez un lieu pour l’ajuster." : "Déplacez la carte ou touchez un lieu pour mettre l’épingle au bon endroit.")}</small>
    </div>
  );
}
