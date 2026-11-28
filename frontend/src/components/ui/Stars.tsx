// Cinco estrellas con medias (de a 0,5). Solo lectura por defecto; con onChange es interactiva:
//   - Mouse: al pasar por encima se previsualiza (mitad izquierda de la estrella = media, derecha = entera) y
//     el clic la elige. Tocar de nuevo el valor que ya estaba lo saca (onChange(0) = sin puntaje).
//   - Teclado: slider accesible (flechas ±0,5, Inicio = 0, Fin = 5).
import { useState, type KeyboardEvent, type MouseEvent } from "react";

type StarsSize = "sm" | "md" | "lg";

interface StarsProps {
  // 0 a 5, de a 0,5 (se redondea a la media más cercana). 0 = sin puntaje.
  value: number;
  onChange?: (value: number) => void;
  // Nombre accesible del control interactivo (ej.: "Tu puntaje")
  label?: string;
  size?: StarsSize;
}

const SIZES: Record<StarsSize, string> = { sm: "size-4", md: "size-6", lg: "size-8" };

const STAR_PATH =
  "M12 2.5l2.94 5.96 6.58.96-4.76 4.64 1.12 6.55L12 17.52l-5.88 3.09 1.12-6.55L2.48 9.42l6.58-.96z";

const clampHalf = (value: number) => Math.min(5, Math.max(0, Math.round(value * 2) / 2));
const describe = (value: number) =>
  value === 0 ? "Sin puntaje" : `${value.toLocaleString("es-AR")} de 5 estrellas`;

const Star = ({ fill, sizeClass }: { fill: number; sizeClass: string }) => (
  <span className={`relative inline-block shrink-0 ${sizeClass}`}>
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={`absolute inset-0 text-border ${sizeClass}`}
    >
      <path d={STAR_PATH} fill="currentColor" />
    </svg>
    {/* Parte dorada recortada al 0, 50 o 100 % del ancho */}
    <span className="absolute inset-0 overflow-hidden" style={{ width: `${fill * 100}%` }}>
      <svg viewBox="0 0 24 24" aria-hidden="true" className={`text-gold ${sizeClass}`}>
        <path d={STAR_PATH} fill="currentColor" />
      </svg>
    </span>
  </span>
);

const fillsFor = (value: number) =>
  [1, 2, 3, 4, 5].map((position) => ({
    position,
    fill: Math.min(1, Math.max(0, value - (position - 1))),
  }));

// Mitad izquierda de la estrella = media; derecha = entera.
const valueAt = (event: MouseEvent<HTMLSpanElement>, position: number) => {
  const rect = event.currentTarget.getBoundingClientRect();
  return event.clientX - rect.left < rect.width / 2 ? position - 0.5 : position;
};

export const Stars = ({ value, onChange, label = "Calificación", size = "md" }: StarsProps) => {
  // Valor bajo el mouse (null = no está encima): solo se dibuja, no cambia nada hasta el clic.
  const [hover, setHover] = useState<number | null>(null);
  const current = clampHalf(value);
  const sizeClass = SIZES[size];

  if (!onChange) {
    return (
      <span role="img" aria-label={describe(current)} className="inline-flex gap-0.5">
        {fillsFor(current).map(({ position, fill }) => (
          <Star key={position} fill={fill} sizeClass={sizeClass} />
        ))}
      </span>
    );
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const next: Record<string, number> = {
      ArrowRight: current + 0.5,
      ArrowUp: current + 0.5,
      ArrowLeft: current - 0.5,
      ArrowDown: current - 0.5,
      Home: 0,
      End: 5,
    };
    if (event.key in next) {
      event.preventDefault();
      onChange(clampHalf(next[event.key]));
    }
  };

  const handleClick = (event: MouseEvent<HTMLSpanElement>, position: number) => {
    const picked = valueAt(event, position);
    // Volver a tocar el mismo valor lo saca.
    onChange(picked === current ? 0 : picked);
  };

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={5}
      aria-valuenow={current}
      aria-valuetext={describe(current)}
      onKeyDown={handleKeyDown}
      onMouseLeave={() => setHover(null)}
      className="inline-flex cursor-pointer gap-0.5 rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
    >
      {fillsFor(hover ?? current).map(({ position, fill }) => (
        <span
          key={position}
          onMouseMove={(event) => setHover(valueAt(event, position))}
          onClick={(event) => handleClick(event, position)}
          className="transition-transform hover:scale-110"
        >
          <Star fill={fill} sizeClass={sizeClass} />
        </span>
      ))}
    </div>
  );
};
