import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
// Le dessin de la carte tourne dans un « worker ». « ?worker&url » le compile en fichier .js : nginx sert les .mjs
// avec un type que les navigateurs refusent, et la carte ne se chargeait pas en ligne.
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

maplibregl.setWorkerUrl(workerUrl);

/**
 * Carte vectorielle OpenFreeMap (données OpenStreetMap) : gratuite, sans clé ni carte bancaire, nette à tous les zooms.
 * Les lieux (pharmacies, hôtels, marchés…) sont cliquables : on lit leur nom directement dans la carte.
 */
const STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";
/** Calques masqués pour une carte plus épurée : numéros de route (« 35ADT ») et flèches de sens unique. */
const HIDDEN_LAYERS = ["highway-shield-non-us", "highway-shield-us-interstate", "road_shield_us", "road_one_way_arrow", "road_one_way_arrow_opposite"];

export function hasWebGL() {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

type BaseEvents = { onReady: () => void; onFail: () => void; onDragStart?: () => void; onDragEnd?: () => void };

/** Carte vectorielle : nette, noms en français. Demande WebGL (accélération graphique). */
export function createVectorMap(node: HTMLDivElement, center: [number, number], zoom: number, events: BaseEvents) {
  let loaded = false;
  const instance = new maplibregl.Map({
    container: node,
    style: STYLE_URL,
    center,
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

  // Glissement maison (souris, stylet ou un doigt) : la carte suit le pointeur.
  // À deux doigts, on laisse MapLibre gérer le pincement pour zoomer.
  const canvas = instance.getCanvasContainer();
  const pointers = new Map<number, { x: number; y: number }>();
  let dragging = false;
  let travelled = 0;
  canvas.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 1) { travelled = 0; canvas.setPointerCapture?.(event.pointerId); }
  });
  canvas.addEventListener("pointermove", (event) => {
    const previous = pointers.get(event.pointerId);
    if (!previous || pointers.size !== 1) { if (previous) pointers.set(event.pointerId, { x: event.clientX, y: event.clientY }); return; }
    const dx = event.clientX - previous.x;
    const dy = event.clientY - previous.y;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    travelled += Math.abs(dx) + Math.abs(dy);
    if (!dragging && travelled < 3) return;
    if (!dragging) { dragging = true; canvas.style.cursor = "grabbing"; events.onDragStart?.(); }
    instance.panBy([-dx, -dy], { duration: 0 });
  });
  const release = (event: PointerEvent) => {
    if (!pointers.delete(event.pointerId)) return;
    if (pointers.size === 0 && dragging) { dragging = false; canvas.style.cursor = ""; events.onDragEnd?.(); }
  };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  return { instance, isDragging: () => dragging };
}

/** Carte de secours (images OpenStreetMap) quand le navigateur n'a pas WebGL : moins jolie, mais elle s'affiche partout. */
export function createRasterMap(node: HTMLDivElement, center: [number, number], zoom: number, events: BaseEvents) {
  const instance = L.map(node, { zoomControl: false, inertiaMaxSpeed: 600, inertiaDeceleration: 4000 }).setView([center[1], center[0]], zoom);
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
  if (events.onDragStart) instance.on("dragstart", events.onDragStart);
  return instance;
}
