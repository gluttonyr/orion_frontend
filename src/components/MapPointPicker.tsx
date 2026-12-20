import { useEffect, useRef, useState } from "react";
import { LocateFixed, MapPin } from "lucide-react";

export type MapPoint = { latitude: number; longitude: number };

/* eslint-disable @typescript-eslint/no-explicit-any */
type GoogleMaps = any;

const LOME: MapPoint = { latitude: 6.1375, longitude: 1.2123 };
// Clé dans .env.local (ignoré par git, contrairement à .env) ou dans les variables du serveur de déploiement.
const API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() ?? "";

let loader: Promise<GoogleMaps> | null = null;

/** Charge l'API Google Maps une seule fois (chargement « importLibrary » recommandé par Google). */
function loadGoogleMaps(): Promise<GoogleMaps> {
  const w = window as unknown as { google?: { maps?: GoogleMaps }; __orionMapsReady?: () => void };
  if (w.google?.maps?.importLibrary) return Promise.resolve(w.google.maps);
  if (loader) return loader;
  loader = new Promise((resolve, reject) => {
    w.__orionMapsReady = () => resolve((w.google as { maps: GoogleMaps }).maps);
    const params = new URLSearchParams({ v: "weekly", language: "fr", region: "TG", loading: "async", callback: "__orionMapsReady" });
    if (API_KEY) params.set("key", API_KEY);
    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?${params}`;
    script.async = true;
    script.onerror = () => { loader = null; reject(new Error("Google Maps est injoignable.")); };
    document.head.appendChild(script);
  });
  return loader;
}

const same = (a: MapPoint | null, b: MapPoint | null) => Boolean(a && b && Math.abs(a.latitude - b.latitude) < 1e-6 && Math.abs(a.longitude - b.longitude) < 1e-6);

/**
 * Choix d'un point précis : on déplace la carte sous l'épingle fixe (comme les apps de course), on cherche un lieu
 * ou on prend sa position. Sans carte (réseau, clé), le bouton « Ma position » marche quand même.
 */
export function MapPointPicker({ value, onChange, hint }: { value: MapPoint | null; onChange: (point: MapPoint) => void; hint?: string }) {
  const mapNode = useRef<HTMLDivElement>(null);
  const searchNode = useRef<HTMLDivElement>(null);
  const map = useRef<GoogleMaps>(null);
  const last = useRef<MapPoint | null>(value);
  /** Vrai dès que le client bouge la carte, cherche un lieu ou prend sa position : l'affichage initial n'est pas un choix. */
  const touched = useRef(Boolean(value));
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [moving, setMoving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState("");

  useEffect(() => {
    let cancelled = false;
    loadGoogleMaps().then(async (maps) => {
      if (cancelled || !mapNode.current) return;
      const { Map } = await maps.importLibrary("maps");
      const start = last.current ?? LOME;
      const instance = new Map(mapNode.current, {
        center: { lat: start.latitude, lng: start.longitude },
        zoom: last.current ? 17 : 13,
        disableDefaultUI: true,
        zoomControl: true,
        clickableIcons: false,
        gestureHandling: "greedy",
      });
      map.current = instance;
      instance.addListener("dragstart", () => { touched.current = true; setMoving(true); });
      instance.addListener("idle", () => {
        setMoving(false);
        const center = instance.getCenter();
        if (!center) return;
        const point = { latitude: Math.round(center.lat() * 1e6) / 1e6, longitude: Math.round(center.lng() * 1e6) / 1e6 };
        if (!touched.current || same(point, last.current)) return;
        last.current = point;
        onChangeRef.current(point);
      });
      setStatus("ready");
      try {
        const places = await maps.importLibrary("places");
        if (cancelled || !searchNode.current || !places.PlaceAutocompleteElement) return;
        const search = new places.PlaceAutocompleteElement({ includedRegionCodes: ["tg", "bj", "gh"] });
        search.setAttribute("placeholder", "Chercher un quartier, un lieu…");
        search.addEventListener("gmp-select", async (event: { placePrediction: { toPlace: () => GoogleMaps } }) => {
          const place = event.placePrediction.toPlace();
          await place.fetchFields({ fields: ["location"] });
          if (place.location) { touched.current = true; instance.setCenter(place.location); instance.setZoom(17); }
        });
        searchNode.current.replaceChildren(search);
      } catch {
        // Recherche indisponible (API Places non activée) : la carte et « Ma position » suffisent.
      }
    }).catch(() => { if (!cancelled) setStatus("failed"); });
    return () => { cancelled = true; };
  }, []);

  // Point changé de l'extérieur (formulaire rechargé) : on recentre.
  useEffect(() => {
    if (!value || same(value, last.current)) return;
    last.current = value;
    touched.current = true;
    map.current?.setCenter({ lat: value.latitude, lng: value.longitude });
    map.current?.setZoom(17);
  }, [value]);

  const locate = () => {
    if (!navigator.geolocation) { setLocateError("La géolocalisation n’est pas disponible sur cet appareil."); return; }
    setLocating(true); setLocateError("");
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      setLocating(false);
      const point = { latitude: Math.round(coords.latitude * 1e6) / 1e6, longitude: Math.round(coords.longitude * 1e6) / 1e6 };
      touched.current = true;
      if (map.current) { map.current.setCenter({ lat: point.latitude, lng: point.longitude }); map.current.setZoom(17); }
      else { last.current = point; onChange(point); }
    }, () => {
      setLocating(false);
      setLocateError("Position inaccessible. Autorisez la localisation dans le navigateur.");
    }, { enableHighAccuracy: true, timeout: 12000 });
  };

  return (
    <div className="map-picker">
      <div className="map-picker-search" ref={searchNode} hidden={status !== "ready"} />
      <div className="map-picker-frame">
        <div className="map-picker-map" ref={mapNode} aria-label="Carte : déplacez-la pour placer l’épingle" />
        {status === "ready" ? <span className={`map-picker-pin${moving ? " is-moving" : ""}`} aria-hidden="true"><MapPin size={34} strokeWidth={2.2} /></span> : null}
        {status === "loading" ? <span className="map-picker-overlay">Chargement de la carte…</span> : null}
        {status === "failed" ? <span className="map-picker-overlay">La carte n’a pas pu se charger. Utilisez votre position.</span> : null}
        <button type="button" className="map-picker-locate" onClick={locate} disabled={locating}><LocateFixed size={16} /> {locating ? "Localisation…" : "Ma position"}</button>
      </div>
      <small className="map-picker-hint">{locateError || (value ? hint ?? "Point placé. Déplacez la carte pour l’ajuster." : "Déplacez la carte pour mettre l’épingle sur le bon endroit.")}</small>
    </div>
  );
}
