import { useEffect, useRef, useState, type CSSProperties } from "react";

/*
 * Carte de l'Afrique en points.
 * Le contour est une approximation du littoral (longitude, latitude) : à la taille d'une grille
 * de points, l'écart avec le tracé exact ne se voit pas.
 */
const MAINLAND: Array<[number, number]> = [
  [-5.9, 35.8], [-1, 35.1], [3, 36.8], [10.2, 37.2], [11, 35.5], [10.1, 34.3], [11.1, 33.2], [15.2, 32.3], [19.9, 30.9],
  [20.1, 32.1], [23.1, 32.6], [25, 31.6], [29.9, 31.2], [32.3, 31.3], [34.2, 31.3], [34.9, 29.5], [32.6, 29.9], [33.6, 27.2],
  [35.5, 24], [37.2, 21], [38.6, 18], [39.7, 15.5], [41.7, 13.4], [43.3, 12.5], [44.5, 10.4], [48, 11.2], [51.3, 11.8],
  [51, 10.4], [49.8, 7.5], [48, 4.5], [45.3, 2], [42.5, -0.5], [40.2, -2.8], [39.3, -4.8], [39.3, -6.8], [39.7, -10],
  [40.5, -11], [40.6, -14.5], [39, -16.8], [34.8, -19.8], [35.5, -22.1], [35.5, -24], [32.9, -25.9], [32, -28.8],
  [31, -29.9], [28, -32.9], [25.6, -34], [22, -34.2], [20, -34.8], [18.4, -34.3], [18.4, -33.9], [17.9, -32],
  [16.5, -28.6], [15.2, -26.6], [14.5, -22.9], [13.4, -20.5], [12.1, -15.2], [13.5, -12.3], [13.2, -8.8], [12.3, -6.1],
  [11.8, -4.8], [9.8, -2.7], [9.3, 0.4], [9.6, 3.9], [8.5, 4.6], [6.1, 4.3], [4.6, 6.3], [3.4, 6.4], [1.2, 6.1],
  [-1.9, 4.8], [-4, 5.2], [-7.5, 4.4], [-10.8, 6.3], [-13.2, 8.5], [-15, 10.9], [-16.7, 12.4], [-17.5, 14.7],
  [-16.5, 16], [-16, 18.1], [-17, 21], [-16.5, 22.3], [-14.9, 24.8], [-13, 27.7], [-9.8, 29.6], [-9.6, 30.4],
  [-9.8, 32.2], [-7.6, 33.6], [-6.8, 34.1],
];
const MADAGASCAR: Array<[number, number]> = [
  [49.3, -12], [50.5, -15.5], [49.8, -17.2], [48.5, -20.5], [47.3, -24.8], [45.2, -25.5], [43.7, -23.5], [43.3, -21.3],
  [44.4, -19.5], [44, -17], [46.3, -15.7], [48, -13.6],
];

const CITY_COORDS: Record<string, [number, number]> = {
  lome: [1.22, 6.13], agoe: [1.2, 6.24], kara: [1.19, 9.55], kpalime: [0.63, 6.9], sokode: [1.13, 8.98], atakpame: [1.13, 7.53],
  abidjan: [-4.03, 5.36], bouake: [-5.03, 7.69], yamoussoukro: [-5.28, 6.82], dakar: [-17.45, 14.69], thies: [-16.93, 14.79],
  "saint-louis": [-16.49, 16.03], cotonou: [2.42, 6.37], "porto-novo": [2.63, 6.5], parakou: [2.63, 9.34], accra: [-0.19, 5.6],
  kumasi: [-1.62, 6.69], lagos: [3.38, 6.52], ibadan: [3.9, 7.38], abuja: [7.49, 9.06], kano: [8.52, 12], douala: [9.7, 4.05],
  yaounde: [11.5, 3.87], libreville: [9.45, 0.39], kinshasa: [15.27, -4.32], brazzaville: [15.28, -4.27], "pointe-noire": [11.86, -4.78],
  lubumbashi: [27.48, -11.66], luanda: [13.23, -8.84], nairobi: [36.82, -1.29], mombasa: [39.67, -4.04], kampala: [32.58, 0.35],
  kigali: [30.06, -1.95], bujumbura: [29.36, -3.38], "dar es salaam": [39.28, -6.79], "addis-abeba": [38.75, 9.03],
  "addis abeba": [38.75, 9.03], "addis ababa": [38.75, 9.03], "le caire": [31.24, 30.04], caire: [31.24, 30.04], cairo: [31.24, 30.04],
  khartoum: [32.53, 15.5], casablanca: [-7.59, 33.57], rabat: [-6.84, 34.02], marrakech: [-8, 31.63], alger: [3.06, 36.75],
  tunis: [10.18, 36.8], tripoli: [13.19, 32.89], bamako: [-8, 12.64], ouagadougou: [-1.52, 12.37], "bobo-dioulasso": [-4.3, 11.18],
  niamey: [2.11, 13.51], conakry: [-13.68, 9.64], freetown: [-13.23, 8.48], monrovia: [-10.8, 6.3], nouakchott: [-15.98, 18.09],
  banjul: [-16.58, 13.45], bissau: [-15.6, 11.86], ndjamena: [15.04, 12.13], bangui: [18.56, 4.36], malabo: [8.78, 3.75],
  johannesburg: [28.05, -26.2], "le cap": [18.42, -33.92], "cape town": [18.42, -33.92], durban: [31.02, -29.86], pretoria: [28.19, -25.75],
  maputo: [32.57, -25.97], lusaka: [28.32, -15.39], harare: [31.05, -17.83], antananarivo: [47.52, -18.88], windhoek: [17.08, -22.56],
  gaborone: [25.91, -24.65], lilongwe: [33.79, -13.96], djibouti: [43.15, 11.59], mogadiscio: [45.32, 2.05], asmara: [38.93, 15.32],
};

