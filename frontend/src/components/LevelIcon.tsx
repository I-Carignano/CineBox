import type { ReactElement } from "react";

// Ícono propio de cada nivel (DF79 y DF81). SVG inline, sin imágenes ni librerías: se dibujan sobre un lienzo de 24x24 y
// se escalan con `size`. Se leen a 14–18 px (insignias y pastillas) y a 44–96 px (perfil); por debajo de 20 px los
// laureles y la corona usan una versión simplificada (menos hojas, más gruesas). Colores: el dorado de DISENO.md
// (#E8AD33 y #CF9727); el azul es el único otro color y se usa solo en la Leyenda del cineclub, a propósito.
//
// Es decorativo (aria-hidden): el nombre del nivel siempre va en el texto, el title o el aria-label de quien lo usa.

const GOLD = "#E8AD33";
const GOLD_DARK = "#CF9727";
const GOLD_INK = "#3B2A06";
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

// ---------- Laurel (DF81 y DF82) ----------
// UNA sola rama de laurel para los tres niveles que la usan (Cinéfilo, Cinéfilo experimentado y Cinéfilo veterano): un
// tallo curvo (curva de Bézier cúbica) con hojas lanceoladas, en punta, alternadas a un lado y al otro y orientadas
// hacia la punta de la rama, más una hoja final. La rama se define del lado izquierdo, creciendo desde abajo, y el
// derecho es su espejo. El tallo y las proporciones son los mismos en los tres; cada ícono solo acomoda su símbolo.
type Pt = [number, number];
type Bezier = [Pt, Pt, Pt, Pt];

const bezierAt = ([p0, p1, p2, p3]: Bezier, t: number): Pt => {
  const u = 1 - t;
  return [
    u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
    u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
  ];
};

// Ángulo (en grados) de la dirección en que crece el tallo en `t`.
const bezierAngle = ([p0, p1, p2, p3]: Bezier, t: number): number => {
  const u = 1 - t;
  const dx =
    3 * u * u * (p1[0] - p0[0]) + 6 * u * t * (p2[0] - p1[0]) + 3 * t * t * (p3[0] - p2[0]);
  const dy =
    3 * u * u * (p1[1] - p0[1]) + 6 * u * t * (p2[1] - p1[1]) + 3 * t * t * (p3[1] - p2[1]);
  return (Math.atan2(dy, dx) * 180) / Math.PI;
};

// El tallo: nace abajo, un poco pasado del centro (así las dos ramas se cruzan), y sube por el costado hasta ~3/4 de la
// altura del ícono; arriba queda ABIERTO (DF82). Es el mismo para los tres niveles con laurel.
const STEM: Bezier = [
  [13.2, 21],
  [5.4, 21.4],
  [2.6, 16.2],
  [3.5, 12.2],
];

function LaurelBranch({ small, fill }: { small: boolean; fill: string }) {
  // Grande: 5 hojas alternadas + la de la punta. Chica (≤ 20 px): 2 + la de la punta, más grandes y con el tallo más grueso.
  const count = small ? 2 : 5;
  const length = small ? 4.8 : 4.4;
  const half = small ? 1.55 : 1.3; // semiancho máximo de la hoja
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = STEM;
  const leaves = [];
  for (let i = 0; i <= count; i += 1) {
    const isTip = i === count;
    const t = isTip ? 1 : 0.14 + (0.68 * i) / Math.max(1, count - 1);
    const [x, y] = bezierAt(STEM, t);
    // Alternadas: la primera hacia afuera, la siguiente hacia adentro; la de la punta sigue el tallo.
    const angle = bezierAngle(STEM, t) + (isTip ? 0 : i % 2 === 0 ? -40 : 40);
    leaves.push(
      <path
        key={i}
        d={`M0 0Q${fmt(length * 0.45)} ${fmt(-half * 2)} ${length} 0Q${fmt(length * 0.45)} ${fmt(half * 2)} 0 0Z`}
        transform={`translate(${fmt(x)} ${fmt(y)}) rotate(${fmt(angle)})`}
      />,
    );
  }
  return (
    <g fill={fill}>
      <path
        d={`M${x0} ${y0}C${x1} ${y1} ${x2} ${y2} ${x3} ${y3}`}
        fill="none"
        stroke={fill}
        strokeWidth={small ? 1.5 : 1.1}
        strokeLinecap="round"
      />
      {leaves}
    </g>
  );
}

