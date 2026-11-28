// Page: ruta "/admin/resenas" (solo admin y superadmin). Moderación de reseñas: pestañas Activas / Ocultas /
// Todas, filtro por título, ocultar (baja lógica), restaurar y eliminar definitivamente (baja física).
import { ReviewManager } from "../components/ReviewManager";

export const AdminReviews = () => <ReviewManager />;
