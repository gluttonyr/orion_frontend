import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import L from "leaflet";
import { createRasterMap, createVectorMap, hasWebGL } from "./map-base";
import type { MapPoint } from "./MapPointPicker";
import "../suivi.css";

type LngLat = [number, number];
type Engine = {
  add: (point: LngLat, element: HTMLElement, anchor: "bottom" | "center") => (point: LngLat) => void;
  line: (points: LngLat[]) => void;
  fit: (points: LngLat[], animate: boolean) => void;
  resize: () => void;
  remove: () => void;
};
type Events = { onReady: () => void; onFail: () => void; onMove: () => void };

const COLOR = "#8a1538";
const PADDING = 60;
const PIN = '<svg width="38" height="48" viewBox="0 0 46 58" aria-hidden="true"><path d="M23 2.5C11.7 2.5 2.5 11.5 2.5 22.7c0 14.2 17.6 31.2 19.4 32.9a1.6 1.6 0 0 0 2.2 0c1.8-1.7 19.4-18.7 19.4-32.9C43.5 11.5 34.3 2.5 23 2.5Z"/><circle cx="23" cy="22.5" r="8.5"/></svg>';
const BIKE = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18.5" cy="17.5" r="3.5"/><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="15" cy="5" r="1"/><path d="M12 17.5V14l-3-3 4-3 2 3h2"/></svg>';

const toLngLat = (point: MapPoint): LngLat => [point.longitude, point.latitude];

function vectorEngine(node: HTMLDivElement, start: LngLat, events: Events): Engine {
  const { instance } = createVectorMap(node, start, 14, { ...events, onDragStart: events.onMove });
  instance.scrollZoom.disable();
  instance.on("zoomstart", (event) => { if ((event as { originalEvent?: Event }).originalEvent) events.onMove(); });
  return {
    add: (point, element, anchor) => {
      const marker = new maplibregl.Marker({ element, anchor }).setLngLat(point).addTo(instance);
      return (next) => { marker.setLngLat(next); };
    },
    line: (points) => {
      const data = { type: "Feature" as const, properties: {}, geometry: { type: "LineString" as const, coordinates: points } };
      const source = instance.getSource("trajet") as maplibregl.GeoJSONSource | undefined;
      if (source) { source.setData(data); return; }
      const layout = { "line-cap": "round" as const, "line-join": "round" as const };
      instance.addSource("trajet", { type: "geojson", data });
      instance.addLayer({ id: "trajet-contour", type: "line", source: "trajet", layout, paint: { "line-color": "#ffffff", "line-width": 9 } });
      instance.addLayer({ id: "trajet", type: "line", source: "trajet", layout, paint: { "line-color": COLOR, "line-width": 5 } });
    },
    fit: (points, animate) => {
      const bounds = new maplibregl.LngLatBounds();
      points.forEach((point) => bounds.extend(point));
      instance.fitBounds(bounds, { padding: PADDING, maxZoom: 16, duration: animate ? 800 : 0 });
    },
    resize: () => instance.resize(),
    remove: () => instance.remove(),
  };
}

function rasterEngine(node: HTMLDivElement, start: LngLat, events: Events): Engine {
  const instance = createRasterMap(node, start, 14, { ...events, onDragStart: events.onMove });
  instance.scrollWheelZoom.disable();
  const flip = ([longitude, latitude]: LngLat): [number, number] => [latitude, longitude];
  let lines: L.Polyline[] = [];
  return {
    add: (point, element, anchor) => {
      const holder = document.createElement("div");
      holder.className = `live-holder is-${anchor}`;
      holder.append(element);
      const marker = L.marker(flip(point), { icon: L.divIcon({ html: holder, className: "", iconSize: [0, 0] }), interactive: false }).addTo(instance);
      return (next) => { marker.setLatLng(flip(next)); };
    },
    line: (points) => {
      const path = points.map(flip);
      if (lines.length) lines.forEach((line) => line.setLatLngs(path));
      else lines = [L.polyline(path, { color: "#fff", weight: 9 }).addTo(instance), L.polyline(path, { color: COLOR, weight: 5 }).addTo(instance)];
    },
    fit: (points, animate) => { instance.fitBounds(L.latLngBounds(points.map(flip)), { padding: [PADDING, PADDING], maxZoom: 16, animate }); },
    resize: () => instance.invalidateSize(),
    remove: () => instance.remove(),
  };
}

