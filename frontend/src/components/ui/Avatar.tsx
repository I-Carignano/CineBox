// Avatar de usuario (DF33), el mismo en todos lados: header, menú, perfil y panel de usuarios.
// Si la cuenta tiene foto (ej.: Google o GitHub) se muestra la foto; si no tiene, o la imagen no carga, la
// inicial del nombre (o del email si no hay nombre) en mayúscula, dorada sobre dorado suave.
// Es decorativo (alt=""): el nombre lo dice siempre el texto de al lado o un sr-only de quien lo usa.
import { useState } from "react";

type AvatarSize = "sm" | "md" | "lg" | "xl";

interface AvatarProps {
  name?: string | null;
  email?: string | null;
  image?: string | null;
  size?: AvatarSize;
  className?: string;
}

const SIZES: Record<AvatarSize, string> = {
  sm: "size-8 text-sm",
  md: "size-9 text-base",
  lg: "size-16 text-2xl",
  xl: "size-24 text-4xl", // la foto editable del perfil (F7)
};

// Primera letra en mayúscula ("ana" -> "A"). Array.from no parte un emoji o una letra compuesta al medio.
const initialOf = (name?: string | null, email?: string | null): string => {
  const source = name?.trim() || email?.trim() || "";
  return (Array.from(source)[0] ?? "?").toLocaleUpperCase("es");
};

export const Avatar = ({ name, email, image, size = "md", className = "" }: AvatarProps) => {
  // La URL que falló: si cambia la imagen (otra cuenta, foto nueva) se vuelve a intentar sola.
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = !!image && image !== failedSrc;
  const base = `inline-flex shrink-0 items-center justify-center rounded-full ${SIZES[size]} ${className}`;

  if (showImage) {
    return (
      <img
        src={image}
        alt=""
        // Las fotos de Google a veces responden 403 si llevan referer.
        referrerPolicy="no-referrer"
        onError={() => setFailedSrc(image)}
        className={`${base} object-cover`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`${base} bg-gold-soft font-display font-semibold text-gold`}
    >
      {initialOf(name, email)}
    </span>
  );
};
