// Escapa metacaracteres de regex para que un texto de búsqueda no pueda inyectar su propia regex
// (ReDoS o coincidencias no deseadas) en un filtro $regex de Mongo.
export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Letras con sus variantes acentuadas: "nino" encuentra "Niño" y "accion" encuentra "Acción" (y al revés).
// El flag "i" del $regex se ocupa de las mayúsculas.
const ACCENT_CLASSES: Record<string, string> = {
  a: "aáàâäãåā",
  e: "eéèêëē",
  i: "iíìîïī",
  o: "oóòôöõøō",
  u: "uúùûüū",
  n: "nñ",
  c: "cç",
  y: "yýÿ",
};

// Como escapeRegex, pero cada letra se vuelve una clase con sus variantes acentuadas: la búsqueda no distingue tildes.
// Se normaliza primero (NFD, sin marcas combinadas), así "Acción" y "Accion" arman el mismo patrón.
export function accentInsensitiveRegex(value: string): string {
  const plain = value.normalize("NFD").replace(/[̀-ͯ]/g, "");
  return [...plain]
    .map((char) => {
      const group = ACCENT_CLASSES[char.toLowerCase()];
      return group ? `[${group}]` : escapeRegex(char);
    })
    .join("");
}
