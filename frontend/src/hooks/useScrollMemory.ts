// Scroll al navegar (DF50). Una página nueva arranca arriba; al volver atrás se recupera donde se estaba.
// La posición se anota por location.key (cada entrada del historial tiene la suya) y solo en memoria. Al volver se
// espera a que la página esté armada (sin skeletons y con altura suficiente) y recién ahí se hace el scroll.
// No se usa <ScrollRestoration> de React Router porque restaura enseguida, cuando los datos pueden no haber llegado.
import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { useLocation, useNavigationType } from "react-router";

const MAX_WAIT_MS = 10_000;
// Si la persona se pone a mover la página mientras carga, no se la mueve de prepo.
const USER_EVENTS = ["wheel", "touchstart", "keydown", "mousedown"];

const positions = new Map<string, number>(); // location.key -> scroll de la ventana
const strips = new Map<string, number>(); // location.key + nombre -> scroll horizontal de una tira
// Afuera del hook: no se pierde si el Layout se vuelve a montar.
let lastPathname: string | null = null;

// Se usa una sola vez, en el Layout.
export const useScrollMemory = () => {
  const { key, pathname } = useLocation();
  const navigationType = useNavigationType();

  // El navegador no tiene que restaurar por su cuenta: lo haría antes de que estén los datos.
  useEffect(() => {
    window.history.scrollRestoration = "manual";
  }, []);

  useLayoutEffect(() => {
    const save = () => positions.set(key, window.scrollY);
    const listen = () => window.addEventListener("scroll", save, { passive: true });
    // POP = atrás o adelante en el historial (botón "Volver", del navegador o del celular).
    const saved = navigationType === "POP" ? positions.get(key) : undefined;
    const changedPage = lastPathname !== null && lastPathname !== pathname;
    lastPathname = pathname;
    let frame = 0;

    // Termina la espera: con `position` va ahí; sin nada, deja la página como está.
    const finish = (position?: number) => {
      cancelAnimationFrame(frame);
      USER_EVENTS.forEach((name) => window.removeEventListener(name, giveUp));
      if (position !== undefined) window.scrollTo(0, position);
      save();
      listen();
    };
    const giveUp = () => finish();

    if (!saved) {
      // Un filtro en la URL (misma página) no mueve nada.
      if (saved === 0 || changedPage) window.scrollTo(0, 0);
      save();
      listen();
    } else {
      const start = performance.now();
      const wait = () => {
        const loading = document.querySelector("main [data-skeleton]") !== null;
        const tallEnough = document.documentElement.scrollHeight - window.innerHeight >= saved;
        if ((!loading && tallEnough) || performance.now() - start > MAX_WAIT_MS) finish(saved);
        else frame = requestAnimationFrame(wait);
      };
      USER_EVENTS.forEach((name) => window.addEventListener(name, giveUp, { passive: true }));
      frame = requestAnimationFrame(wait);
    }

    return () => {
      cancelAnimationFrame(frame);
      USER_EVENTS.forEach((name) => window.removeEventListener(name, giveUp));
      window.removeEventListener("scroll", save);
    };
    // Cada entrada del historial tiene su key: alcanza con mirarla a ella.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
};

// Lo mismo para una tira horizontal, que se monta recién cuando tiene sus datos. Devuelve la función que anota la
// posición (va en su onScroll). Con name = null no hace nada.
export const useStripMemory = (ref: RefObject<HTMLElement | null>, name: string | null) => {
  const { key } = useLocation();
  const restored = useRef(false);
  const id = name === null ? null : `${key}|${name}`;

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || id === null) return;
    // Al montarse recupera; si después cambia la URL sin salir de la página, anota lo que hay en la entrada nueva.
    if (!restored.current) {
      const saved = strips.get(id);
      if (saved) element.scrollLeft = saved;
      restored.current = true;
    }
    strips.set(id, element.scrollLeft);
  }, [id, ref]);

  return () => {
    if (id !== null && ref.current) strips.set(id, ref.current.scrollLeft);
  };
};