// Las dos ramas (la derecha es el espejo de la izquierda) y, en tamaños grandes, el lazito de abajo.
function Laurel({ small, fill }: { small: boolean; fill: string }) {
  return (
    <>
      <LaurelBranch small={small} fill={fill} />
      <g transform="matrix(-1 0 0 1 24 0)">
        <LaurelBranch small={small} fill={fill} />
      </g>
      {!small && (
        <path
          d="M12 21.1 10.4 22.7M12 21.1 13.6 22.7"
          fill="none"
          stroke={fill}
          strokeWidth={1}
          strokeLinecap="round"
        />
      )}
    </>
  );
}

// Cada ícono recibe `small` (tamaño ≤ 20 px) para elegir la versión simplificada.
const ICONS: Record<string, (small: boolean) => ReactElement> = {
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
  // Crítico: estrella dorada dentro de un aro doble (se distingue de Entusiasta, que no lleva círculo, y de Espectador).
  critico: () => (
    <>
      <circle cx={12} cy={12} r={10.5} fill="none" stroke={GOLD_DARK} strokeWidth={1.3} />
      <circle cx={12} cy={12} r={7.9} fill="none" stroke={GOLD} strokeWidth={1.7} />
      <Star cx={12} cy={12.5} R={4.6} fill={GOLD} />
    </>
  ),
  // Experto: el aro de Crítico, pero con el disco lleno y los listones abajo, más un destello arriba a la derecha.
  experto: () => (
    <>
      <polygon points="6.6,14.4 10.2,16.6 9.2,22.6 6.8,20.4 4.2,21.8" fill={GOLD_DARK} />
      <polygon points="15.4,14.4 11.8,16.6 12.8,22.6 15.2,20.4 17.8,21.8" fill={GOLD_DARK} />
      <circle cx={11} cy={10} r={8.6} fill="none" stroke={GOLD_DARK} strokeWidth={1.2} />
      <circle cx={11} cy={10} r={6.6} fill={GOLD} />
      <Star cx={11} cy={10.4} R={4} fill={GOLD_INK} />
      <polygon points={sparklePoints(20.2, 3.8, 3.4)} fill={GOLD} />
    </>
  ),
  // Cinéfilo: estrella dorada al centro y el laurel abierto debajo y a los costados, sin tocarla.
  cinefilo: (small) => (
    <>
      <Laurel small={small} fill={GOLD_DARK} />
      <Star cx={12} cy={13.2} R={4.8} fill={GOLD} />
    </>
  ),
  // Cinéfilo experimentado: escudo dorado con la estrella adentro, con el mismo laurel a los costados.
  "cinefilo-experimentado": (small) => (
    <>
      <Laurel small={small} fill={GOLD_DARK} />
      <path
        d="M12 3.6 16.6 5.2v5.4c0 3.6-2 6-4.6 7.4-2.6-1.4-4.6-3.8-4.6-7.4V5.2z"
        fill={GOLD}
        stroke={GOLD_DARK}
        strokeWidth={1.1}
        strokeLinejoin="round"
      />
      <Star cx={12} cy={9.8} R={3.4} fill={GOLD_INK} />
    </>
  ),
  // Cinéfilo veterano: corona de 3 picos (el del medio más alto, bolita en cada punta, banda en la base) ARRIBA,
  // separada de la estrella y del laurel (que queda abierto arriba: la corona ocupa ese hueco).
  "cinefilo-veterano": (small) => (
    <>
      <Laurel small={small} fill={GOLD_DARK} />
      <Star cx={12} cy={13.2} R={4.6} fill={GOLD} />
      <path
        d="M8 4.2 8.4 2.7 10.4 3.7 12 1.8 13.6 3.7 15.6 2.7 16 4.2z"
        fill={GOLD}
        stroke={GOLD}
        strokeWidth={0.6}
        strokeLinejoin="round"
      />
      <rect x={7.8} y={4.1} width={8.4} height={1.6} rx={0.6} fill={GOLD_DARK} />
      <circle cx={8.4} cy={2.5} r={1.05} fill={GOLD} />
      <circle cx={12} cy={1.4} r={1.1} fill={GOLD} />
      <circle cx={15.6} cy={2.5} r={1.05} fill={GOLD} />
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
  // Lado en px. 14–18 en insignias y pastillas (versión simplificada, ≤ 20), 44 en el perfil propio.
  size?: number;
  className?: string;
}

export function LevelIcon({ level, size = 16, className = "" }: LevelIconProps) {
  // Una clave desconocida (nivel nuevo que el front todavía no dibuja) cae en la estrella de Espectador.
  const draw = ICONS[level] ?? ICONS.espectador;
  const small = size <= 20;
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      className={`shrink-0 ${className}`.trim()}
    >
      {draw(small)}
    </svg>
  );
}