function markerElement(className: string, html: string) {
  const element = document.createElement("div");
  element.className = className;
  element.innerHTML = html;
  return element;
}

function addCourier(engine: Engine, at: LngLat) {
  const element = markerElement("live-courier", BIKE);
  return { element, move: engine.add(at, element, "center"), at };
}

type Props = { destination: MapPoint | null; /** Absente : la carte montre seulement les épingles. */ position: MapPoint | null; trajet?: LngLat[] | null; stale?: boolean; /** Plusieurs épingles à la place d'une seule destination. */ pins?: MapPoint[]; label?: string };

/** Carte du suivi : le livreur glisse d'une position à l'autre vers l'épingle du client. */
export function LiveMap({ destination, position, trajet = null, stale = false, pins, label = "Position du livreur et de votre adresse" }: Props) {
  const node = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  /** La personne a déplacé la carte : on ne la ramène plus de force. */
  const [free, setFree] = useState(false);
  const engine = useRef<Engine | null>(null);
  const courier = useRef<{ element: HTMLElement; move: (point: LngLat) => void; at: LngLat } | null>(null);
  const start = useRef(position);
  const target = JSON.stringify((pins ?? (destination ? [destination] : [])).map(toLngLat));


  useEffect(() => {
    const holder = node.current;
    if (!holder) return;
    let closed = false;
    setStatus("loading");
    const events: Events = {
      onReady: () => { if (!closed) setStatus("ready"); },
      onFail: () => { if (!closed) setStatus("failed"); },
      onMove: () => setFree(true),
    };
    const goals = JSON.parse(target) as LngLat[];
    const from = start.current ? toLngLat(start.current) : null;
    const center = from ?? goals[0];
    if (!center) return;
    let created: Engine;
    try {
      if (!hasWebGL()) throw new Error("WebGL indisponible");
      created = vectorEngine(holder, center, events);
    } catch {
      holder.replaceChildren();
      created = rasterEngine(holder, center, events);
    }
    engine.current = created;
    goals.forEach((goal) => created.add(goal, markerElement("live-customer", PIN), "bottom"));
    if (from) courier.current = addCourier(created, from);
    created.fit(from ? [from, ...goals] : goals, false);
    const resize = new ResizeObserver(() => created.resize());
    resize.observe(holder);
    return () => { closed = true; resize.disconnect(); engine.current = null; courier.current = null; created.remove(); };
  }, [target]);

  const latitude = position?.latitude ?? null;
  const longitude = position?.longitude ?? null;
  useEffect(() => {
    if (latitude === null || longitude === null) { start.current = null; return; }
    start.current = { latitude, longitude };
    const to: LngLat = [longitude, latitude];
    // Première position reçue : le livreur apparaît sur la carte déjà ouverte.
    if (!courier.current && engine.current) courier.current = addCourier(engine.current, to);
    const marker = courier.current;
    if (!marker) return;
    const from = marker.at;
    if (from[0] === to[0] && from[1] === to[1]) return;
    const begin = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const progress = Math.min(1, Math.max(0, (now - begin) / 1200));
      marker.at = [from[0] + (to[0] - from[0]) * progress, from[1] + (to[1] - from[1]) * progress];
      marker.move(marker.at);
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [latitude, longitude, target]);

  useEffect(() => { if (status === "ready" && trajet) engine.current?.line(trajet); }, [status, trajet]);
  useEffect(() => { courier.current?.element.classList.toggle("is-stale", stale); }, [stale, target]);
  useEffect(() => {
    if (status !== "ready" || free) return;
    const goals = JSON.parse(target) as LngLat[];
    engine.current?.fit(latitude === null || longitude === null ? goals : [[longitude, latitude], ...goals], true);
  }, [status, free, latitude, longitude, target]);

  return <div className="map-picker-frame live-map">
    <div className="map-picker-map" ref={node} role="img" aria-label={label} />
    {free && status === "ready" ? <button type="button" className="live-center" onClick={() => setFree(false)}>Recentrer</button> : null}
    {status !== "ready" ? <span className="map-picker-overlay">{status === "loading" ? "Chargement de la carte…" : "La carte n’a pas pu se charger. Vérifiez votre connexion."}</span> : null}
  </div>;
}
