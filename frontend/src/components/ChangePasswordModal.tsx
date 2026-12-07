// "Cambiar contraseña" del perfil (DF60): contraseña actual, nueva y repetirla. Solo para cuentas con email y
// contraseña (LinkedAccounts no muestra el botón si la cuenta es solo de GitHub o Google). Usa el cliente de Better
// Auth (authClient.changePassword) con revokeOtherSessions: al cambiarla se cierran las sesiones de los otros
// dispositivos y esta sigue abierta. Si la actual no es correcta, el error sale bajo ese campo.
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useToast } from "../hooks/useToast";
import { authClient } from "../lib/auth-client";
import { authErrorMessage } from "../lib/auth-errors";
import { changePasswordSchema, type ChangePasswordFormValues } from "../schemas/auth.schema";
import { FormField } from "./FormField";
import { Modal } from "./Modal";
import { Button } from "./ui/Button";
import { FormError } from "./ui/FormError";

interface ChangePasswordModalProps {
  onClose: () => void;
}

export const ChangePasswordModal = ({ onClose }: ChangePasswordModalProps) => {
  const { showToast } = useToast();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
  });

  const onSubmit = async ({ currentPassword, newPassword }: ChangePasswordFormValues) => {
    const { error } = await authClient.changePassword({
      currentPassword,
      newPassword,
      revokeOtherSessions: true,
    });
    if (error) {
      if (error.code === "INVALID_PASSWORD") {
        setError("currentPassword", { message: "La contraseña actual no es correcta" });
      } else {
        setError("root.server", {
          message: authErrorMessage(error, "No se pudo cambiar la contraseña"),
        });
      }
      return;
    }
    showToast("Cambiaste tu contraseña. Cerramos tus sesiones en los otros dispositivos.");
    onClose();
  };

  return (
    <Modal title="Cambiar contraseña" onClose={onClose} dismissible={!isSubmitting}>
      <p className="mb-3 text-sm text-muted">
        Por seguridad, al cambiarla se cierran tus sesiones en los otros dispositivos.
      </p>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-3">
        <FormField
          label="Contraseña actual"
          type="password"
          autoComplete="current-password"
          error={errors.currentPassword?.message}
          {...register("currentPassword")}
        />
        <FormField
          label="Contraseña nueva (mínimo 8 caracteres)"
          type="password"
          autoComplete="new-password"
          error={errors.newPassword?.message}
          {...register("newPassword")}
        />
        <FormField
          label="Repetir contraseña nueva"
          type="password"
          autoComplete="new-password"
          error={errors.confirmPassword?.message}
          {...register("confirmPassword")}
        />
        <FormError message={errors.root?.server?.message} />
        <div className="mt-2 flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button type="submit" loading={isSubmitting}>
            {isSubmitting ? "Guardando..." : "Cambiar contraseña"}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
