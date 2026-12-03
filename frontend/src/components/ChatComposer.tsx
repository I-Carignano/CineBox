// Cuadro de mensaje del asistente (F8): Enter envía y Shift+Enter hace un salto de línea. Mientras espera la
// respuesta se puede seguir escribiendo, pero no enviar (así no se pierde el texto).
import { zodResolver } from "@hookform/resolvers/zod";
import { useLayoutEffect, useRef, type KeyboardEvent } from "react";
import { useForm, useWatch } from "react-hook-form";
import { CHAT_MESSAGE_MAX } from "../lib/agent";
import { chatFormSchema } from "../schemas/chat.schema";
import { Button } from "./ui/Button";
import { SendIcon } from "./ui/icons";

interface ChatComposerProps {
  busy: boolean;
  onSend: (message: string) => void;
}

const MAX_HEIGHT = 128; // ~5 renglones; después se desplaza adentro

export const ChatComposer = ({ busy, onSend }: ChatComposerProps) => {
  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors },
  } = useForm({ resolver: zodResolver(chatFormSchema), defaultValues: { message: "" } });
  const message = useWatch({ control, name: "message" });
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const { ref: registerRef, ...field } = register("message");

  // El cuadro crece con el texto.
  useLayoutEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = "auto";
    textarea.style.height = `${Math.min(textarea.scrollHeight + 2, MAX_HEIGHT)}px`;
  }, [message]);

  const submit = handleSubmit((values) => {
    if (busy) return;
    reset();
    onSend(values.message);
  });

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // isComposing: el Enter que confirma una letra con acento (teclados de otros idiomas) no envía.
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    void submit();
  };

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-1">
      <div className="flex items-end gap-2">
        <label htmlFor="chat-message" className="sr-only">
          Mensaje para el asistente
        </label>
        <textarea
          id="chat-message"
          rows={1}
          maxLength={CHAT_MESSAGE_MAX}
          placeholder="Escribí tu pregunta..."
          enterKeyHint="send"
          aria-invalid={errors.message ? true : undefined}
          aria-describedby={errors.message ? "chat-message-error" : undefined}
          onKeyDown={handleKeyDown}
          {...field}
          ref={(element) => {
            registerRef(element);
            textareaRef.current = element;
          }}
          // text-base (16 px): con menos, iOS hace zoom al enfocar.
          className="min-w-0 flex-1 resize-none rounded-[10px] border border-border bg-surface px-3 py-2 text-base"
        />
        <Button
          type="submit"
          disabled={busy || !message.trim()}
          aria-label="Enviar"
          className="h-[42px] shrink-0"
        >
          <SendIcon />
        </Button>
      </div>
      {errors.message && (
        <p id="chat-message-error" className="text-sm text-danger">
          {errors.message.message}
        </p>
      )}
    </form>
  );
};
