// Campo de fecha de CineBox: un input de texto con máscara dd/mm/aaaa (siempre día/mes/año, sin importar el idioma
// del navegador, que es lo que decide el <input type="date"> nativo) y un botón que abre un calendario en español
// con la semana desde el lunes (react-day-picker). Escribir a mano actualiza el calendario y elegir en el
// calendario completa el texto.
// El VALOR que entrega es el que ya usa la app y espera la API: "AAAA-MM-DD", o "" si está vacío. Si lo escrito no
// es una fecha válida (incompleta, 31/02...) entrega el texto tal cual, para que el schema de Zod lo rechace con
// su mensaje. Se usa con React Hook Form a través de <Controller>.
import { useEffect, useId, useRef, useState, type ChangeEvent, type KeyboardEvent } from "react";
import { DayPicker } from "react-day-picker";
import { es } from "react-day-picker/locale";
import "react-day-picker/style.css";
import { dateToIso, isoToDate, maskDate, MIN_YEAR, textToIso, valueToText } from "../lib/dates";
import { CalendarIcon } from "./ui/icons";

interface DateInputProps {
  label: string;
  // "AAAA-MM-DD", "" (vacío) o lo que se está escribiendo (inválido).
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  error?: string;
  // Límites en "AAAA-MM-DD": el calendario deshabilita los días fuera de rango.
  min?: string;
  max?: string;
}

export const DateInput = ({ label, value, onChange, onBlur, error, min, max }: DateInputProps) => {
  const inputId = useId();
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [text, setText] = useState(() => valueToText(value));
  // Último valor del formulario que ya reflejamos en `text`. Si el formulario lo cambia desde afuera (se abre otro
  // título, reset), el texto lo sigue; si lo cambiamos nosotros, coincide y no pasa nada.
  const [syncedValue, setSyncedValue] = useState(value);
  if (value !== syncedValue) {
    setSyncedValue(value);
    setText(valueToText(value));
  }

  const [open, setOpen] = useState(false);
  const selected = isoToDate(textToIso(text) ?? "");
  const [month, setMonth] = useState<Date>(() => selected ?? new Date());

  const minDate = min ? isoToDate(min) : null;
  const maxDate = max ? isoToDate(max) : null;

  const emit = (nextText: string) => {
    const iso = textToIso(nextText);
    const out = iso ?? nextText; // "" si está vacío; el texto crudo si es inválido
    setSyncedValue(out);
    onChange(out);
  };

  const handleText = (event: ChangeEvent<HTMLInputElement>) => {
    const next = maskDate(event.target.value);
    setText(next);
    emit(next);
    const date = isoToDate(textToIso(next) ?? "");
    if (date) setMonth(date); // el calendario sigue a lo que se escribe
  };

  const handleSelect = (date: Date) => {
    const iso = dateToIso(date);
    const next = valueToText(iso);
    setText(next);
    setSyncedValue(iso);
    onChange(iso);
    setOpen(false);
    inputRef.current?.focus();
  };

  const toggleCalendar = () => {
    if (!open) setMonth(selected ?? maxDate ?? new Date());
    setOpen(!open);
  };

  // Click o toque afuera cierran el calendario.
  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  // Escape cierra SOLO el calendario (si el campo está en un modal, el modal queda abierto).
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      inputRef.current?.focus();
    }
  };

  const firstMonth = new Date(minDate?.getFullYear() ?? MIN_YEAR, 0, 1);
  const lastMonth = maxDate ?? new Date(2100, 11, 31);

  return (
    <div
      ref={containerRef}
      onKeyDown={handleKeyDown}
      className="relative flex flex-col gap-1 text-sm text-text"
    >
      <label htmlFor={inputId}>{label}</label>
      <div className="flex gap-2">
        <input
          ref={inputRef}
          id={inputId}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder="dd/mm/aaaa"
          maxLength={10}
          value={text}
          onChange={handleText}
          onBlur={onBlur}
          aria-invalid={!!error}
          aria-describedby={error ? errorId : hintId}
          className="min-w-0 flex-1 rounded border border-border bg-surface px-3 py-2 aria-invalid:border-danger"
        />
        <button
          type="button"
          onClick={toggleCalendar}
          aria-label={open ? "Cerrar calendario" : "Abrir calendario"}
          aria-haspopup="dialog"
          aria-expanded={open}
          className="flex shrink-0 items-center justify-center rounded border border-border bg-surface px-3 text-muted transition hover:bg-surface-2 hover:text-gold aria-expanded:border-gold aria-expanded:text-gold"
        >
          <CalendarIcon />
        </button>
      </div>
      {error ? (
        <span id={errorId} className="text-xs text-danger">
          {error}
        </span>
      ) : (
        <span id={hintId} className="sr-only">
          Formato día, mes y año, por ejemplo 31/03/1999
        </span>
      )}

      {open && (
        <div
          role="dialog"
          aria-label={`Calendario: ${label}`}
          className="absolute top-full left-0 z-30 mt-1 max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-surface-2 p-3 shadow-xl"
        >
          <DayPicker
            mode="single"
            required
            className="cinebox-calendar"
            locale={es}
            weekStartsOn={1}
            captionLayout="dropdown"
            startMonth={firstMonth}
            endMonth={lastMonth}
            month={month}
            onMonthChange={setMonth}
            selected={selected ?? undefined}
            onSelect={(date) => handleSelect(date)}
            disabled={[
              ...(minDate ? [{ before: minDate }] : []),
              ...(maxDate ? [{ after: maxDate }] : []),
            ]}
          />
        </div>
      )}
    </div>
  );
};
