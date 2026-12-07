// Agregar VARIOS títulos a una lista que ya existe (selector de títulos, DF62). El backend agrega de a uno
// (POST /listas/:id/items), así que se piden en orden, uno por uno: el orden de la lista es el de la selección. Si
// alguno falla (ya estaba, se dio de baja) se sigue con los demás y al final se avisa con dos toasts: cuántos
// entraron y cuáles no (con el motivo). Devuelve cuántos se agregaron.
import { getErrorMessage } from "../lib/api";
import { useAddListItemMutation } from "../store/api";
import type { Title } from "../types/title";
import { useToast } from "./useToast";

export const useAddTitlesToList = () => {
  const { showToast } = useToast();
  const [addListItem] = useAddListItemMutation();

  return async (listId: string, titles: Title[]): Promise<number> => {
    let added = 0;
    const failed: { title: string; reason: string }[] = [];
    for (const title of titles) {
      try {
        await addListItem({ id: listId, titleId: title._id }).unwrap();
        added += 1;
      } catch (err) {
        failed.push({ title: title.title, reason: getErrorMessage(err) });
      }
    }
    if (added > 0)
      showToast(added === 1 ? "Se agregó 1 título." : `Se agregaron ${added} títulos.`);
    if (failed.length > 0) {
      const detail = failed.map((item) => `"${item.title}" (${item.reason})`).join(", ");
      showToast(`No se pudo agregar: ${detail}`, "error");
    }
    return added;
  };
};
