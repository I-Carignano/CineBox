// Sección "Imágenes" del formulario de títulos del admin (F7, DF39). Según el título:
//   - nuevo (sin guardar): no hay id al que subir el archivo, se avisa;
//   - de TMDB (`source: "tmdb"`): el backend responde 409 y el resync las pisaría, se muestra una nota;
//   - manual ya guardado: los dos uploaders (póster y fondo).
// Las URLs actuales salen de una consulta propia del título (no del objeto que recibe el formulario, que es la
// fila de la tabla al momento de abrir): así, después de subir o quitar una imagen, la vista se actualiza sola.
import { useGetTitleByIdQuery } from "../store/api";
import type { Title } from "../types/title";
import { TitleImageUploader } from "./TitleImageUploader";

interface TitleImagesProps {
  title: Title | null; // null = título nuevo
}

const noteClass = "rounded bg-surface-2 p-2 text-xs text-muted";

const ManualImages = ({ title }: { title: Title }) => {
  const { data } = useGetTitleByIdQuery(title._id);
  const current = data ?? title;
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:gap-8">
      <TitleImageUploader
        titleId={title._id}
        titleName={title.title}
        kind="poster"
        imageUrl={current.posterUrl}
      />
      <TitleImageUploader
        titleId={title._id}
        titleName={title.title}
        kind="backdrop"
        imageUrl={current.backdropUrl}
      />
    </div>
  );
};

export const TitleImages = ({ title }: TitleImagesProps) => (
  <section
    aria-labelledby="title-images-heading"
    className="mb-4 flex flex-col gap-3 border-b border-border pb-4"
  >
    <h3 id="title-images-heading" className="text-sm font-semibold text-text">
      Imágenes
    </h3>
    {title === null ? (
      <p className={noteClass}>Guardá el título para poder subir imágenes.</p>
    ) : title.source === "tmdb" ? (
      <p className={noteClass}>Las imágenes de un título importado no se pueden cambiar.</p>
    ) : (
      <ManualImages title={title} />
    )}
  </section>
);
