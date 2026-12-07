// Card "Iniciá sesión para calificar" (en lugar de las acciones cuando no hay sesión). El link lleva a /login
// con state.from = esta página: Auth lo lee y, después de entrar, vuelve acá.
import { Link, useLocation } from "react-router";
import { buttonClasses } from "./ui/button-classes";
import { Card } from "./ui/Card";

export const LoginToRate = () => {
  const location = useLocation();
  return (
    <Card className="flex flex-col items-center gap-3 text-center sm:flex-row sm:justify-between sm:text-left">
      <div>
        <p className="font-semibold">Iniciá sesión para calificar</p>
        <p className="text-sm text-muted">
          Puntuala, marcá si la viste o te gustó, agregala a "Para ver" o a tus listas y escribí tu
          reseña.
        </p>
      </div>
      <Link
        to="/login"
        state={{ from: location, back: true }}
        className={buttonClasses("primary", "md", "shrink-0")}
      >
        Iniciar sesión
      </Link>
    </Card>
  );
};
