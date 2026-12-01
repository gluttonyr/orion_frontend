import { useId, type CSSProperties } from "react";

/**
 * Motifs peints à la main d'Orion.
 * Inspirés des peintures murales des takienta du Koutammakou (nord du Togo) et des calebasses gravées :
 * zigzags, rangées de points, soleils, losanges. Un léger filtre de déplacement donne aux traits
 * le bord irrégulier d'un pinceau. Toutes les couleurs passent par `currentColor`.
 */

function Brush({ id, scale = 2.2 }: { id: string; scale?: number }) {
  return (
    <filter id={id} x="-5%" y="-5%" width="110%" height="110%">
      <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" result="noise" />
      <feDisplacementMap in="SourceGraphic" in2="noise" scale={scale} xChannelSelector="R" yChannelSelector="G" />
    </filter>
  );
}

const stroke = { fill: "none", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** Frise horizontale qui se répète sur toute la largeur. */
export function PaintedFrieze({ className = "", accent = "var(--ocre)" }: { className?: string; accent?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg className={`painted-frieze ${className}`} width="100%" height="40" aria-hidden="true" focusable="false">
      <defs>
        <Brush id={`b${id}`} />
        <pattern id={`p${id}`} width="160" height="40" patternUnits="userSpaceOnUse">
          <g filter={`url(#b${id})`}>
            <path d="M2 30 L14 10 L26 30 L38 10 L50 30 L62 10 L74 30" {...stroke} strokeWidth="4" />
            <path d="M92 8 L108 20 L92 32 L76 20 Z" {...stroke} strokeWidth="3.5" />
            <circle cx="92" cy="20" r="3.6" fill={accent} />
            <circle cx="124" cy="12" r="3" fill="currentColor" />
            <circle cx="136" cy="20" r="3" fill="currentColor" />
            <circle cx="148" cy="28" r="3" fill="currentColor" />
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="40" fill={`url(#p${id})`} />
    </svg>
  );
}

/** Soleil peint : cercle, rayons courts, point d'ocre au centre. */
export function PaintedSun({ size = 120, className = "", style }: { size?: number; className?: string; style?: CSSProperties }) {
  const id = useId().replace(/:/g, "");
  const rays = Array.from({ length: 14 }, (_, index) => {
    const angle = (index / 14) * Math.PI * 2;
    const inner = 34 + (index % 2) * 2;
    const outer = 46 + (index % 3) * 3;
    return `M${60 + Math.cos(angle) * inner} ${60 + Math.sin(angle) * inner} L${60 + Math.cos(angle) * outer} ${60 + Math.sin(angle) * outer}`;
  }).join(" ");
  return (
    <svg className={`painted-motif ${className}`} style={style} width={size} height={size} viewBox="0 0 120 120" aria-hidden="true" focusable="false">
      <defs><Brush id={`b${id}`} /></defs>
      <g filter={`url(#b${id})`}>
        <circle cx="60" cy="60" r="26" {...stroke} strokeWidth="5" />
        <circle cx="60" cy="60" r="14" {...stroke} strokeWidth="3" />
        <circle cx="60" cy="60" r="5" fill="var(--ocre)" />
        <path d={rays} {...stroke} strokeWidth="4" />
      </g>
    </svg>
  );
}

/** Spirale et rangée de points, pour habiller un coin. */
export function PaintedSpiral({ size = 90, className = "", style }: { size?: number; className?: string; style?: CSSProperties }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg className={`painted-motif ${className}`} style={style} width={size} height={size} viewBox="0 0 90 90" aria-hidden="true" focusable="false">
      <defs><Brush id={`b${id}`} /></defs>
      <g filter={`url(#b${id})`}>
        <path d="M45 45 C45 40 52 40 52 46 C52 54 40 55 38 46 C35 34 52 29 59 40 C67 53 55 66 42 64 C25 61 22 40 32 30" {...stroke} strokeWidth="4.5" />
        <circle cx="14" cy="78" r="3.2" fill="currentColor" />
        <circle cx="28" cy="80" r="3.2" fill="var(--ocre)" />
        <circle cx="42" cy="82" r="3.2" fill="currentColor" />
      </g>
    </svg>
  );
}

/** Trait de pinceau sous un titre. */
export function BrushUnderline({ className = "" }: { className?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg className={`brush-underline ${className}`} width="140" height="14" viewBox="0 0 140 14" aria-hidden="true" focusable="false">
      <defs><Brush id={`b${id}`} scale={1.6} /></defs>
      <path d="M4 9 C30 4 60 11 88 6 C104 3 120 7 136 5" filter={`url(#b${id})`} {...stroke} strokeWidth="5" />
    </svg>
  );
}

type DrawingKind = "acheter" | "vendre" | "travailler";

/** Dessins simples peints pour les trois portes de l'accueil. */
export function DoorDrawing({ kind, className = "" }: { kind: DrawingKind; className?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg className={`door-drawing ${className}`} width="96" height="80" viewBox="0 0 96 80" aria-hidden="true" focusable="false">
      <defs><Brush id={`b${id}`} /></defs>
      <g filter={`url(#b${id})`}>
        {kind === "acheter" ? <>
          {/* Panier tressé avec anse */}
          <path d="M28 34 C28 12 68 12 68 34" {...stroke} strokeWidth="4.5" />
          <path d="M14 34 L82 34 L74 70 L22 70 Z" {...stroke} strokeWidth="4.5" />
          <path d="M18 46 L78 46 M20 58 L76 58" {...stroke} strokeWidth="3" />
          <path d="M34 34 L36 70 M48 34 L48 70 M62 34 L60 70" {...stroke} strokeWidth="3" />
          <circle cx="48" cy="40" r="3.4" fill="var(--ocre)" />
        </> : null}
        {kind === "vendre" ? <>
          {/* Étal de marché avec auvent festonné */}
          <path d="M10 26 L86 26 L80 12 L16 12 Z" {...stroke} strokeWidth="4.5" />
          <path d="M10 26 C14 34 22 34 25 26 C28 34 36 34 40 26 C44 34 52 34 56 26 C60 34 68 34 71 26 C74 34 82 34 86 26" {...stroke} strokeWidth="3.5" />
          <path d="M18 34 L18 70 M78 34 L78 70 M12 52 L84 52" {...stroke} strokeWidth="4.5" />
          <circle cx="32" cy="45" r="5" fill="var(--ocre)" />
          <circle cx="46" cy="45" r="5" {...stroke} strokeWidth="3" />
          <circle cx="60" cy="45" r="5" fill="var(--ocre)" />
        </> : null}
        {kind === "travailler" ? <>
          {/* Outils croisés : houe et marteau, une étoile d'Orion au-dessus */}
          <path d="M22 70 L66 22" {...stroke} strokeWidth="4.5" />
          <path d="M58 14 C66 10 78 16 76 26 C70 24 64 24 58 28 Z" {...stroke} strokeWidth="4" />
          <path d="M74 70 L30 26" {...stroke} strokeWidth="4.5" />
          <path d="M20 20 L36 36 M24 32 L32 24" {...stroke} strokeWidth="5" />
          <path d="M48 4 L48 12 M44 8 L52 8" {...stroke} strokeWidth="3" />
          <circle cx="48" cy="46" r="3.4" fill="var(--ocre)" />
        </> : null}
      </g>
    </svg>
  );
}
