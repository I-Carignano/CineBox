// Pública / Privada de una lista: dos radios con forma de botón (fieldset + legend, accesible con flechas).
// Se usa con React Hook Form: <VisibilityField {...register("visibility")} error={...} />.
import { useId, type ComponentProps } from "react";
import { LockIcon, UsersIcon } from "./ui/icons";

type VisibilityFieldProps = Omit<ComponentProps<"input">, "type" | "value"> & { error?: string };

const OPTIONS = [
  { value: "public", label: "Pública", hint: "La ve cualquiera", icon: UsersIcon },
  { value: "private", label: "Privada", hint: "Solo vos", icon: LockIcon },
] as const;

export const VisibilityField = ({ error, ...inputProps }: VisibilityFieldProps) => {
  const id = useId();
  return (
    <fieldset
      className="flex flex-col gap-1 text-sm text-text"
      aria-describedby={error ? `${id}-error` : undefined}
    >
      <legend className="mb-1">Visibilidad</legend>
      <div className="grid grid-cols-2 gap-2">
        {OPTIONS.map(({ value, label, hint, icon: Icon }) => (
          <label
            key={value}
            className="flex cursor-pointer items-center gap-2 rounded-[10px] border border-border bg-surface-2 px-3 py-2 transition has-checked:border-gold has-checked:bg-gold-soft has-checked:text-gold has-focus-visible:ring-2 has-focus-visible:ring-gold"
          >
            <input type="radio" value={value} className="sr-only" {...inputProps} />
            <Icon className="size-4 shrink-0" />
            <span className="flex flex-col leading-tight">
              <span className="font-medium">{label}</span>
              <span className="text-xs text-muted">{hint}</span>
            </span>
          </label>
        ))}
      </div>
      {error && (
        <span id={`${id}-error`} className="text-xs text-danger">
          {error}
        </span>
      )}
    </fieldset>
  );
};
