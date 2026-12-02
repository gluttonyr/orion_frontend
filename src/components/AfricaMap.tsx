import { useEffect, useRef, useState } from "react";

/*
 * Carte « Orion au Togo » : l'Afrique en points, un seul repère or sur le Togo.
 * Le contour est une approximation du littoral (longitude, latitude) : à la taille
 * d'une grille de points, l'écart avec le tracé exact ne se voit pas.
 */
type LonLat = [number, number];

const MAINLAND: LonLat[] = [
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
const MADAGASCAR: LonLat[] = [
  [49.3, -12], [50.5, -15.5], [49.8, -17.2], [48.5, -20.5], [47.3, -24.8], [45.2, -25.5], [43.7, -23.5], [43.3, -21.3],
  [44.4, -19.5], [44, -17], [46.3, -15.7], [48, -13.6],
];
const TOGO_CENTER: LonLat = [0.9, 8.6];

// Afrique : 10 unités par degré, de 19° O à 53° E et de 38° N à 36° S.
const africa = ([lon, lat]: LonLat): [number, number] => [(lon + 19) * 10, (38 - lat) * 10];

function inside([x, y]: LonLat, polygon: LonLat[]) {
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
    if (inside([lon, lat], MAINLAND) || inside([lon, lat], MADAGASCAR)) DOTS.push(africa([lon, lat]));
  }
}

const [TOGO_X, TOGO_Y] = africa(TOGO_CENTER);

export function OrionTogoMap() {
  const ref = useRef<SVGSVGElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") { setVisible(true); return; }
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { setVisible(true); observer.disconnect(); } }, { threshold: 0.3 });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return <svg ref={ref} className={`africa-map ${visible ? "is-visible" : ""}`} viewBox="0 0 720 740" role="img" aria-label="Carte de l’Afrique : Orion est présent au Togo">
    <g className="africa-dots">{DOTS.map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r={3.6} />)}</g>
    <g className="africa-togo">
      <circle className="africa-togo-pulse" cx={TOGO_X} cy={TOGO_Y} r={14} />
      <circle className="africa-togo-dot" cx={TOGO_X} cy={TOGO_Y} r={12} />
      <line className="africa-togo-leader" x1={TOGO_X - 12} y1={TOGO_Y - 12} x2={TOGO_X - 46} y2={TOGO_Y - 46} />
      <rect className="africa-togo-label" x={TOGO_X - 166} y={TOGO_Y - 92} width={124} height={50} rx={25} />
      <text x={TOGO_X - 104} y={TOGO_Y - 58} textAnchor="middle">Togo</text>
    </g>
  </svg>;
}
