import type { ReactElement } from "react";

// Ícono propio de cada nivel (DF79). SVG inline, sin imágenes ni librerías: se dibujan sobre un lienzo de 24x24 y se
// escalan con `size`. Están pensados para leerse a 14–18 px (pocos trazos, laureles y corona simplificados) y a
// 40–48 px en el perfil. Colores: dorado y plata de la paleta de DISENO.md; el azul es el único color fuera de la
// paleta y se usa solo en la Leyenda del cineclub, a propósito.
//
// Es decorativo (aria-hidden): el nombre del nivel siempre va en el texto, el title o el aria-label de quien lo usa.

const GOLD = "#E8AD33";
const GOLD_DARK = "#CF9727";
const GOLD_INK = "#3B2A06";
const SILVER = "#D4D4D8";
const SILVER_DARK = "#8E8E96";
const SILVER_INK = "#55555C";
const BLUE = "#3B82F6";
const BLUE_LIGHT = "#93C5FD";

type Point = [number, number];

const fmt = (n: number) => Number(n.toFixed(2));

// Vértices de una estrella de 5 puntas: alterna punta (radio R) y valle (radio r), empezando por la punta de arriba.
function starPoints(cx: number, cy: number, R: number, r = R * 0.45): Point[] {
  const pts: Point[] = [];
  for (let i = 0; i < 10; i += 1) {
    const radius = i % 2 === 0 ? R : r;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push([fmt(cx + radius * Math.cos(angle)), fmt(cy + radius * Math.sin(angle))]);
  }
  return pts;
}

const toPoints = (pts: Point[]) => pts.map(([x, y]) => `${x},${y}`).join(" ");

// Estrella de 4 puntas (destello).
function sparklePoints(cx: number, cy: number, R: number): string {
  const r = R * 0.28;
  const d = r * Math.SQRT1_2;
  const pts: Point[] = [
    [cx, cy - R],
    [cx + d, cy - d],
    [cx + R, cy],
    [cx + d, cy + d],
    [cx, cy + R],
    [cx - d, cy + d],
    [cx - R, cy],
    [cx - d, cy - d],
  ];
  return toPoints(pts.map(([x, y]) => [fmt(x), fmt(y)]));
}

function Star({ cx, cy, R, fill }: { cx: number; cy: number; R: number; fill: string }) {
  return (
    <polygon
      points={toPoints(starPoints(cx, cy, R))}
      fill={fill}
      stroke={fill}
      strokeWidth={1}
      strokeLinejoin="round"
    />
  );
}

// Estrella con volumen: media cara de cada punta en un tono más oscuro (centro → punta → valle anterior).
function FacetedStar({ cx, cy, R }: { cx: number; cy: number; R: number }) {
  const pts = starPoints(cx, cy, R);
  return (
    <>
      <polygon
        points={toPoints(pts)}
        fill={GOLD}
        stroke={GOLD}
        strokeWidth={1}
        strokeLinejoin="round"
      />
      {[0, 2, 4, 6, 8].map((i) => (
        <polygon
          key={i}
          points={toPoints([[cx, cy], pts[i], pts[(i + 9) % 10]])}
          fill={GOLD_DARK}
        />
      ))}
    </>
  );
}

// Rama de laurel: una hoja = elipse inclinada. Cada hoja es [x, y, ángulo] del lado izquierdo; el derecho es el espejo.
type Leaf = [number, number, number];

function Laurel({ leaves, fill, scale = 1 }: { leaves: Leaf[]; fill: string; scale?: number }) {
  return (
    <g fill={fill}>
      {leaves.map(([x, y, a]) => (
        <g key={`${x}-${y}`}>
          <ellipse
            cx={x}
            cy={y}
            rx={1.35 * scale}
            ry={2.6 * scale}
            transform={`rotate(${a} ${x} ${y})`}
          />
          <ellipse
            cx={24 - x}
            cy={y}
            rx={1.35}
            ry={2.6}
            transform={`rotate(${-a} ${24 - x} ${y})`}
          />
        </g>
      ))}
    </g>
  );
}

