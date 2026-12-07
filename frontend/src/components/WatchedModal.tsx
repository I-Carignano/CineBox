// "Ya la vi" del Modo deslizar (F10, DF52): confirma y deja puntuar si se quiere. Sin estrellas se guarda solo
// como vista. Si ya tenía puntaje, arranca con ese.
import { useState } from "react";
import { Modal } from "./Modal";
import { Button } from "./ui/Button";
import { Stars } from "./ui/Stars";

interface WatchedModalProps {
  titleName: string;
  initialScore?: number;
  onClose: () => void;
  // 0 = sin puntaje
  onConfirm: (score: number) => void;
}

export const WatchedModal = ({
  titleName,
  initialScore = 0,
  onClose,
  onConfirm,
}: WatchedModalProps) => {
  const [score, setScore] = useState(initialScore);

  return (
    <Modal title="Ya la vi" onClose={onClose}>
      <div className="flex flex-col items-center gap-3 text-center">
        <p className="text-sm text-muted">
          ¿Qué te pareció <strong className="text-text">{titleName}</strong>? El puntaje es
          opcional.
        </p>
        <Stars value={score} onChange={setScore} label="Tu puntaje" size="lg" />
        <div className="flex w-full justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={() => onConfirm(score)}>
            {score ? "Guardar" : "Guardar sin puntaje"}
          </Button>
        </div>
      </div>
    </Modal>
  );
};
