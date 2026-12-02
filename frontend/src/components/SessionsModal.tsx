// "Mis sesiones" del menú de /perfil (F6, DF37; en el menú desde F7): los dispositivos con sesión abierta, para
// cerrar los que no se reconocen. La lista y sus acciones son las de SessionManager.
import { Modal } from "./Modal";
import { SessionManager } from "./SessionManager";
import { Button } from "./ui/Button";

export const SessionsModal = ({ onClose }: { onClose: () => void }) => (
  <Modal title="Mis sesiones" size="lg" onClose={onClose}>
    <p className="-mt-2 mb-4 text-sm text-muted">
      Los dispositivos donde tenés CineBox abierto. Si no reconocés alguno, cerralo.
    </p>
    <SessionManager />
    <div className="mt-4 flex justify-end">
      <Button variant="secondary" onClick={onClose}>
        Cerrar
      </Button>
    </div>
  </Modal>
);
