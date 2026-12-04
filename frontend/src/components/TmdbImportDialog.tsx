// Modal "Importar títulos" (desde TMDB) del panel: cuántas películas y series populares traer (0 a 200 cada una, al menos
// una > 0) y, al terminar, el resumen que devuelve POST /api/tmdb/importar. Importar de nuevo no duplica:
// el backend actualiza lo que ya estaba (upsert por tmdbId).
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { getErrorMessage } from "../lib/api";
import { IMPORT_MAX } from "../lib/titles";
import { useImportFromTmdbMutation } from "../store/api";
import type { ImportSummary } from "../types/title";
import { FormField } from "./FormField";
import { Modal } from "./Modal";
import { Button } from "./ui/Button";

const amount = (label: string) =>
  z
    .number({ error: `La cantidad de ${label} tiene que ser un número` })
    .int(`La cantidad de ${label} tiene que ser entera`)
    .min(0, `La cantidad de ${label} no puede ser negativa`)
    .max(IMPORT_MAX, `Se admiten hasta ${IMPORT_MAX} ${label}`);

const importSchema = z
  .object({ movies: amount("películas"), series: amount("series") })
  .refine((values) => values.movies + values.series > 0, {
    message: "Pedí al menos una película o una serie",
    path: ["series"],
  });

type ImportValues = z.infer<typeof importSchema>;

interface TmdbImportDialogProps {
  onClose: () => void;
}

const SummaryRow = ({ label, value }: { label: string; value: string | number }) => (
  <div className="contents">
    <dt className="text-muted">{label}</dt>
    <dd className="font-medium">{value}</dd>
  </div>
);

const ImportResult = ({ summary }: { summary: ImportSummary }) => (
  <div role="status" className="flex flex-col gap-2">
    <p className="text-green-300">Importación terminada en {summary.seconds.toFixed(1)} s.</p>
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded bg-surface-2 p-3 text-sm">
      <SummaryRow
        label="Pedidas"
        value={`${summary.requested.movies} películas · ${summary.requested.series} series`}
      />
      <SummaryRow
        label="Encontradas"
        value={`${summary.found.movies} películas · ${summary.found.series} series`}
      />
      <SummaryRow label="Nuevas" value={summary.created} />
      <SummaryRow label="Actualizadas" value={summary.updated} />
      <SummaryRow label="Salteadas" value={summary.skipped} />
      <SummaryRow label="Con error" value={summary.failed} />
    </dl>
  </div>
);

export const TmdbImportDialog = ({ onClose }: TmdbImportDialogProps) => {
  const [importFromTmdb, { data: summary, isLoading, reset }] = useImportFromTmdbMutation();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(importSchema),
    defaultValues: { movies: 20, series: 10 },
  });

  const onSubmit = async (values: ImportValues) => {
    try {
      await importFromTmdb(values).unwrap();
    } catch (err) {
      setError("root.server", { message: getErrorMessage(err) });
    }
  };

  return (
    <Modal title="Importar títulos" onClose={onClose} dismissible={!isLoading}>
      {summary ? (
        <div className="flex flex-col gap-4">
          <ImportResult summary={summary} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={reset}>
              Importar más
            </Button>
            <Button onClick={onClose}>Listo</Button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-3">
          <p className="text-sm text-text">
            Trae las películas y series más populares (con elenco, temporadas y plataformas en
            Argentina). Lo que ya está en el catálogo se actualiza, no se duplica.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField
              label={`Películas (0 a ${IMPORT_MAX})`}
              type="number"
              inputMode="numeric"
              min={0}
              max={IMPORT_MAX}
              error={errors.movies?.message}
              {...register("movies", { valueAsNumber: true })}
            />
            <FormField
              label={`Series (0 a ${IMPORT_MAX})`}
              type="number"
              inputMode="numeric"
              min={0}
              max={IMPORT_MAX}
              error={errors.series?.message}
              {...register("series", { valueAsNumber: true })}
            />
          </div>
          {isLoading && (
            <p role="status" className="text-sm text-muted">
              Importando... puede tardar unos segundos por cada 20 títulos.
            </p>
          )}
          {errors.root?.server && (
            <p role="alert" className="text-sm text-danger">
              {errors.root.server.message}
            </p>
          )}
          <div className="mt-2 flex justify-end gap-2">
            <Button variant="secondary" onClick={onClose} disabled={isLoading}>
              Cancelar
            </Button>
            <Button type="submit" loading={isLoading}>
              {isLoading ? "Importando..." : "Importar"}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
};
