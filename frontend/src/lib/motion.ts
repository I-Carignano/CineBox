// ¿El sistema pide menos movimiento? Para las animaciones que se deciden en código (las de CSS usan motion-safe:).
export const prefersReducedMotion = (): boolean =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;