const ICONS: Record<string, () => ReactElement> = {
  // Estrella dorada, solo contorno.
  espectador: () => (
    <polygon
      points={toPoints(starPoints(12, 12.4, 9.6))}
      fill="none"
      stroke={GOLD}
      strokeWidth={2}
      strokeLinejoin="round"
    />
  ),
  // Estrella dorada, llena.
  "espectador-curioso": () => <Star cx={12} cy={12.4} R={9.6} fill={GOLD} />,
  // Estrella dorada con volumen (dos tonos) y dos destellitos alrededor: se distingue de Espectador curioso (lisa, sin
  // brillos) y de Entusiasta (que lleva estela) incluso a 14 px.
  aficionado: () => (
    <>
      <FacetedStar cx={11.4} cy={13.2} R={8.6} />
      <polygon points={sparklePoints(19.6, 4.6, 3.6)} fill={GOLD} />
      <polygon points={sparklePoints(3.6, 4.2, 2.6)} fill={GOLD_DARK} />
    </>
  ),
  // Estrella fugaz: estrella arriba a la derecha, estela de tres trazos y un destello.
  entusiasta: () => (
    <>
      <g stroke={GOLD_DARK} strokeWidth={1.8} strokeLinecap="round" fill="none">
        <path d="M11 13 3.5 20.5" />
        <path d="M9 9.5 4 14.5" opacity={0.75} />
        <path d="M14.5 15 9.5 20" opacity={0.75} />
      </g>
      <Star cx={16} cy={9} R={7} fill={GOLD} />
      <polygon points={sparklePoints(5.5, 5, 3.2)} fill={GOLD} />
    </>
  ),
  // Estrella plateada dentro de un círculo plateado.
  critico: () => (
    <>
      <circle cx={12} cy={12} r={9.6} fill="none" stroke={SILVER} strokeWidth={2} />
      <Star cx={12} cy={12.6} R={5.6} fill={SILVER} />
    </>
  ),
  // Medalla plateada: disco con estrella y dos cintas.
  experto: () => (
    <>
      <polygon points="7.2,13 4.8,22 9,20 10.6,14.6" fill={SILVER_DARK} />
      <polygon points="16.8,13 19.2,22 15,20 13.4,14.6" fill={SILVER_DARK} />
      <circle cx={12} cy={9.4} r={7.4} fill={SILVER} />
      <Star cx={12} cy={9.8} R={4.4} fill={SILVER_INK} />
    </>
  ),
  // Estrella dorada con laureles abajo.
  cinefilo: () => (
    <>
      <g stroke={GOLD_DARK} strokeWidth={1.5} strokeLinecap="round" fill="none">
        <path d="M5 12.5c0 4.4 3.2 7.6 7 8.6" />
        <path d="M19 12.5c0 4.4-3.2 7.6-7 8.6" />
      </g>
      <Laurel
        leaves={[
          [3.4, 13.2, 0],
          [4.4, 17.2, -25],
          [7.4, 20.4, -60],
        ]}
        fill={GOLD_DARK}
      />
      <Star cx={12} cy={9} R={7.4} fill={GOLD} />
    </>
  ),
  // Escudo dorado con estrella y laureles.
  "cinefilo-experimentado": () => (
    <>
      <path
        d="M12 2.2 20 5.2v6.2c0 4.7-3.3 8.5-8 10.4-4.7-1.9-8-5.7-8-10.4V5.2z"
        fill={GOLD}
        stroke={GOLD_DARK}
        strokeWidth={1.4}
        strokeLinejoin="round"
      />
      <Star cx={12} cy={10.2} R={4.6} fill={GOLD_INK} />
      <Laurel
        leaves={[
          [6.6, 13.4, -5],
          [7.4, 16.2, -35],
          [9.4, 18.4, -62],
        ]}
        scale={0.7}
        fill={GOLD_INK}
      />
    </>
  ),
  // Corona de laureles con estrella y coronita arriba.
  "cinefilo-veterano": () => (
    <>
      <g stroke={GOLD_DARK} strokeWidth={1.5} strokeLinecap="round" fill="none">
        <path d="M6 9c-1.4 5.4.8 10.6 6 12.4" />
        <path d="M18 9c1.4 5.4-.8 10.6-6 12.4" />
      </g>
      <Laurel
        leaves={[
          [3.6, 11.4, 0],
          [3.6, 15.6, -20],
          [5.8, 19.4, -50],
        ]}
        fill={GOLD_DARK}
      />
      <Star cx={12} cy={14} R={5.2} fill={GOLD} />
      <path
        d="M8.6 6.6 9.4 2.6 12 4.6l2.6-2 .8 4z"
        fill={GOLD}
        stroke={GOLD}
        strokeWidth={0.8}
        strokeLinejoin="round"
      />
    </>
  ),
  // Estrella azul brillante con destello.
  "leyenda-del-cineclub": () => (
    <>
      <FacetedBlueStar />
      <polygon points={sparklePoints(19, 5, 4)} fill={BLUE_LIGHT} />
    </>
  ),
};

function FacetedBlueStar() {
  const pts = starPoints(11, 13.2, 9.2);
  return (
    <>
      <polygon
        points={toPoints(pts)}
        fill={BLUE}
        stroke={BLUE}
        strokeWidth={1}
        strokeLinejoin="round"
      />
      {[0, 2, 4, 6, 8].map((i) => (
        <polygon
          key={i}
          points={toPoints([[11, 13.2], pts[i], pts[(i + 9) % 10]])}
          fill={BLUE_LIGHT}
          opacity={0.55}
        />
      ))}
    </>
  );
}

interface LevelIconProps {
  // La `key` del nivel que devuelve la API (profile.level.key / community level.key).
  level: string;
  // Lado en px. 14–18 en insignias y pastillas, 40–48 en el perfil propio.
  size?: number;
  className?: string;
}

export function LevelIcon({ level, size = 16, className = "" }: LevelIconProps) {
  // Una clave desconocida (nivel nuevo que el front todavía no dibuja) cae en la estrella de Espectador.
  const draw = ICONS[level] ?? ICONS.espectador;
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      className={`shrink-0 ${className}`.trim()}
    >
      {draw()}
    </svg>
  );
}