const normalize = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’']/g, "").toLowerCase().trim();

export function locateCity(name: string): [number, number] | null {
  return CITY_COORDS[normalize(name)] ?? null;
}

// Projection simple : 10 unités par degré, de 19° O à 53° E et de 38° N à 36° S.
const project = ([lon, lat]: [number, number]): [number, number] => [(lon + 19) * 10, (38 - lat) * 10];
const WIDTH = 720;
const HEIGHT = 740;

function inside([x, y]: [number, number], polygon: Array<[number, number]>) {
  let result = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) result = !result;
  }
  return result;
}

// Grille en quinconce, un point tous les 1,5°.
const DOTS: Array<[number, number]> = [];
for (let row = 0, lat = 37.5; lat > -36; row += 1, lat -= 1.3) {
  for (let lon = -18.5 + (row % 2) * 0.75; lon < 53; lon += 1.5) {
    if (inside([lon, lat], MAINLAND) || inside([lon, lat], MADAGASCAR)) DOTS.push(project([lon, lat]));
  }
}

export type MapCity = { name: string; count: number };

type Placed = { name: string; count: number; x: number; y: number; label: { x: number; y: number; anchor: "start" | "end" } | null };

function placeLabels(cities: Array<MapCity & { x: number; y: number }>): Placed[] {
  const boxes: Array<[number, number, number, number]> = cities.map(({ x, y }) => [x - 10, y - 10, x + 10, y + 10]);
  const overlaps = (box: [number, number, number, number]) => box[0] < 0 || box[2] > WIDTH || boxes.some((other) => box[0] < other[2] && box[2] > other[0] && box[1] < other[3] && box[3] > other[1]);
  return [...cities].sort((a, b) => b.count - a.count).map((city) => {
    const width = city.name.length * 11 + 12;
    const candidates: Array<{ box: [number, number, number, number]; x: number; y: number; anchor: "start" | "end" }> = [
      { box: [city.x + 14, city.y - 14, city.x + 14 + width, city.y + 14], x: city.x + 18, y: city.y + 6, anchor: "start" },
      { box: [city.x - 14 - width, city.y - 14, city.x - 14, city.y + 14], x: city.x - 18, y: city.y + 6, anchor: "end" },
      { box: [city.x + 8, city.y - 44, city.x + 8 + width, city.y - 16], x: city.x + 12, y: city.y - 24, anchor: "start" },
      { box: [city.x + 8, city.y + 16, city.x + 8 + width, city.y + 44], x: city.x + 12, y: city.y + 36, anchor: "start" },
      { box: [city.x - 8 - width, city.y + 16, city.x - 8, city.y + 44], x: city.x - 12, y: city.y + 36, anchor: "end" },
      { box: [city.x - 8 - width, city.y - 44, city.x - 8, city.y - 16], x: city.x - 12, y: city.y - 24, anchor: "end" },
    ];
    const spot = candidates.find((candidate) => !overlaps(candidate.box));
    if (spot) boxes.push(spot.box);
    return { ...city, label: spot ? { x: spot.x, y: spot.y, anchor: spot.anchor } : null };
  });
}

export function AfricaMap({ cities }: { cities: MapCity[] }) {
  const ref = useRef<SVGSVGElement>(null);
  const [visible, setVisible] = useState(false);
  const located = cities.flatMap((city) => {
    const coords = locateCity(city.name);
    if (!coords) return [];
    const [x, y] = project(coords);
    return [{ ...city, x, y }];
  });
  const placed = placeLabels(located);
  // Les villes se relient d'ouest en est, comme les étoiles d'une constellation.
  const route = [...located].sort((a, b) => a.x - b.x);

  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") { setVisible(true); return; }
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { setVisible(true); observer.disconnect(); } }, { threshold: 0.3 });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return <svg ref={ref} className={`africa-map ${visible ? "is-visible" : ""}`} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={located.length ? `Carte de l’Afrique : boutiques Orion à ${located.map((city) => city.name).join(", ")}` : "Carte de l’Afrique"}>
    <g className="africa-dots">{DOTS.map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r={3.6} />)}</g>
    {route.length > 1 ? <polyline className="africa-route" pathLength={1} points={route.map(({ x, y }) => `${x},${y}`).join(" ")} /> : null}
    <g className="africa-cities">{placed.map((city, index) => <g key={city.name} className="africa-city" style={{ "--i": index } as CSSProperties}>
      <circle className="africa-city-pulse" cx={city.x} cy={city.y} r={10} />
      <circle className="africa-city-dot" cx={city.x} cy={city.y} r={8} />
      {city.label ? <text x={city.label.x} y={city.label.y} textAnchor={city.label.anchor}>{city.name}</text> : null}
    </g>)}</g>
  </svg>;
}
