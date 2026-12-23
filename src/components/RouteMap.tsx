import { useEffect, useMemo, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import L from "leaflet";
import { createRasterMap, createVectorMap, hasWebGL } from "./map-base";
import type { MapPoint } from "./MapPointPicker";
import { getRouteLine } from "../lib/route-service";

export type RouteShop = MapPoint & { nom: string };

/** Ce que la carte sait faire, qu'elle soit vectorielle (MapLibre) ou simple (Leaflet). */
type Engine = {
  marker: (point: MapPoint, element: HTMLElement) => void;
  line: (points: MapPoint[], byRoad: boolean) => void;
  fit: (points: MapPoint[]) => void;
  resize: () => void;
  remove: () => void;
};

const COLOR = "#8a1538";
/** Marge autour du trajet : les étiquettes des boutiques et l'épingle ne touchent pas les bords. */
const PADDING = 72;
const SHOP_ICON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4"/><path d="M2 7h20"/><path d="M22 7v3a2 2 0 0 1-2 2 2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 16 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 12 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 8 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 4 12a2 2 0 0 1-2-2V7"/></svg>';
const PIN_ICON = '<svg width="38" height="48" viewBox="0 0 46 58" aria-hidden="true"><path d="M23 2.5C11.7 2.5 2.5 11.5 2.5 22.7c0 14.2 17.6 31.2 19.4 32.9a1.6 1.6 0 0 0 2.2 0c1.8-1.7 19.4-18.7 19.4-32.9C43.5 11.5 34.3 2.5 23 2.5Z"/><circle cx="23" cy="22.5" r="8.5"/></svg>';

const toLngLat = (point: MapPoint): [number, number] => [point.longitude, point.latitude];

function vectorEngine(node: HTMLDivElement, start: MapPoint, onReady: () => void, onFail: () => void): Engine {
  const { instance } = createVectorMap(node, toLngLat(start), 15, { onReady, onFail });
  // Carte à lire : la molette fait défiler la page, le zoom passe par les boutons ou le pincement.
  instance.scrollZoom.disable();
  let frame = 0;
  return {
    marker: (point, element) => { new maplibregl.Marker({ element, anchor: "bottom" }).setLngLat(toLngLat(point)).addTo(instance); },
    line: (points, byRoad) => {
      const coordinates = points.map(toLngLat);
      const shape = (count: number) => ({ type: "Feature" as const, properties: {}, geometry: { type: "LineString" as const, coordinates: coordinates.slice(0, Math.max(2, count)) } });
      const animate = byRoad && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      instance.addSource("trajet", { type: "geojson", data: shape(animate ? 2 : coordinates.length) });
      const layout = { "line-cap": "round" as const, "line-join": "round" as const };
      instance.addLayer({ id: "trajet-contour", type: "line", source: "trajet", layout, paint: { "line-color": "#ffffff", "line-width": 10 } });
      instance.addLayer({ id: "trajet", type: "line", source: "trajet", layout, paint: { "line-color": COLOR, "line-width": 5.5, ...(byRoad ? {} : { "line-dasharray": [1, 2] }) } });
      if (!animate) return;
      // Le trajet se dessine de la boutique vers le client.
      const begin = performance.now();
      const draw = (now: number) => {
        const progress = Math.min(1, (now - begin) / 800);
        (instance.getSource("trajet") as maplibregl.GeoJSONSource | undefined)?.setData(shape(Math.ceil(coordinates.length * progress)));
        if (progress < 1) frame = requestAnimationFrame(draw);
      };
      frame = requestAnimationFrame(draw);
    },
    fit: (points) => {
      const bounds = new maplibregl.LngLatBounds();
      points.forEach((point) => bounds.extend(toLngLat(point)));
      instance.fitBounds(bounds, { padding: PADDING, maxZoom: 16, duration: 0 });
    },
    resize: () => instance.resize(),
    remove: () => { cancelAnimationFrame(frame); instance.remove(); },
  };
}

function rasterEngine(node: HTMLDivElement, start: MapPoint, onReady: () => void, onFail: () => void): Engine {
  const instance = createRasterMap(node, toLngLat(start), 15, { onReady, onFail });
  instance.scrollWheelZoom.disable();
  return {
    marker: (point, element) => {
      const holder = document.createElement("div");
      holder.className = "route-marker-holder";
      holder.append(element);
      L.marker([point.latitude, point.longitude], { icon: L.divIcon({ html: holder, className: "", iconSize: [0, 0] }), interactive: false }).addTo(instance);
    },
    line: (points, byRoad) => {
      const path = points.map((point) => [point.latitude, point.longitude] as [number, number]);
      L.polyline(path, { color: "#fff", weight: 10 }).addTo(instance);
      L.polyline(path, { color: COLOR, weight: 5.5, ...(byRoad ? {} : { dashArray: "2 11" }) }).addTo(instance);
    },
    fit: (points) => { instance.fitBounds(L.latLngBounds(points.map((point) => [point.latitude, point.longitude])), { padding: [PADDING, PADDING], maxZoom: 16, animate: false }); },
    resize: () => instance.invalidateSize(),
    remove: () => instance.remove(),
  };
}

function shopElement(shop: RouteShop) {
  const element = document.createElement("div");
  element.className = "route-shop";
  element.innerHTML = `<span class="route-shop-name"></span><span class="route-shop-dot">${SHOP_ICON}</span>`;
  // Le nom vient du commerçant : toujours inséré comme texte, jamais comme HTML.
  element.firstElementChild!.textContent = shop.nom;
  return element;
}

function customerElement() {
  const element = document.createElement("div");
  element.className = "route-customer";
  element.innerHTML = PIN_ICON;
  return element;
}

/**
 * Carte de lecture : les boutiques et, si un point client est donné, le trajet tracé jusqu'à lui.
 * Les boutiques arrivent déjà dans l'ordre de passage du livreur.
 */
export function RouteMap({ shops, customer = null, label }: { shops: RouteShop[]; customer?: MapPoint | null; label: string }) {
  const node = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  // Contenu réel de la carte : on ne la reconstruit que si un point change vraiment.
  const key = JSON.stringify([shops.map(({ nom, latitude, longitude }) => ({ nom, latitude, longitude })), customer]);
  const [places, target] = useMemo(() => JSON.parse(key) as [RouteShop[], MapPoint | null], [key]);

  useEffect(() => {
    const holder = node.current;
    if (!holder || !places.length) return;
    setStatus("loading");
    const controller = new AbortController();
    const stops: MapPoint[] = target ? [...places, target] : places;
    const route = target ? getRouteLine(stops, controller.signal) : null;
    let engine: Engine | null = null;
    const onReady = () => {
      if (controller.signal.aborted || !engine) return;
      setStatus("ready");
      void route?.then((line) => {
        if (controller.signal.aborted || !engine) return;
        engine.line(line.points, line.byRoad);
        engine.fit(line.points);
      });
    };
    const onFail = () => { if (!controller.signal.aborted) setStatus("failed"); };
    try {
      if (!hasWebGL()) throw new Error("WebGL indisponible");
      engine = vectorEngine(holder, places[0], onReady, onFail);
    } catch {
      holder.replaceChildren();
      engine = rasterEngine(holder, places[0], onReady, onFail);
    }
    places.forEach((shop) => engine!.marker(shop, shopElement(shop)));
    if (target) engine.marker(target, customerElement());
    engine.fit(stops);
    const resize = new ResizeObserver(() => engine?.resize());
    resize.observe(holder);
    return () => { controller.abort(); resize.disconnect(); engine?.remove(); engine = null; };
  }, [places, target]);

  return <div className="map-picker-frame route-map">
    <div className="map-picker-map" ref={node} role="img" aria-label={label} />
    {status === "loading" ? <span className="map-picker-overlay">Chargement de la carte…</span> : null}
    {status === "failed" ? <span className="map-picker-overlay">La carte n’a pas pu se charger. Le prix affiché reste valable.</span> : null}
  </div>;
}
